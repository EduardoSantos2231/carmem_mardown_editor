package services

import (
	"path/filepath"
	"strings"
	"testing"
)

// FuzzSafePath garante que todo caminho aceito continua confinado na raiz do
// cofre, mesmo com traversal, caminho absoluto ou bytes inválidos.
func FuzzSafePath(f *testing.F) {
	root := f.TempDir()
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		f.Fatal(err)
	}
	f.Add("")
	f.Add("..")
	f.Add("../fora.md")
	f.Add("/etc/passwd")
	f.Add("sub/nota.md")
	f.Add(root + "/nota.md")
	f.Add(root + "/sub/../nota.md")
	f.Add(root + "/../fora.md")
	f.Add("a\x00b")

	svc := NewFileService(root)
	f.Fuzz(func(t *testing.T, p string) {
		got, err := svc.safePath(p)
		if err != nil {
			return
		}
		rel, err := filepath.Rel(realRoot, got)
		if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
			t.Fatalf("safePath aceitou caminho fora da raiz: %q -> %q", p, got)
		}
	})
}

// FuzzValidNotePath garante que nome aceito por CreateFile não escapa da raiz
// ao ser unido ao diretório pai (B03).
func FuzzValidNotePath(f *testing.F) {
	root := f.TempDir()
	f.Add("")
	f.Add(".")
	f.Add("..")
	f.Add("../fora.md")
	f.Add("sub/../fora.md")
	f.Add("/abs.md")
	f.Add("sub//nota.md")
	f.Add("sub/")
	f.Add("..\\fora.md")
	f.Add("C:\\x.md")
	f.Add("nota.md")
	f.Add("pasta/Nota")
	f.Add("日本語.md")

	f.Fuzz(func(t *testing.T, name string) {
		if validNotePath(name) != nil {
			return
		}
		joined := filepath.Join(root, name)
		rel, err := filepath.Rel(root, joined)
		if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
			t.Fatalf("validNotePath aceitou nome que escapa da raiz: %q -> %q", name, joined)
		}
	})
}
