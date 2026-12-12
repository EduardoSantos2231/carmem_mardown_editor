package services

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestReadFileRejectsInvalidUTF8(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "binario.md")
	raw := []byte{0xff, 0xfe, '#', ' ', 'x'}
	if err := os.WriteFile(path, raw, 0644); err != nil {
		t.Fatal(err)
	}

	svc := NewFileService(root)
	if _, err := svc.ReadFile(path); err == nil {
		t.Fatal("UTF-8 inválido deveria ser recusado")
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(raw) {
		t.Fatal("leitura recusada não pode alterar o arquivo")
	}
}

func TestWritePreservesCRLFAndBOM(t *testing.T) {
	root := t.TempDir()
	svc := NewFileService(root)
	if err := svc.CreateFile("crlf.md", root); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(root, "crlf.md")
	content := "\uFEFF# Título\r\n\r\nCorpo\r\n"
	if err := svc.WriteFile(path, content); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != content {
		t.Fatalf("bytes mudaram: %q", string(got))
	}
	read, err := svc.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if read != content {
		t.Fatalf("leitura mudou o conteúdo: %q", read)
	}
}

func TestObsidianVaultIsReadOnly(t *testing.T) {
	root := t.TempDir()
	files := map[string]string{
		".obsidian/app.json": `{"legacyEditor":false}`,
		".trash/antiga.md":   "# antiga\n",
		"Nota.md": strings.Join([]string{
			"---",
			"title: Nota",
			"aliases: [Apelido]",
			"---",
			"# Nota",
			"",
			"Veja [[Outra]] e ![[img.png]]",
			"",
		}, "\r\n"),
		"Outra.md": "# Outra\n\n[[Nota]]\n",
		"img.png":  "\x89PNG\r\n\x1a\n",
	}
	for name, content := range files {
		path := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(content), 0644); err != nil {
			t.Fatal(err)
		}
	}

	fileSvc := NewFileService(root)
	tree, err := fileSvc.GetFileTree()
	if err != nil {
		t.Fatal(err)
	}
	if treeHasPath(tree, ".obsidian") || treeHasPath(tree, ".trash") {
		t.Fatal("pastas internas não podem aparecer na árvore")
	}

	graphSvc := NewGraphService(fileSvc)
	if _, err := graphSvc.GetGraphData(); err != nil {
		t.Fatal(err)
	}
	if _, err := fileSvc.ReadFile(filepath.Join(root, "Nota.md")); err != nil {
		t.Fatal(err)
	}

	for name, want := range files {
		path := filepath.Join(root, filepath.FromSlash(name))
		got, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if string(got) != want {
			t.Fatalf("%s foi reescrito", name)
		}
	}
}

func TestWriteFileIfUnchanged(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(path, []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}
	svc := NewFileService(root)

	result, err := svc.WriteFileIfUnchanged(path, "novo", "original")
	if err != nil || !result.Written {
		t.Fatalf("escrita esperada: %+v %v", result, err)
	}
	if got, _ := os.ReadFile(path); string(got) != "novo" {
		t.Fatalf("conteúdo: %q", string(got))
	}

	result, err = svc.WriteFileIfUnchanged(path, "outro", "original")
	if err != nil || result.Written || result.Deleted || result.Disk != "novo" {
		t.Fatalf("conflito esperado: %+v %v", result, err)
	}
	if got, _ := os.ReadFile(path); string(got) != "novo" {
		t.Fatal("conflito não pode gravar")
	}

	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	result, err = svc.WriteFileIfUnchanged(path, "recriado", "novo")
	if err != nil || !result.Deleted {
		t.Fatalf("deleted esperado: %+v %v", result, err)
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("arquivo não pode ser recriado no conflito")
	}

	result, err = svc.WriteFileIfUnchanged(path, "novo arquivo", "")
	if err != nil || !result.Written {
		t.Fatalf("criação esperada: %+v %v", result, err)
	}

	invalid := filepath.Join(root, "invalido.md")
	if err := os.WriteFile(invalid, []byte{0xff, 0xfe}, 0644); err != nil {
		t.Fatal(err)
	}
	result, err = svc.WriteFileIfUnchanged(invalid, "texto", "x")
	if err != nil || result.Written || !result.Unreadable {
		t.Fatalf("unreadable esperado: %+v %v", result, err)
	}
	if got, _ := os.ReadFile(invalid); string(got) != string([]byte{0xff, 0xfe}) {
		t.Fatal("unreadable não pode gravar")
	}
}

func TestFileExistsStaysInsideVault(t *testing.T) {
	root := t.TempDir()
	outside := filepath.Join(filepath.Dir(root), "fora.md")
	if err := os.WriteFile(outside, []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Remove(outside) })

	svc := NewFileService(root)
	if svc.FileExists(filepath.Join(root, "..", "fora.md")) {
		t.Fatal("FileExists não pode aceitar caminho fora do cofre")
	}
}

func treeHasPath(nodes []FileNode, name string) bool {
	for _, node := range nodes {
		if node.Name == name || treeHasPath(node.Children, name) {
			return true
		}
	}
	return false
}
