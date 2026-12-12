package services

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	defaultTrashMaxAge   = 30 * 24 * time.Hour
	defaultTrashMaxBytes = 1 << 30
)

var trashIDRe = regexp.MustCompile(`^[0-9]+-[0-9a-f]{8}$`)

// TrashItem é o que a UI precisa para listar e restaurar.
type TrashItem struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Path      string    `json:"path"`
	IsDir     bool      `json:"isDir"`
	DeletedAt time.Time `json:"deletedAt"`
}

// RestoreResult separa restauração concluída de conflito de nome.
type RestoreResult struct {
	Restored bool   `json:"restored"`
	Conflict bool   `json:"conflict"`
	Path     string `json:"path"`
}

type trashMeta struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	RelPath   string    `json:"relPath"`
	VaultRoot string    `json:"vaultRoot"`
	IsDir     bool      `json:"isDir"`
	DeletedAt time.Time `json:"deletedAt"`
}

// TrashService move itens para uma lixeira fora do cofre. A lixeira é global,
// mas cada item guarda o cofre de origem e só é listado no cofre atual.
type TrashService struct {
	mu       sync.Mutex
	files    *FileService
	trashDir string
	now      func() time.Time
	rename   func(string, string) error
	maxAge   time.Duration
	maxBytes int64
}

func NewTrashService(files *FileService) (*TrashService, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	return newTrashService(files, filepath.Join(home, ".carmem", "trash")), nil
}

func newTrashService(files *FileService, trashDir string) *TrashService {
	return &TrashService{
		files:    files,
		trashDir: trashDir,
		now:      time.Now,
		rename:   os.Rename,
		maxAge:   defaultTrashMaxAge,
		maxBytes: defaultTrashMaxBytes,
	}
}

// Move retira o item do cofre preservando conteúdo e caminho de origem.
func (s *TrashService) Move(itemPath string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	safePath, err := s.files.safePath(itemPath)
	if err != nil {
		return err
	}
	if s.files.isRoot(safePath) {
		return errors.New("não é possível excluir a pasta de documentos")
	}
	if pathContains(safePath, s.trashDir) {
		return errors.New("não é possível excluir a lixeira")
	}
	info, err := os.Lstat(safePath)
	if err != nil {
		return err
	}
	rel, err := s.relPath(safePath)
	if err != nil {
		return err
	}

	id, err := newRecoveryID(s.now)
	if err != nil {
		return err
	}
	itemDir := filepath.Join(s.trashDir, id)
	dataPath := filepath.Join(itemDir, "data")
	if err := os.MkdirAll(itemDir, 0700); err != nil {
		return err
	}

	meta := trashMeta{
		ID:        id,
		Name:      filepath.Base(rel),
		RelPath:   rel,
		VaultRoot: s.vaultRoot(),
		IsDir:     info.IsDir(),
		DeletedAt: s.now().UTC(),
	}
	if err := writeTrashMeta(itemDir, meta); err != nil {
		_ = os.RemoveAll(itemDir)
		return err
	}
	if err := s.movePath(safePath, dataPath); err != nil {
		// Se a cópia chegou a existir, ela fica na lixeira: apagar itemDir aqui
		// poderia destruir o único resto de uma origem parcialmente removida.
		return err
	}

	// Falha de limpeza não pode transformar uma exclusão concluída em erro.
	_ = s.cleanupLocked()
	return nil
}

func (s *TrashService) List() ([]TrashItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := os.ReadDir(s.trashDir)
	if os.IsNotExist(err) {
		return []TrashItem{}, nil
	}
	if err != nil {
		return nil, err
	}

	items := make([]TrashItem, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() || !trashIDRe.MatchString(entry.Name()) {
			continue
		}
		meta, dataPath, err := s.readItem(entry.Name())
		if err != nil {
			continue
		}
		if meta.VaultRoot != s.vaultRoot() {
			continue
		}
		if _, err := os.Lstat(dataPath); err != nil {
			continue
		}
		items = append(items, TrashItem{
			ID:        meta.ID,
			Name:      meta.Name,
			Path:      meta.RelPath,
			IsDir:     meta.IsDir,
			DeletedAt: meta.DeletedAt,
		})
	}
	sort.Slice(items, func(i, j int) bool {
		if !items[i].DeletedAt.Equal(items[j].DeletedAt) {
			return items[i].DeletedAt.After(items[j].DeletedAt)
		}
		return items[i].ID > items[j].ID
	})
	return items, nil
}

// Restore devolve o item ao caminho original. Nome vazio usa o nome original.
// Arquivo existente gera Conflict e nunca é sobrescrito.
func (s *TrashService) Restore(id, name string) (RestoreResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !trashIDRe.MatchString(id) {
		return RestoreResult{}, errors.New("item da lixeira inválido")
	}
	meta, dataPath, err := s.readItem(id)
	if err != nil {
		return RestoreResult{}, err
	}
	if meta.VaultRoot != s.vaultRoot() {
		return RestoreResult{}, errors.New("este item pertence a outro cofre")
	}
	if _, err := os.Lstat(dataPath); err != nil {
		return RestoreResult{}, errors.New("conteúdo da lixeira não encontrado")
	}

	restoreName := strings.TrimSpace(name)
	if restoreName == "" {
		restoreName = meta.Name
	}
	if err := validName(restoreName); err != nil {
		return RestoreResult{}, err
	}
	if !meta.IsDir && strings.HasSuffix(strings.ToLower(meta.Name), ".md") {
		if !strings.HasSuffix(strings.ToLower(restoreName), ".md") {
			restoreName += ".md"
		}
	}

	targetRel := path.Join(path.Dir(filepath.ToSlash(meta.RelPath)), restoreName)
	targetPath := filepath.Join(s.files.rootPath, filepath.FromSlash(targetRel))
	safeTarget, err := s.files.safePath(targetPath)
	if err != nil {
		return RestoreResult{}, err
	}
	if _, err := os.Lstat(safeTarget); err == nil {
		return RestoreResult{Conflict: true, Path: filepath.ToSlash(targetPath)}, nil
	}
	if err := os.MkdirAll(filepath.Dir(safeTarget), 0755); err != nil {
		return RestoreResult{}, err
	}
	if err := s.movePath(dataPath, safeTarget); err != nil {
		return RestoreResult{}, err
	}
	_ = os.RemoveAll(filepath.Join(s.trashDir, id))
	return RestoreResult{Restored: true, Path: filepath.ToSlash(targetPath)}, nil
}

// Cleanup remove itens por idade e tamanho, sempre do mais antigo para o mais
// novo. Roda no startup e após cada exclusão.
func (s *TrashService) Cleanup() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.cleanupLocked()
}

func (s *TrashService) cleanupLocked() error {
	entries, err := os.ReadDir(s.trashDir)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}

	type item struct {
		dir  string
		meta trashMeta
		size int64
	}
	var items []item
	var total int64
	for _, entry := range entries {
		if !entry.IsDir() || !trashIDRe.MatchString(entry.Name()) {
			continue
		}
		meta, dataPath, err := s.readItem(entry.Name())
		if err != nil {
			continue
		}
		if _, err := os.Lstat(dataPath); err != nil {
			_ = os.RemoveAll(filepath.Join(s.trashDir, entry.Name()))
			continue
		}
		size := pathSize(dataPath)
		items = append(items, item{
			dir:  filepath.Join(s.trashDir, entry.Name()),
			meta: meta,
			size: size,
		})
		total += size
	}
	sort.Slice(items, func(i, j int) bool {
		if !items[i].meta.DeletedAt.Equal(items[j].meta.DeletedAt) {
			return items[i].meta.DeletedAt.Before(items[j].meta.DeletedAt)
		}
		return items[i].meta.ID < items[j].meta.ID
	})

	now := s.now()
	for i, it := range items {
		tooOld := s.maxAge > 0 && now.Sub(it.meta.DeletedAt) > s.maxAge
		// O teto de bytes é suave: o item mais novo nunca sai só por tamanho,
		// senão a exclusão que acabou de acontecer viraria apagamento definitivo.
		newest := i == len(items)-1
		tooBig := !newest && s.maxBytes > 0 && total > s.maxBytes
		if !tooOld && !tooBig {
			continue
		}
		if err := os.RemoveAll(it.dir); err != nil {
			continue
		}
		total -= it.size
	}
	return nil
}

func (s *TrashService) readItem(id string) (trashMeta, string, error) {
	itemDir := filepath.Join(s.trashDir, id)
	data, err := os.ReadFile(filepath.Join(itemDir, "meta.json"))
	if err != nil {
		return trashMeta{}, "", err
	}
	var meta trashMeta
	if err := json.Unmarshal(data, &meta); err != nil {
		return trashMeta{}, "", err
	}
	if meta.ID != id || meta.Name == "" || meta.VaultRoot == "" {
		return trashMeta{}, "", errors.New("metadata da lixeira inválida")
	}
	if err := validName(meta.Name); err != nil {
		return trashMeta{}, "", err
	}
	rel := filepath.ToSlash(filepath.Clean(filepath.FromSlash(meta.RelPath)))
	if rel == "." || rel == ".." || strings.HasPrefix(rel, "../") || filepath.IsAbs(rel) {
		return trashMeta{}, "", errors.New("caminho da lixeira inválido")
	}
	return meta, filepath.Join(itemDir, "data"), nil
}

func (s *TrashService) relPath(safePath string) (string, error) {
	realRoot, err := filepath.EvalSymlinks(s.files.rootPath)
	if err != nil {
		return "", err
	}
	rel, err := filepath.Rel(realRoot, safePath)
	if err != nil {
		return "", err
	}
	rel = filepath.ToSlash(rel)
	if rel == "." || rel == ".." || strings.HasPrefix(rel, "../") {
		return "", errors.New("caminho fora do cofre")
	}
	return rel, nil
}

func (s *TrashService) vaultRoot() string {
	root, err := filepath.Abs(s.files.rootPath)
	if err != nil {
		return filepath.Clean(s.files.rootPath)
	}
	return filepath.Clean(root)
}

func (s *TrashService) movePath(src, dst string) error {
	if err := s.rename(src, dst); err == nil {
		return nil
	}
	// Volumes diferentes: copia para um temporário ignorado pela árvore e só
	// publica com rename; uma queda no meio não deixa item truncado.
	id, err := newRecoveryID(s.now)
	if err != nil {
		return err
	}
	tmp := filepath.Join(filepath.Dir(dst), ".carmem-tmp-"+filepath.Base(dst)+"-"+id)
	if err := copyPath(src, tmp); err != nil {
		_ = os.RemoveAll(tmp)
		return err
	}
	if err := s.rename(tmp, dst); err != nil {
		_ = os.RemoveAll(tmp)
		return err
	}
	if err := os.RemoveAll(src); err != nil {
		return fmt.Errorf("item copiado para a lixeira, mas a origem não pôde ser removida: %w", err)
	}
	return nil
}

func writeTrashMeta(itemDir string, meta trashMeta) error {
	data, err := json.Marshal(meta)
	if err != nil {
		return err
	}
	metaPath := filepath.Join(itemDir, "meta.json")
	if err := writeFileAtomic(metaPath, data); err != nil {
		return err
	}
	_ = os.Chmod(metaPath, 0600)
	return nil
}

func newRecoveryID(now func() time.Time) (string, error) {
	var suffix [4]byte
	if _, err := rand.Read(suffix[:]); err != nil {
		return "", err
	}
	return fmt.Sprintf("%d-%s", now().UnixNano(), hex.EncodeToString(suffix[:])), nil
}

func copyPath(src, dst string) error {
	info, err := os.Lstat(src)
	if err != nil {
		return err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		link, err := os.Readlink(src)
		if err != nil {
			return err
		}
		return os.Symlink(link, dst)
	}
	if info.IsDir() {
		if err := os.MkdirAll(dst, info.Mode().Perm()); err != nil {
			return err
		}
		entries, err := os.ReadDir(src)
		if err != nil {
			return err
		}
		for _, entry := range entries {
			if err := copyPath(filepath.Join(src, entry.Name()), filepath.Join(dst, entry.Name())); err != nil {
				return err
			}
		}
		return nil
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("tipo de arquivo não suportado: %s", src)
	}
	return copyFile(src, dst, info.Mode().Perm())
}

func copyFile(src, dst string, perm os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()

	out, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, perm)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		_ = os.Remove(dst)
		return err
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		_ = os.Remove(dst)
		return err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(dst)
		return err
	}
	syncDir(filepath.Dir(dst))
	return nil
}

func pathSize(root string) int64 {
	var total int64
	_ = filepath.WalkDir(root, func(_ string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return nil
		}
		if info, err := entry.Info(); err == nil && info.Mode().IsRegular() {
			total += info.Size()
		}
		return nil
	})
	return total
}

func pathContains(parent, child string) bool {
	rel, err := filepath.Rel(filepath.Clean(parent), filepath.Clean(child))
	if err != nil {
		return false
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)))
}
