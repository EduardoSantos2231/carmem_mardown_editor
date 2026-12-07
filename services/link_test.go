package services

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestUpdateReferencesPreservesLinkSyntaxAndSkipsCode(t *testing.T) {
	root := t.TempDir()
	svc := NewFileService(root)
	content := strings.Join([]string{
		"---",
		"link: [[Nota]]",
		"---",
		"",
		"[[Nota]]",
		"[[Nota|apelido]]",
		"[[Nota#Seção]]",
		"[[Nota.md]]",
		"[[sub/Nota]]",
		"[[Nota.md#Seção|apelido]]",
		"",
		"`[[Nota]]`",
		"",
		"```md",
		"[[Nota]]",
		"```",
	}, "\n")
	writeVaultFile(t, root, "A.md", content)
	writeVaultFile(t, root, "Nota.md", "# Nota")
	writeVaultFile(t, root, "node_modules/pkg/README.md", "[[Nota]]")

	ok, err := NewLinkService(root, svc).UpdateReferences("Nota.md", "Nova.md")
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatal("referencesUpdated deveria ser true")
	}

	want := strings.Join([]string{
		"---",
		"link: [[Nota]]",
		"---",
		"",
		"[[Nova]]",
		"[[Nova|apelido]]",
		"[[Nova#Seção]]",
		"[[Nova.md]]",
		"[[sub/Nova]]",
		"[[Nova.md#Seção|apelido]]",
		"",
		"`[[Nota]]`",
		"",
		"```md",
		"[[Nota]]",
		"```",
	}, "\n")
	got, err := os.ReadFile(filepath.Join(root, "A.md"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Fatalf("links reescritos errado:\n got: %q\nwant: %q", string(got), want)
	}

	untouched, err := os.ReadFile(filepath.Join(root, "node_modules", "pkg", "README.md"))
	if err != nil {
		t.Fatal(err)
	}
	if string(untouched) != "[[Nota]]" {
		t.Fatalf("rename mexeu em diretório ignorado: %q", string(untouched))
	}
}

func TestUpdateReferencesKeepsDollarInNewName(t *testing.T) {
	root := t.TempDir()
	svc := NewFileService(root)
	writeVaultFile(t, root, "A.md", "[[Nota]]")
	writeVaultFile(t, root, "Nota.md", "# Nota")

	ok, err := NewLinkService(root, svc).UpdateReferences("Nota.md", "Custo$1.md")
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatal("referencesUpdated deveria ser true")
	}

	got, err := os.ReadFile(filepath.Join(root, "A.md"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "[[Custo$1]]" {
		t.Fatalf("$ virou grupo de replacement: %q", string(got))
	}
}

func TestUpdateReferencesReportsWriteFailure(t *testing.T) {
	root := t.TempDir()
	svc := NewFileService(root)
	writeVaultFile(t, root, "A.md", "[[Nota]]")
	writeVaultFile(t, root, "Nota.md", "# Nota")
	withRenameFailure(t, errors.New("disco cheio"))

	ok, err := NewLinkService(root, svc).UpdateReferences("Nota.md", "Nova.md")
	if err == nil {
		t.Fatal("esperava erro de escrita")
	}
	if ok {
		t.Fatal("referencesUpdated deveria ser false")
	}

	got, readErr := os.ReadFile(filepath.Join(root, "A.md"))
	if readErr != nil {
		t.Fatal(readErr)
	}
	if string(got) != "[[Nota]]" {
		t.Fatalf("arquivo deveria continuar intacto: %q", string(got))
	}
}
