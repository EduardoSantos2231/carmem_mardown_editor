package services

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func startTestWatcher(t *testing.T, root string, interval time.Duration) (*Watcher, <-chan []VaultChange) {
	t.Helper()
	changes := make(chan []VaultChange, 16)
	w := NewWatcher(root, interval, func(batch []VaultChange) {
		changes <- batch
	})
	if err := w.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(w.Stop)
	return w, changes
}

func waitForChange(t *testing.T, changes <-chan []VaultChange, path, kind string) {
	t.Helper()
	deadline := time.After(2 * time.Second)
	for {
		select {
		case batch := <-changes:
			for _, change := range batch {
				if change.Path == path && change.Kind == kind {
					return
				}
			}
		case <-deadline:
			t.Fatalf("timeout esperando %s %s", kind, path)
		}
	}
}

func assertNoChanges(t *testing.T, changes <-chan []VaultChange, wait time.Duration) {
	t.Helper()
	select {
	case batch := <-changes:
		t.Fatalf("evento inesperado: %+v", batch)
	case <-time.After(wait):
	}
}

func TestWatcherStartMissingRoot(t *testing.T) {
	watcher := NewWatcher(filepath.Join(t.TempDir(), "nao-existe"), 20*time.Millisecond, nil)
	if err := watcher.Start(); err == nil {
		t.Fatal("cofre inexistente deveria falhar")
	}
}

func TestWatcherDetectsExternalEdit(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(path, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}

	_, changes := startTestWatcher(t, root, 20*time.Millisecond)
	if err := os.WriteFile(path, []byte("externo"), 0644); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(path), VaultModified)
}

func TestWatcherIgnoresOwnWrite(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(path, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}

	watcher, changes := startTestWatcher(t, root, 20*time.Millisecond)
	watcher.ExpectWrite(path, "meu texto")
	if err := os.WriteFile(path, []byte("meu texto"), 0644); err != nil {
		t.Fatal(err)
	}
	watcher.MarkWritten(path, "meu texto")
	assertNoChanges(t, changes, 120*time.Millisecond)
}

func TestWatcherExpectWriteSuppressesEvenBeforeMarkWritten(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(path, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}

	watcher, changes := startTestWatcher(t, root, 20*time.Millisecond)
	watcher.ExpectWrite(path, "meu texto")
	if err := os.WriteFile(path, []byte("meu texto"), 0644); err != nil {
		t.Fatal(err)
	}
	// sem MarkWritten: o scan consome a expectativa
	assertNoChanges(t, changes, 150*time.Millisecond)
}

func TestWatcherFollowsSymlinkedRoot(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlink exige privilégio no Windows")
	}
	real := t.TempDir()
	parent := t.TempDir()
	link := filepath.Join(parent, "vault")
	if err := os.Symlink(real, link); err != nil {
		t.Fatal(err)
	}
	realPath := filepath.Join(real, "Nota.md")
	if err := os.WriteFile(realPath, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}

	_, changes := startTestWatcher(t, link, 20*time.Millisecond)
	if err := os.WriteFile(realPath, []byte("externo"), 0644); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(filepath.Join(link, "Nota.md")), VaultModified)
}

func TestWatcherPauseResyncSuppressesOwnChange(t *testing.T) {
	root := t.TempDir()
	watcher, changes := startTestWatcher(t, root, 20*time.Millisecond)

	path := filepath.Join(root, "Criada.md")
	watcher.Pause()
	if err := os.WriteFile(path, []byte("própria"), 0644); err != nil {
		t.Fatal(err)
	}
	watcher.Resync()
	watcher.Resume()
	assertNoChanges(t, changes, 100*time.Millisecond)

	if err := os.WriteFile(path, []byte("externa"), 0644); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(path), VaultModified)
}

func TestWatcherDetectsCreateAndDelete(t *testing.T) {
	root := t.TempDir()
	_, changes := startTestWatcher(t, root, 20*time.Millisecond)

	path := filepath.Join(root, "Nova.md")
	if err := os.WriteFile(path, []byte("nova"), 0644); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(path), VaultCreated)

	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(path), VaultDeleted)
}

func TestWatcherIgnoresVaultNoise(t *testing.T) {
	root := t.TempDir()
	for _, dir := range []string{".git", "node_modules", ".carmem", ".obsidian", ".trash"} {
		if err := os.MkdirAll(filepath.Join(root, dir), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, dir, "x.md"), []byte("x"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(root, ".carmem-tmp-1"), []byte("tmp"), 0644); err != nil {
		t.Fatal(err)
	}

	_, changes := startTestWatcher(t, root, 20*time.Millisecond)
	for _, dir := range []string{".git", "node_modules", ".carmem", ".obsidian", ".trash"} {
		if err := os.WriteFile(filepath.Join(root, dir, "x.md"), []byte("mudou"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(root, ".carmem-tmp-2"), []byte("tmp"), 0644); err != nil {
		t.Fatal(err)
	}
	assertNoChanges(t, changes, 120*time.Millisecond)
}

func TestWatcherAtomicRenameEmitsFinalPath(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(path, []byte("antes"), 0644); err != nil {
		t.Fatal(err)
	}

	_, changes := startTestWatcher(t, root, 20*time.Millisecond)
	tmp := filepath.Join(root, ".carmem-tmp-3")
	if err := os.WriteFile(tmp, []byte("depois"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(tmp, path); err != nil {
		t.Fatal(err)
	}
	waitForChange(t, changes, filepath.ToSlash(path), VaultModified)
}

func TestWatcherScaleTenThousandNotes(t *testing.T) {
	if testing.Short() {
		t.Skip("10k notas no teste longo")
	}
	root := t.TempDir()
	for i := 0; i < 10000; i++ {
		name := filepath.Join(root, fmtName(i))
		if err := os.WriteFile(name, []byte("# Nota\n"), 0644); err != nil {
			t.Fatal(err)
		}
	}

	start := time.Now()
	watcher := NewWatcher(root, time.Hour, nil)
	if err := watcher.Start(); err != nil {
		t.Fatal(err)
	}
	elapsed := time.Since(start)
	t.Cleanup(watcher.Stop)
	limit := 10 * time.Second
	if runtime.GOOS == "windows" {
		limit = 20 * time.Second
	}
	if elapsed > limit {
		t.Fatalf("varredura inicial de 10k levou %s", elapsed)
	}
	watcher.scanMu.Lock()
	count := len(watcher.snapshot)
	watcher.scanMu.Unlock()
	if count != 10000 {
		t.Fatalf("snapshot: %d notas", count)
	}
}

func fmtName(i int) string {
	const digits = "0123456789"
	s := make([]byte, 5)
	for p := 4; p >= 0; p-- {
		s[p] = digits[i%10]
		i /= 10
	}
	return string(s) + ".md"
}
