package services

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func TestParseNoteHeadingsAliasAndAnchor(t *testing.T) {
	note := parseNote("/vault/Nota.md", "# Título\n\n## Seção\n\n[[Destino|apelido]] e [[Outra#Seção]]\n")

	if len(note.Headings) != 2 {
		t.Fatalf("headings: %+v", note.Headings)
	}
	if note.Headings[1].Text != "Seção" || note.Headings[1].Line != 2 {
		t.Fatalf("heading: %+v", note.Headings[1])
	}
	if len(note.Links) != 2 {
		t.Fatalf("links: %+v", note.Links)
	}
	if note.Links[0].Alias != "apelido" || note.Links[0].Target != "Destino" {
		t.Fatalf("alias: %+v", note.Links[0])
	}
	if note.Links[1].Anchor != "Seção" || note.Links[1].Target != "Outra" {
		t.Fatalf("anchor: %+v", note.Links[1])
	}
}

func BenchmarkVaultIndexBuild(b *testing.B) {
	root := b.TempDir()
	for i := 0; i < 200; i++ {
		content := fmt.Sprintf("# Nota %d\n\n[[Nota %d]]\n", i, (i+1)%200)
		p := filepath.Join(root, fmt.Sprintf("Nota %d.md", i))
		if err := os.WriteFile(p, []byte(content), 0644); err != nil {
			b.Fatal(err)
		}
	}
	svc := NewFileService(root)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		idx := NewVaultIndex(svc)
		if err := idx.Rebuild(); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkVaultIndexUpdateFile(b *testing.B) {
	root := b.TempDir()
	for i := 0; i < 200; i++ {
		content := fmt.Sprintf("# Nota %d\n\n[[Nota %d]]\n", i, (i+1)%200)
		p := filepath.Join(root, fmt.Sprintf("Nota %d.md", i))
		if err := os.WriteFile(p, []byte(content), 0644); err != nil {
			b.Fatal(err)
		}
	}
	svc := NewFileService(root)
	idx := NewVaultIndex(svc)
	if err := idx.Rebuild(); err != nil {
		b.Fatal(err)
	}
	target := filepath.Join(root, "Nota 0.md")
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		content := fmt.Sprintf("# Nota 0\n\n[[Nota %d]]\n", i%200)
		if err := os.WriteFile(target, []byte(content), 0644); err != nil {
			b.Fatal(err)
		}
		if err := idx.UpdateFile(filepath.ToSlash(target)); err != nil {
			b.Fatal(err)
		}
	}
}
