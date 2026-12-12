package services

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"unicode/utf8"
)

type FileNode struct {
	Name     string     `json:"name"`
	Path     string     `json:"path"`
	IsDir    bool       `json:"isDir"`
	Children []FileNode `json:"children,omitempty"`
}

type FileService struct {
	rootPath string
	writeMu  sync.Mutex
}

// GuardedWrite é o resultado de uma escrita condicionada ao conteúdo visto.
type GuardedWrite struct {
	Written    bool
	Disk       string
	Deleted    bool
	Unreadable bool
}

func NewFileService(rootPath string) *FileService {
	return &FileService{
		rootPath: rootPath,
	}
}

func (s *FileService) GetFileTree() ([]FileNode, error) {
	return s.readDir(s.rootPath)
}

func (s *FileService) readDir(path string) ([]FileNode, error) {
	entries, err := os.ReadDir(path)
	if err != nil {
		return nil, err
	}

	var nodes []FileNode
	for _, entry := range entries {
		name := entry.Name()
		if name == "." || name == ".." {
			continue
		}
		// temporários da escrita atômica nunca são notas
		if strings.HasPrefix(name, ".carmem-tmp-") || isIgnoredName(name) {
			continue
		}

		fullPath := filepath.Join(path, name)
		isDir := entry.IsDir()

		node := FileNode{
			Name:  name,
			Path:  filepath.ToSlash(fullPath),
			IsDir: isDir,
		}

		if isDir {
			children, err := s.readDir(fullPath)
			if err != nil {
				return nil, err
			}
			node.Children = children
		}

		nodes = append(nodes, node)
	}

	return nodes, nil
}

func (s *FileService) safePath(path string) (string, error) {
	clean, err := filepath.Abs(filepath.Clean(path))
	if err != nil {
		return "", err
	}
	root, err := filepath.Abs(filepath.Clean(s.rootPath))
	if err != nil {
		return "", err
	}
	// A raiz precisa existir e resolver; sem isso a contenção degradaria em
	// silêncio para o diretório pai do vault.
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		return "", errors.New("pasta de documentos não encontrada")
	}

	// Symlink no componente final não é operável — exceto quando ele É a raiz
	// do vault (vault configurado num caminho que é symlink).
	if info, err := os.Lstat(clean); err == nil && info.Mode()&os.ModeSymlink != 0 {
		resolved, rerr := filepath.EvalSymlinks(clean)
		if rerr != nil || resolved != realRoot {
			return "", errors.New("não é possível operar através de link simbólico")
		}
	}

	// Resolve o ancestral existente mais próximo e remonta o resto do caminho,
	// preservando segmentos que ainda não existem.
	parent := filepath.Dir(clean)
	existing := parent
	for {
		if _, err := os.Lstat(existing); err == nil {
			break
		}
		up := filepath.Dir(existing)
		if up == existing {
			return "", errors.New("caminho inválido")
		}
		existing = up
	}
	realExisting, err := filepath.EvalSymlinks(existing)
	if err != nil {
		return "", err
	}
	tail, err := filepath.Rel(existing, clean)
	if err != nil {
		return "", err
	}
	target := filepath.Join(realExisting, tail)

	rel, err := filepath.Rel(realRoot, target)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", errors.New("path traversal not allowed")
	}

	return target, nil
}

func (s *FileService) isRoot(target string) bool {
	root, err := filepath.Abs(filepath.Clean(s.rootPath))
	if err != nil {
		return false
	}
	if real, err := filepath.EvalSymlinks(root); err == nil {
		root = real
	}
	return filepath.Clean(target) == filepath.Clean(root)
}

// nome simples: sem separador, sem "..", sem escapar da pasta pai
func validName(name string) error {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || trimmed == "." || trimmed == ".." {
		return errors.New("nome inválido")
	}
	if strings.ContainsAny(trimmed, "/\\") || filepath.Base(trimmed) != trimmed {
		return errors.New("o nome não pode conter barras")
	}
	return nil
}

// validNotePath aceita um nome simples ou um caminho relativo dentro do
// cofre (usado por [[pasta/Nota]] para criar a nota no diretório existente).
func validNotePath(name string) error {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || strings.ContainsRune(trimmed, 0) {
		return errors.New("nome inválido")
	}
	normalized := strings.ReplaceAll(trimmed, "\\", "/")
	if strings.HasPrefix(normalized, "/") || filepath.IsAbs(trimmed) {
		return errors.New("caminho inválido")
	}
	for _, part := range strings.Split(normalized, "/") {
		if part == "" || part == "." || part == ".." {
			return errors.New("nome inválido")
		}
	}
	return nil
}

func (s *FileService) CreateFile(name, parentPath string) error {
	if parentPath == "" {
		parentPath = s.rootPath
	}
	if err := validNotePath(name); err != nil {
		return err
	}

	filePath := filepath.Join(parentPath, name)
	safePath, err := s.safePath(filePath)
	if err != nil {
		return err
	}

	// O_EXCL: nunca truncar um arquivo que já existe
	f, err := os.OpenFile(safePath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
	if err != nil {
		if os.IsExist(err) {
			return fmt.Errorf("já existe um arquivo com esse nome")
		}
		return err
	}
	return f.Close()
}

func (s *FileService) CreateFolder(name, parentPath string) error {
	if parentPath == "" {
		parentPath = s.rootPath
	}

	if err := validName(name); err != nil {
		return err
	}
	folderPath := filepath.Join(parentPath, name)
	safeFolder, err := s.safePath(folderPath)
	if err != nil {
		return err
	}
	if _, err := os.Stat(safeFolder); err == nil {
		return errors.New("já existe uma pasta com esse nome")
	}
	return os.MkdirAll(safeFolder, 0755)
}

func (s *FileService) ReadFile(path string) (string, error) {
	safePath, err := s.safePath(path)
	if err != nil {
		return "", err
	}
	data, err := os.ReadFile(safePath)
	if err != nil {
		return "", err
	}
	// JSON/Wails não transporta bytes inválidos sem perda; recusar a leitura é
	// mais seguro do que abrir e reescrever o arquivo corrompido.
	if !utf8.Valid(data) {
		return "", errors.New("arquivo não está em UTF-8")
	}
	return string(data), nil
}

func (s *FileService) WriteFile(path, content string) error {
	safePath, err := s.safePath(path)
	if err != nil {
		return err
	}
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	return writeFileAtomic(safePath, []byte(content))
}

// WriteFileIfUnchanged recusa a gravação quando o disco não é mais o esperado.
// shortcut: expected vazio também cria arquivo novo; uma deleção externa de
// nota vazia pode ser recriada pelo próximo save.
func (s *FileService) WriteFileIfUnchanged(path, content, expected string) (GuardedWrite, error) {
	safePath, err := s.safePath(path)
	if err != nil {
		return GuardedWrite{}, err
	}

	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	written, err := writeFileAtomicIfUnchanged(safePath, []byte(content), []byte(expected))
	if err != nil {
		return GuardedWrite{}, err
	}
	if written {
		return GuardedWrite{Written: true}, nil
	}

	data, readErr := os.ReadFile(safePath)
	if os.IsNotExist(readErr) {
		return GuardedWrite{Deleted: true}, nil
	}
	if readErr != nil {
		return GuardedWrite{}, readErr
	}
	if !utf8.Valid(data) {
		return GuardedWrite{Unreadable: true}, nil
	}
	return GuardedWrite{Disk: string(data)}, nil
}

func (s *FileService) Delete(path string) error {
	safePath, err := s.safePath(path)
	if err != nil {
		return err
	}
	if s.isRoot(safePath) {
		return errors.New("não é possível excluir a pasta de documentos")
	}
	info, err := os.Stat(safePath)
	if err != nil {
		return err
	}

	if info.IsDir() {
		return os.RemoveAll(safePath)
	}
	return os.Remove(safePath)
}

func (s *FileService) Rename(oldPath, newName string) error {
	if err := validName(newName); err != nil {
		return err
	}
	safeOld, err := s.safePath(oldPath)
	if err != nil {
		return err
	}
	newPath, err := s.safePath(filepath.Join(filepath.Dir(safeOld), newName))
	if err != nil {
		return err
	}
	if newPath == safeOld {
		return nil
	}
	if info, statErr := os.Stat(newPath); statErr == nil {
		oldInfo, oldErr := os.Stat(safeOld)
		// mesmo arquivo (rename só de caixa em FS case-insensitive) é permitido
		if oldErr != nil || !os.SameFile(info, oldInfo) {
			return errors.New("já existe um item com esse nome")
		}
	}
	return os.Rename(safeOld, newPath)
}

func (s *FileService) MoveFile(oldPath, newParentPath string) error {
	safeOld, err := s.safePath(oldPath)
	if err != nil {
		return err
	}
	safeParent, err := s.safePath(newParentPath)
	if err != nil {
		return err
	}
	info, err := os.Stat(safeParent)
	if err != nil || !info.IsDir() {
		return errors.New("destino inválido")
	}
	newPath := filepath.Join(safeParent, filepath.Base(safeOld))
	if newPath == safeOld {
		return nil
	}
	if _, err := os.Stat(newPath); err == nil {
		return errors.New("já existe um item com esse nome no destino")
	}
	return os.Rename(safeOld, newPath)
}

func (s *FileService) FileExists(path string) bool {
	safePath, err := s.safePath(path)
	if err != nil {
		return false
	}
	_, err = os.Stat(safePath)
	return err == nil
}
