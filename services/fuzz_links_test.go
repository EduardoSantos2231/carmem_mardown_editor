package services

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// FuzzResolveLink cobre parsing e busca de wikilinks com entradas hostis:
// alias, âncora, extensão, traversal, absoluto, vazio e unicode.
func FuzzResolveLink(f *testing.F) {
	root := f.TempDir()
	for _, rel := range []string{"Nota.md", "sub/Outra.md", "日本語.md"} {
		full := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0755); err != nil {
			f.Fatal(err)
		}
		if err := os.WriteFile(full, []byte("# nota\n"), 0644); err != nil {
			f.Fatal(err)
		}
	}
	svc := NewLinkService(root, NewFileService(root))
	current := filepath.Join(root, "Atual.md")

	f.Add("Nota", current)
	f.Add("Nota|apelido", current)
	f.Add("Nota#Seção", current)
	f.Add("Nota.md#Seção|apelido", current)
	f.Add("sub/Outra", current)
	f.Add("../../fora", current)
	f.Add("/etc/passwd", current)
	f.Add("", current)
	f.Add("日本語", current)
	f.Add("Nota", "")
	f.Add("Nota", "/etc/passwd")
	f.Add("a\x00b", current)

	f.Fuzz(func(t *testing.T, linkName, currentPath string) {
		got := svc.ResolveLink(linkName, currentPath)
		if got == "" {
			return
		}
		info, err := os.Stat(filepath.FromSlash(got))
		if err != nil {
			t.Fatalf("ResolveLink devolveu caminho inexistente: %q -> %q: %v", linkName, got, err)
		}
		if info.IsDir() {
			t.Fatalf("ResolveLink devolveu diretório: %q -> %q", linkName, got)
		}
		if !strings.HasSuffix(strings.ToLower(got), ".md") {
			t.Fatalf("ResolveLink devolveu alvo não-.md: %q -> %q", linkName, got)
		}
		if again := svc.ResolveLink(linkName, currentPath); again != got {
			t.Fatalf("ResolveLink não determinístico: %q -> %q / %q", linkName, got, again)
		}
	})
}
