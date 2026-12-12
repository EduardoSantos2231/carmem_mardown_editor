package services

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	defaultHistoryMaxVersions     = 50
	defaultHistoryMaxBytesPerNote = 5 << 20
	defaultHistoryMaxAge          = 90 * 24 * time.Hour
	defaultHistoryMaxBytes        = 500 << 20
)

var historyIDRe = regexp.MustCompile(`^[0-9]+-[0-9a-f]{8}$`)

// HistoryVersion é uma versão salva de uma nota.
type HistoryVersion struct {
	ID      string    `json:"id"`
	SavedAt time.Time `json:"savedAt"`
	Size    int64     `json:"size"`
}

// HistoryService guarda snapshots fora do cofre, por nota, com retenção
// limitada por contagem e bytes. O snapshot só é criado depois do save.
type HistoryService struct {
	mu              sync.Mutex
	files           *FileService
	baseDir         string
	vaultKey        string
	now             func() time.Time
	maxVersions     int
	maxBytesPerNote int64
	maxAge          time.Duration
	maxBytes        int64
}

func NewHistoryService(files *FileService) (*HistoryService, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	return newHistoryService(files, filepath.Join(home, ".carmem", "history")), nil
}

func newHistoryService(files *FileService, baseDir string) *HistoryService {
	root, err := filepath.Abs(files.rootPath)
	if err != nil {
		root = files.rootPath
	}
	sum := sha256.Sum256([]byte(filepath.ToSlash(filepath.Clean(root))))
	return &HistoryService{
		files:           files,
		baseDir:         baseDir,
		vaultKey:        hex.EncodeToString(sum[:8]),
		now:             time.Now,
		maxVersions:     defaultHistoryMaxVersions,
		maxBytesPerNote: defaultHistoryMaxBytesPerNote,
		maxAge:          defaultHistoryMaxAge,
		maxBytes:        defaultHistoryMaxBytes,
	}
}

// Snapshot grava o conteúdo recém-salvo. Conteúdo igual à última versão é
// ignorado. Falha de histórico nunca deve derrubar o save principal.
func (s *HistoryService) Snapshot(itemPath, content string) error {
	if !strings.HasSuffix(strings.ToLower(itemPath), ".md") {
		return nil
	}
	key, err := s.noteKey(itemPath)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	dir := filepath.Join(s.baseDir, s.vaultKey, key)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	versions, err := listHistoryVersions(dir)
	if err != nil {
		return err
	}
	if len(versions) > 0 {
		latest := versions[0]
		if latest.Size == int64(len(content)) {
			if data, err := os.ReadFile(filepath.Join(dir, latest.ID+".snap")); err == nil && string(data) == content {
				return nil
			}
		}
	}

	id, err := newRecoveryID(s.now)
	if err != nil {
		return err
	}
	if err := writePrivateAtomic(filepath.Join(dir, id+".snap"), []byte(content)); err != nil {
		return err
	}
	return s.pruneLocked(dir)
}

func (s *HistoryService) List(itemPath string) ([]HistoryVersion, error) {
	key, err := s.noteKey(itemPath)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return listHistoryVersions(filepath.Join(s.baseDir, s.vaultKey, key))
}

// Read devolve uma versão específica para a UI visualizar/restaurar.
func (s *HistoryService) Read(itemPath, id string) (string, error) {
	if !historyIDRe.MatchString(id) {
		return "", errors.New("versão inválida")
	}
	key, err := s.noteKey(itemPath)
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	data, err := os.ReadFile(filepath.Join(s.baseDir, s.vaultKey, key, id+".snap"))
	if err != nil {
		return "", err
	}
	if !utf8.Valid(data) {
		return "", errors.New("versão do histórico está corrompida")
	}
	return string(data), nil
}

// Cleanup remove versões antigas e aplica o teto global de bytes em todos os
// cofres guardados no histórico.
func (s *HistoryService) Cleanup() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	vaultEntries, err := os.ReadDir(s.baseDir)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}

	type versionFile struct {
		path    string
		version HistoryVersion
	}
	var all []versionFile
	now := s.now()
	for _, vaultEntry := range vaultEntries {
		if !vaultEntry.IsDir() {
			continue
		}
		vaultDir := filepath.Join(s.baseDir, vaultEntry.Name())
		noteEntries, err := os.ReadDir(vaultDir)
		if err != nil {
			continue
		}
		for _, noteEntry := range noteEntries {
			if !noteEntry.IsDir() {
				continue
			}
			dir := filepath.Join(vaultDir, noteEntry.Name())
			versions, err := listHistoryVersions(dir)
			if err != nil {
				continue
			}
			remaining := 0
			for _, version := range versions {
				p := filepath.Join(dir, version.ID+".snap")
				if s.maxAge > 0 && now.Sub(version.SavedAt) > s.maxAge {
					_ = os.Remove(p)
					continue
				}
				all = append(all, versionFile{path: p, version: version})
				remaining++
			}
			if remaining == 0 {
				_ = os.Remove(dir)
			}
		}
		_ = os.Remove(vaultDir)
	}

	var total int64
	for _, item := range all {
		total += item.version.Size
	}
	if s.maxBytes <= 0 || total <= s.maxBytes {
		return nil
	}
	sort.Slice(all, func(i, j int) bool {
		if !all[i].version.SavedAt.Equal(all[j].version.SavedAt) {
			return all[i].version.SavedAt.Before(all[j].version.SavedAt)
		}
		return all[i].version.ID < all[j].version.ID
	})
	for _, item := range all {
		if total <= s.maxBytes {
			break
		}
		if err := os.Remove(item.path); err == nil {
			total -= item.version.Size
		}
	}
	return nil
}

func (s *HistoryService) pruneLocked(dir string) error {
	versions, err := listHistoryVersions(dir)
	if err != nil {
		return err
	}
	var total int64
	for _, version := range versions {
		total += version.Size
	}
	if len(versions) <= s.maxVersions && (s.maxBytesPerNote <= 0 || total <= s.maxBytesPerNote) {
		return nil
	}

	var keptBytes int64
	for i, version := range versions {
		keep := i == 0 // a versão mais nova sempre fica
		if keep {
			keptBytes += version.Size
			continue
		}
		overCount := s.maxVersions > 0 && i >= s.maxVersions
		overBytes := s.maxBytesPerNote > 0 && keptBytes+version.Size > s.maxBytesPerNote
		if overCount || overBytes {
			_ = os.Remove(filepath.Join(dir, version.ID+".snap"))
			continue
		}
		keptBytes += version.Size
	}
	return nil
}

func (s *HistoryService) noteKey(itemPath string) (string, error) {
	if _, err := s.files.safePath(itemPath); err != nil {
		return "", err
	}
	abs, err := filepath.Abs(itemPath)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256([]byte(filepath.ToSlash(filepath.Clean(abs))))
	return hex.EncodeToString(sum[:8]), nil
}

func listHistoryVersions(dir string) ([]HistoryVersion, error) {
	entries, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return []HistoryVersion{}, nil
	}
	if err != nil {
		return nil, err
	}

	versions := make([]HistoryVersion, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".snap") {
			continue
		}
		id := strings.TrimSuffix(entry.Name(), ".snap")
		if !historyIDRe.MatchString(id) {
			continue
		}
		info, err := entry.Info()
		if err != nil || !info.Mode().IsRegular() {
			continue
		}
		savedAt, ok := historyTime(id)
		if !ok {
			continue
		}
		versions = append(versions, HistoryVersion{
			ID:      id,
			SavedAt: savedAt,
			Size:    info.Size(),
		})
	}
	sort.Slice(versions, func(i, j int) bool {
		if !versions[i].SavedAt.Equal(versions[j].SavedAt) {
			return versions[i].SavedAt.After(versions[j].SavedAt)
		}
		return versions[i].ID > versions[j].ID
	})
	return versions, nil
}

func historyTime(id string) (time.Time, bool) {
	parts := strings.SplitN(id, "-", 2)
	if len(parts) != 2 {
		return time.Time{}, false
	}
	n, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil {
		return time.Time{}, false
	}
	return time.Unix(0, n), true
}

// writePrivateAtomic usa temporário 0600 no mesmo diretório; o conteúdo das
// notas não deve ficar legível por outros usuários.
func writePrivateAtomic(path string, data []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".carmem-tmp-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	discard := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if err := tmp.Chmod(0600); err != nil {
		discard()
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		discard()
		return err
	}
	if err := tmp.Sync(); err != nil {
		discard()
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	if err := renameFile(tmpName, path); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	syncDir(filepath.Dir(path))
	return nil
}
