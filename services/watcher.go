package services

import (
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// VaultChange is a single external change detected by the watcher.
type VaultChange struct {
	Path string
	Kind string
}

const (
	VaultCreated  = "created"
	VaultModified = "modified"
	VaultDeleted  = "deleted"
)

type fileState struct {
	size    int64
	modTime time.Time
	hash    string
}

// Watcher polls the vault without new dependencies. It hashes notes only when
// their stat changes, and own writes register the expected hash before the
// write so a concurrent scan cannot report the app's save as external.
type Watcher struct {
	root     string
	walkRoot string
	interval time.Duration
	onChange func([]VaultChange)

	lifecycleMu sync.Mutex
	started     bool
	stopCh      chan struct{}
	doneCh      chan struct{}

	scanMu   sync.Mutex
	snapshot map[string]fileState
	pending  map[string]string
	paused   atomic.Bool
}

func NewWatcher(root string, interval time.Duration, onChange func([]VaultChange)) *Watcher {
	if interval <= 0 {
		interval = 1500 * time.Millisecond
	}
	return &Watcher{
		root:     root,
		interval: interval,
		onChange: onChange,
		snapshot: map[string]fileState{},
		pending:  map[string]string{},
	}
}

func (w *Watcher) Start() error {
	walkRoot, err := filepath.EvalSymlinks(w.root)
	if err != nil {
		return err
	}
	w.walkRoot = walkRoot

	w.lifecycleMu.Lock()
	if w.started {
		w.lifecycleMu.Unlock()
		return nil
	}
	w.stopCh = make(chan struct{})
	w.doneCh = make(chan struct{})
	w.started = true
	w.lifecycleMu.Unlock()

	if err := w.scan(false); err != nil {
		w.lifecycleMu.Lock()
		w.started = false
		close(w.doneCh)
		w.lifecycleMu.Unlock()
		return err
	}

	go func() {
		defer close(w.doneCh)
		ticker := time.NewTicker(w.interval)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				if w.paused.Load() {
					continue
				}
				_ = w.scan(true)
			case <-w.stopCh:
				return
			}
		}
	}()
	return nil
}

func (w *Watcher) Stop() {
	w.lifecycleMu.Lock()
	if !w.started {
		w.lifecycleMu.Unlock()
		return
	}
	w.started = false
	stop := w.stopCh
	done := w.doneCh
	w.lifecycleMu.Unlock()
	close(stop)
	<-done
}

func (w *Watcher) scan(emit bool) error {
	w.scanMu.Lock()
	defer w.scanMu.Unlock()
	if emit && w.paused.Load() {
		return nil
	}

	next := make(map[string]fileState, len(w.snapshot))
	var changes []VaultChange

	err := filepath.WalkDir(w.walkRoot, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			if path == w.walkRoot {
				return walkErr
			}
			// Não tratar subárvore ilegível como deletada.
			if entry != nil && entry.IsDir() {
				return walkErr
			}
			return nil
		}
		name := entry.Name()
		if entry.IsDir() {
			if path != w.walkRoot && (isIgnoredName(name) || strings.HasPrefix(name, ".carmem-tmp-")) {
				return fs.SkipDir
			}
			return nil
		}
		if isIgnoredName(name) || strings.HasPrefix(name, ".carmem-tmp-") {
			return nil
		}

		info, infoErr := entry.Info()
		if infoErr != nil || !info.Mode().IsRegular() {
			return nil
		}

		rel, relErr := filepath.Rel(w.walkRoot, path)
		if relErr != nil {
			return nil
		}
		norm := filepath.ToSlash(filepath.Join(w.root, rel))
		previous, existed := w.snapshot[norm]
		pendingHash, hasPending := w.pending[norm]
		isNote := strings.HasSuffix(strings.ToLower(name), ".md")
		current := fileState{size: info.Size(), modTime: info.ModTime()}

		if existed && previous.size == current.size && previous.modTime.Equal(current.modTime) && !hasPending {
			current.hash = previous.hash
			next[norm] = current
			return nil
		}

		if !isNote && !hasPending {
			next[norm] = current
			if emit {
				if !existed {
					changes = append(changes, VaultChange{Path: norm, Kind: VaultCreated})
				} else if previous.size != current.size || !previous.modTime.Equal(current.modTime) {
					changes = append(changes, VaultChange{Path: norm, Kind: VaultModified})
				}
			}
			return nil
		}

		data, readErr := os.ReadFile(path)
		if readErr != nil {
			if existed {
				next[norm] = previous
			}
			return nil
		}
		sum := sha256.Sum256(data)
		current.hash = hex.EncodeToString(sum[:])
		next[norm] = current

		if hasPending {
			if pendingHash == current.hash {
				delete(w.pending, norm)
				return nil
			}
			if !existed || previous.hash != current.hash {
				delete(w.pending, norm)
			} else {
				// A escrita própria ainda não chegou; mantém a expectativa.
				return nil
			}
		}

		if !emit {
			return nil
		}
		if !existed {
			changes = append(changes, VaultChange{Path: norm, Kind: VaultCreated})
		} else if previous.hash != current.hash {
			changes = append(changes, VaultChange{Path: norm, Kind: VaultModified})
		}
		return nil
	})
	if err != nil {
		return err
	}

	if emit {
		for path := range w.snapshot {
			if _, ok := next[path]; !ok {
				delete(w.pending, path)
				changes = append(changes, VaultChange{Path: path, Kind: VaultDeleted})
			}
		}
	}

	w.snapshot = next
	if emit && len(changes) > 0 && w.onChange != nil {
		sort.Slice(changes, func(i, j int) bool { return changes[i].Path < changes[j].Path })
		w.onChange(changes)
	}
	return nil
}

// ExpectWrite registers the expected content before the app writes the file.
// A concurrent scan that sees the old content keeps the expectation; a scan
// that sees the new content consumes it without emitting an event.
func (w *Watcher) ExpectWrite(path, content string) {
	w.scanMu.Lock()
	defer w.scanMu.Unlock()
	sum := sha256.Sum256([]byte(content))
	w.pending[filepath.ToSlash(path)] = hex.EncodeToString(sum[:])
}

// CancelWrite drops an expectation when the write failed.
func (w *Watcher) CancelWrite(path string) {
	w.scanMu.Lock()
	defer w.scanMu.Unlock()
	delete(w.pending, filepath.ToSlash(path))
}

// MarkWritten records a successful write made by the app.
func (w *Watcher) MarkWritten(path, content string) {
	w.scanMu.Lock()
	defer w.scanMu.Unlock()

	norm := filepath.ToSlash(path)
	delete(w.pending, norm)
	info, err := os.Stat(path)
	if err != nil {
		delete(w.snapshot, norm)
		return
	}
	sum := sha256.Sum256([]byte(content))
	w.snapshot[norm] = fileState{
		size:    info.Size(),
		modTime: info.ModTime(),
		hash:    hex.EncodeToString(sum[:]),
	}
}

// Pause waits for the current scan and stops the polling loop from emitting.
func (w *Watcher) Pause() {
	w.scanMu.Lock()
	w.paused.Store(true)
	w.scanMu.Unlock()
}

func (w *Watcher) Resume() {
	w.paused.Store(false)
}

// Resync rebuilds the snapshot without emitting events. Use after create,
// delete, rename or move, where the app already knows the change.
func (w *Watcher) Resync() {
	_ = w.scan(false)
}
