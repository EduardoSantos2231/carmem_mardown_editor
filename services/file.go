package services

import (
	"fmt"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

type FileNode struct {
	Name     string     `json:"name"`
	Path     string     `json:"path"`
	IsDir    bool       `json:"isDir"`
	Children []FileNode `json:"children,omitempty"`
}

type FileService struct {
	rootPath string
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

		fullPath := filepath.Join(path, name)
		isDir := entry.IsDir()

		node := FileNode{
			Name:  name,
			Path:  fullPath,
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
	rel, err := filepath.Rel(root, clean)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", errors.New("path traversal not allowed")
	}
	return clean, nil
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

func (s *FileService) CreateFile(name, parentPath string) error {
	if parentPath == "" {
		parentPath = s.rootPath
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
	return string(data), nil
}

func (s *FileService) WriteFile(path, content string) error {
	safePath, err := s.safePath(path)
	if err != nil {
		return err
	}
	return os.WriteFile(safePath, []byte(content), 0644)
}

func (s *FileService) Delete(path string) error {
	safePath, err := s.safePath(path)
	if err != nil {
		return err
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
	newPath := filepath.Join(filepath.Dir(safeOld), newName)
	if newPath == safeOld {
		return nil
	}
	if _, err := os.Stat(newPath); err == nil {
		return errors.New("já existe um item com esse nome")
	}
	return os.Rename(safeOld, newPath)
}

func (s *FileService) MoveFile(oldPath, newParentPath string) error {
	safeOld, err := s.safePath(oldPath)
	if err != nil {
		return err
	}
	if _, err := s.safePath(newParentPath); err != nil {
		return err
	}
	info, err := os.Stat(newParentPath)
	if err != nil || !info.IsDir() {
		return errors.New("destino inválido")
	}
	newPath := filepath.Join(newParentPath, filepath.Base(safeOld))
	if newPath == safeOld {
		return nil
	}
	if _, err := os.Stat(newPath); err == nil {
		return errors.New("já existe um item com esse nome no destino")
	}
	return os.Rename(safeOld, newPath)
}

func (s *FileService) FileExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}
