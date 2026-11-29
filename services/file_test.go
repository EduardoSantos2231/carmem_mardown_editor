package services

import (
	"os"
	"path/filepath"
	"testing"
)

func newTestService(t *testing.T) (*FileService, string) {
	t.Helper()
	root := t.TempDir()
	return NewFileService(root), root
}

func TestSafePathRejectsEscape(t *testing.T) {
	svc, root := newTestService(t)

	if _, err := svc.safePath(filepath.Join(root, "..", "fora.md")); err == nil {
		t.Fatal("esperava erro para caminho fora da raiz")
	}

	// prefixo parecido não pode passar como se estivesse dentro
	irmão := root + "-outra"
	if _, err := svc.safePath(filepath.Join(irmão, "x.md")); err == nil {
		t.Fatal("esperava erro para pasta irmã com prefixo igual")
	}

	if _, err := svc.safePath(filepath.Join(root, "sub", "nota.md")); err != nil {
		t.Fatalf("caminho válido recusado: %v", err)
	}
}

func TestCreateFileAndFolderRejectTraversal(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.CreateFile("../fora.md", root); err == nil {
		t.Fatal("CreateFile aceitou ../")
	}
	if err := svc.CreateFolder("../fora", root); err == nil {
		t.Fatal("CreateFolder aceitou ../")
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(root), "fora.md")); err == nil {
		t.Fatal("arquivo criado fora da raiz")
	}
}

func TestCreateFileDoesNotTruncate(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.CreateFile("nota.md", root); err != nil {
		t.Fatalf("primeira criação falhou: %v", err)
	}
	if err := svc.WriteFile(filepath.Join(root, "nota.md"), "conteúdo"); err != nil {
		t.Fatal(err)
	}
	if err := svc.CreateFile("nota.md", root); err == nil {
		t.Fatal("criação repetida deveria falhar")
	}

	data, err := os.ReadFile(filepath.Join(root, "nota.md"))
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != "conteúdo" {
		t.Fatalf("arquivo foi truncado: %q", string(data))
	}
}

func TestRenameDoesNotOverwrite(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.WriteFile(filepath.Join(root, "a.md"), "A"); err != nil {
		t.Fatal(err)
	}
	if err := svc.WriteFile(filepath.Join(root, "b.md"), "B"); err != nil {
		t.Fatal(err)
	}

	if err := svc.Rename(filepath.Join(root, "b.md"), "a.md"); err == nil {
		t.Fatal("rename deveria recusar destino existente")
	}
	if err := svc.Rename(filepath.Join(root, "b.md"), "../c.md"); err == nil {
		t.Fatal("rename deveria recusar nome com barra")
	}

	data, _ := os.ReadFile(filepath.Join(root, "a.md"))
	if string(data) != "A" {
		t.Fatalf("destino foi sobrescrito: %q", string(data))
	}
}

func TestMoveFileRejectsFileDestination(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.WriteFile(filepath.Join(root, "a.md"), "A"); err != nil {
		t.Fatal(err)
	}
	if err := svc.WriteFile(filepath.Join(root, "b.md"), "B"); err != nil {
		t.Fatal(err)
	}

	if err := svc.MoveFile(filepath.Join(root, "a.md"), filepath.Join(root, "b.md")); err == nil {
		t.Fatal("mover para arquivo deveria falhar")
	}
}
