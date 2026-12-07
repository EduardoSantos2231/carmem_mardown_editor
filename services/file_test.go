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

func TestSafePathRejectsSymlinkDirEscape(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	svc := NewFileService(root)

	if err := os.Symlink(outside, filepath.Join(root, "atalho")); err != nil {
		t.Skipf("symlink indisponível: %v", err)
	}

	if err := svc.WriteFile(filepath.Join(root, "atalho", "fora.md"), "x"); err == nil {
		t.Fatal("escrita através de symlink para fora deveria falhar")
	}
	if _, err := os.Stat(filepath.Join(outside, "fora.md")); err == nil {
		t.Fatal("arquivo foi criado fora do vault via symlink")
	}
}

func TestSafePathRejectsSymlinkFile(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	svc := NewFileService(root)

	alvo := filepath.Join(outside, "alvo.md")
	if err := os.WriteFile(alvo, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(alvo, filepath.Join(root, "atalho.md")); err != nil {
		t.Skipf("symlink indisponível: %v", err)
	}

	if err := svc.WriteFile(filepath.Join(root, "atalho.md"), "invasor"); err == nil {
		t.Fatal("escrita através de symlink de arquivo deveria falhar")
	}
	data, _ := os.ReadFile(alvo)
	if string(data) != "original" {
		t.Fatalf("arquivo fora do vault foi alterado: %q", string(data))
	}
}

func TestMoveFileDoesNotOverwrite(t *testing.T) {
	svc, root := newTestService(t)

	destino := filepath.Join(root, "sub")
	if err := os.MkdirAll(destino, 0755); err != nil {
		t.Fatal(err)
	}
	if err := svc.WriteFile(filepath.Join(root, "a.md"), "A"); err != nil {
		t.Fatal(err)
	}
	if err := svc.WriteFile(filepath.Join(destino, "a.md"), "A do destino"); err != nil {
		t.Fatal(err)
	}

	if err := svc.MoveFile(filepath.Join(root, "a.md"), destino); err == nil {
		t.Fatal("mover para pasta que já contém o nome deveria falhar")
	}
	data, _ := os.ReadFile(filepath.Join(destino, "a.md"))
	if string(data) != "A do destino" {
		t.Fatalf("destino foi sobrescrito: %q", string(data))
	}
}

func TestRenameCaseOnlyIsAllowed(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.WriteFile(filepath.Join(root, "a.md"), "A"); err != nil {
		t.Fatal(err)
	}
	if err := svc.Rename(filepath.Join(root, "a.md"), "A.md"); err != nil {
		t.Fatalf("rename só de caixa recusado: %v", err)
	}
}

func TestDeleteRootIsRejected(t *testing.T) {
	svc, root := newTestService(t)

	if err := svc.Delete(root); err == nil {
		t.Fatal("apagar a raiz do vault deveria ser recusado")
	}
	if _, err := os.Stat(root); err != nil {
		t.Fatal("a raiz foi removida")
	}
}

func TestSafePathKeepsMissingSegments(t *testing.T) {
	svc, root := newTestService(t)

	got, err := svc.safePath(filepath.Join(root, "sub", "nota.md"))
	if err != nil {
		t.Fatalf("caminho válido recusado: %v", err)
	}
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		t.Fatal(err)
	}
	want := filepath.Join(realRoot, "sub", "nota.md")
	if got != want {
		t.Fatalf("segmento inexistente foi descartado: got %q, want %q", got, want)
	}
}

func TestMoveFileToRootIsAllowed(t *testing.T) {
	svc, root := newTestService(t)

	sub := filepath.Join(root, "sub")
	if err := os.MkdirAll(sub, 0755); err != nil {
		t.Fatal(err)
	}
	if err := svc.WriteFile(filepath.Join(sub, "a.md"), "A"); err != nil {
		t.Fatal(err)
	}

	if err := svc.MoveFile(filepath.Join(sub, "a.md"), root); err != nil {
		t.Fatalf("mover para a raiz falhou: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "a.md")); err != nil {
		t.Fatal("arquivo não chegou na raiz")
	}
}

func TestSafePathFailsWhenRootMissing(t *testing.T) {
	root := filepath.Join(t.TempDir(), "sumiu")
	svc := NewFileService(root)

	if _, err := svc.safePath(filepath.Join(root, "a.md")); err == nil {
		t.Fatal("raiz inexistente deveria gerar erro")
	}
}

func TestFileTreeIgnoresVaultNoise(t *testing.T) {
	svc, root := newTestService(t)

	if err := os.WriteFile(filepath.Join(root, "Nota.md"), []byte("# Nota"), 0644); err != nil {
		t.Fatal(err)
	}
	for _, rel := range []string{
		".git/hidden.md",
		"node_modules/pkg/README.md",
		".carmem/cache.md",
	} {
		full := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte("# ruído"), 0644); err != nil {
			t.Fatal(err)
		}
	}

	tree, err := svc.GetFileTree()
	if err != nil {
		t.Fatal(err)
	}
	if len(tree) != 1 || tree[0].Name != "Nota.md" {
		t.Fatalf("árvore deveria conter só Nota.md: %+v", tree)
	}
}

func TestCreateFileValidatesRelativePath(t *testing.T) {
	svc, root := newTestService(t)

	for _, name := range []string{"", ".", "..", "../fora.md", "sub/../fora.md", "sub//nota.md", "sub/", "/abs.md"} {
		if err := svc.CreateFile(name, root); err == nil {
			t.Fatalf("CreateFile aceitou nome inválido %q", name)
		}
	}

	if err := os.MkdirAll(filepath.Join(root, "sub"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := svc.CreateFile("sub/nota.md", root); err != nil {
		t.Fatalf("caminho relativo válido recusado: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "sub", "nota.md")); err != nil {
		t.Fatal("nota não foi criada no subdiretório")
	}
}
