package services

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func withRenameFailure(t *testing.T, err error) {
	t.Helper()
	original := renameFile
	renameFile = func(_, _ string) error { return err }
	t.Cleanup(func() { renameFile = original })
}

func assertNoTempFiles(t *testing.T, dir string) {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".carmem-tmp-") {
			t.Fatalf("temporário vazou: %s", entry.Name())
		}
	}
}

func TestWriteFileAtomicPreservesFileOnRenameFailure(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "nota.md")
	if err := os.WriteFile(path, []byte("antigo"), 0600); err != nil {
		t.Fatal(err)
	}
	withRenameFailure(t, errors.New("disco cheio"))

	if err := writeFileAtomic(path, []byte("novo")); err == nil {
		t.Fatal("esperava erro no rename")
	}

	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "antigo" {
		t.Fatalf("arquivo original mudou: %q", got)
	}
	assertNoTempFiles(t, dir)
}

func TestWriteFileAtomicPreservesMode(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("permissões POSIX não se aplicam")
	}
	dir := t.TempDir()
	path := filepath.Join(dir, "nota.md")
	if err := os.WriteFile(path, []byte("antigo"), 0600); err != nil {
		t.Fatal(err)
	}

	if err := writeFileAtomic(path, []byte("novo")); err != nil {
		t.Fatal(err)
	}

	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := info.Mode().Perm(); got != 0600 {
		t.Fatalf("permissão mudou: %o", got)
	}
}

func TestFileServiceWriteFileIsAtomic(t *testing.T) {
	svc, root := newTestService(t)
	path := filepath.Join(root, "nota.md")
	if err := os.WriteFile(path, []byte("antigo"), 0644); err != nil {
		t.Fatal(err)
	}
	withRenameFailure(t, errors.New("sem espaço"))

	if err := svc.WriteFile(path, "novo"); err == nil {
		t.Fatal("esperava erro")
	}

	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "antigo" {
		t.Fatalf("conteúdo original mudou: %q", got)
	}
	assertNoTempFiles(t, root)
}

func TestFileTreeIgnoresAtomicTempFiles(t *testing.T) {
	svc, root := newTestService(t)
	if err := os.WriteFile(filepath.Join(root, "nota.md"), []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".carmem-tmp-123"), []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}

	tree, err := svc.GetFileTree()
	if err != nil {
		t.Fatal(err)
	}
	for _, node := range tree {
		if strings.HasPrefix(node.Name, ".carmem-tmp-") {
			t.Fatalf("temporário apareceu na árvore: %s", node.Name)
		}
	}
}

func TestConfigSaveUsesAtomicWrite(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	if err := os.WriteFile(path, []byte(`{"theme":"dark"}`), 0644); err != nil {
		t.Fatal(err)
	}
	svc := &ConfigService{
		configPath: path,
		config:     Config{Theme: "light", Documents: filepath.Join(dir, "vault")},
	}
	withRenameFailure(t, errors.New("falha no rename"))

	if err := svc.Save(); err == nil {
		t.Fatal("esperava erro")
	}

	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != `{"theme":"dark"}` {
		t.Fatalf("config original mudou: %q", got)
	}
	assertNoTempFiles(t, dir)
}
