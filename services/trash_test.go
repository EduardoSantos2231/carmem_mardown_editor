package services

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func newTestTrash(t *testing.T) (*TrashService, *FileService, string) {
	t.Helper()
	root := t.TempDir()
	files := NewFileService(root)
	trashDir := filepath.Join(t.TempDir(), "trash")
	return newTrashService(files, trashDir), files, root
}

func writeTestFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}

func TestTrashMoveAndRestoreNote(t *testing.T) {
	svc, files, root := newTestTrash(t)
	note := filepath.Join(root, "Nota.md")
	writeTestFile(t, note, "conteúdo original")

	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(note); !os.IsNotExist(err) {
		t.Fatalf("nota ainda existe após mover para a lixeira: %v", err)
	}
	tree, err := files.GetFileTree()
	if err != nil {
		t.Fatal(err)
	}
	if len(tree) != 0 {
		t.Fatalf("lixeira não pode aparecer na árvore: %+v", tree)
	}

	items, err := svc.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 {
		t.Fatalf("itens: %d, esperava 1", len(items))
	}
	if items[0].Name != "Nota.md" || items[0].Path != "Nota.md" || items[0].IsDir {
		t.Fatalf("item inesperado: %+v", items[0])
	}
	if items[0].DeletedAt.IsZero() {
		t.Fatal("data da exclusão não preenchida")
	}
	if runtime.GOOS != "windows" {
		itemDir := filepath.Join(svc.trashDir, items[0].ID)
		if info, err := os.Stat(itemDir); err != nil || info.Mode().Perm() != 0700 {
			t.Fatalf("item da lixeira deveria ser 0700: %v %v", info, err)
		}
		if info, err := os.Stat(filepath.Join(itemDir, "meta.json")); err != nil || info.Mode().Perm() != 0600 {
			t.Fatalf("metadata deveria ser 0600: %v %v", info, err)
		}
	}

	result, err := svc.Restore(items[0].ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Restored || result.Conflict {
		t.Fatalf("restore: %+v", result)
	}
	data, err := os.ReadFile(note)
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != "conteúdo original" {
		t.Fatalf("conteúdo restaurado: %q", data)
	}
	items, _ = svc.List()
	if len(items) != 0 {
		t.Fatalf("lixeira deveria ficar vazia: %+v", items)
	}
}

func TestTrashRestoreConflictDoesNotOverwrite(t *testing.T) {
	svc, _, root := newTestTrash(t)
	note := filepath.Join(root, "Nota.md")
	writeTestFile(t, note, "antigo")
	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}
	writeTestFile(t, note, "novo")

	items, _ := svc.List()
	result, err := svc.Restore(items[0].ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Conflict || result.Restored {
		t.Fatalf("esperava conflito: %+v", result)
	}
	data, _ := os.ReadFile(note)
	if string(data) != "novo" {
		t.Fatalf("arquivo existente foi sobrescrito: %q", data)
	}

	result, err = svc.Restore(items[0].ID, "Nota (restaurado).md")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Restored {
		t.Fatalf("restore com novo nome: %+v", result)
	}
	restored := filepath.Join(root, "Nota (restaurado).md")
	data, err = os.ReadFile(restored)
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != "antigo" {
		t.Fatalf("conteúdo da versão restaurada: %q", data)
	}
}

func TestTrashFolderRoundTrip(t *testing.T) {
	svc, _, root := newTestTrash(t)
	folder := filepath.Join(root, "Pasta")
	writeTestFile(t, filepath.Join(folder, "A.md"), "A")
	writeTestFile(t, filepath.Join(folder, "Sub", "B.md"), "B")

	if err := svc.Move(folder); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(folder); !os.IsNotExist(err) {
		t.Fatal("pasta ainda existe")
	}
	items, _ := svc.List()
	if len(items) != 1 || !items[0].IsDir || items[0].Name != "Pasta" {
		t.Fatalf("item de pasta: %+v", items)
	}
	result, err := svc.Restore(items[0].ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Restored {
		t.Fatalf("restore: %+v", result)
	}
	for path, want := range map[string]string{
		filepath.Join(folder, "A.md"):        "A",
		filepath.Join(folder, "Sub", "B.md"): "B",
	} {
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("%s: %v", path, err)
		}
		if string(data) != want {
			t.Fatalf("%s: %q", path, data)
		}
	}
}

func TestTrashRestoreRecreatesMissingParent(t *testing.T) {
	svc, _, root := newTestTrash(t)
	note := filepath.Join(root, "Sub", "Nota.md")
	writeTestFile(t, note, "texto")
	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}
	if err := os.RemoveAll(filepath.Join(root, "Sub")); err != nil {
		t.Fatal(err)
	}

	items, _ := svc.List()
	result, err := svc.Restore(items[0].ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Restored {
		t.Fatalf("restore: %+v", result)
	}
	data, err := os.ReadFile(note)
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != "texto" {
		t.Fatalf("conteúdo: %q", data)
	}
}

func TestTrashRejectsRootAndEscape(t *testing.T) {
	svc, _, root := newTestTrash(t)
	if err := svc.Move(root); err == nil {
		t.Fatal("não pode excluir a raiz do cofre")
	}
	outside := filepath.Join(t.TempDir(), "fora.md")
	writeTestFile(t, outside, "x")
	if err := svc.Move(outside); err == nil {
		t.Fatal("não pode excluir fora do cofre")
	}
	if _, err := svc.Restore("../../fora", ""); err == nil {
		t.Fatal("id com traversal deveria falhar")
	}
}

func TestTrashRefusesToMoveItself(t *testing.T) {
	root := t.TempDir()
	files := NewFileService(root)
	trashDir := filepath.Join(root, "trash")
	svc := newTrashService(files, trashDir)
	keep := filepath.Join(trashDir, "manual.md")
	writeTestFile(t, keep, "x")

	if err := svc.Move(trashDir); err == nil {
		t.Fatal("não pode mover a própria lixeira")
	}
	if _, err := os.Stat(keep); err != nil {
		t.Fatalf("conteúdo da lixeira não pode ser perdido: %v", err)
	}
}

func TestTrashListSkipsCorruptItems(t *testing.T) {
	svc, _, root := newTestTrash(t)
	note := filepath.Join(root, "Nota.md")
	writeTestFile(t, note, "x")
	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}

	corrupt := filepath.Join(svc.trashDir, "1234567890123456789-abcdef12")
	if err := os.MkdirAll(corrupt, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(corrupt, "meta.json"), []byte("{"), 0600); err != nil {
		t.Fatal(err)
	}
	missingData := filepath.Join(svc.trashDir, "2234567890123456789-deadbeef")
	if err := os.MkdirAll(missingData, 0700); err != nil {
		t.Fatal(err)
	}
	meta := trashMeta{
		ID:        "2234567890123456789-deadbeef",
		Name:      "Sumida.md",
		RelPath:   "Sumida.md",
		VaultRoot: svc.vaultRoot(),
		DeletedAt: time.Now(),
	}
	data, _ := json.Marshal(meta)
	if err := os.WriteFile(filepath.Join(missingData, "meta.json"), data, 0600); err != nil {
		t.Fatal(err)
	}

	items, err := svc.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].Name != "Nota.md" {
		t.Fatalf("itens corrompidos apareceram: %+v", items)
	}
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(missingData); !os.IsNotExist(err) {
		t.Fatal("item sem conteúdo deveria ser removido pela limpeza")
	}
}

func TestTrashCleanupByAgeAndSize(t *testing.T) {
	svc, _, root := newTestTrash(t)
	base := time.Now().Add(-24 * time.Hour)
	now := base
	svc.now = func() time.Time { return now }
	svc.maxAge = 1000 * time.Hour

	for _, name := range []string{"A.md", "B.md", "C.md"} {
		now = now.Add(30 * time.Minute)
		writeTestFile(t, filepath.Join(root, name), strings.Repeat(name, 5))
		if err := svc.Move(filepath.Join(root, name)); err != nil {
			t.Fatal(err)
		}
	}

	// idade: A e B antigos, C recente
	now = base.Add(2 * time.Hour)
	svc.maxAge = 45 * time.Minute
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	items, _ := svc.List()
	if len(items) != 1 || items[0].Name != "C.md" {
		t.Fatalf("limpeza por idade: %+v", items)
	}

	// tamanho: teto suave, o item mais novo nunca sai só por tamanho
	svc.maxAge = 1000 * time.Hour
	svc.maxBytes = 1
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	items, _ = svc.List()
	if len(items) != 1 || items[0].Name != "C.md" {
		t.Fatalf("item mais novo não pode sair só por tamanho: %+v", items)
	}
}

func TestTrashOversizedItemStaysAfterMove(t *testing.T) {
	svc, _, root := newTestTrash(t)
	svc.maxBytes = 1
	note := filepath.Join(root, "Grande.md")
	writeTestFile(t, note, strings.Repeat("x", 256))

	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}
	items, err := svc.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].Name != "Grande.md" {
		t.Fatalf("exclusão não pode apagar definitivamente o item recém-movido: %+v", items)
	}
}

func TestTrashCleanupBySizeKeepsNewestUnderCap(t *testing.T) {
	svc, _, root := newTestTrash(t)
	base := time.Now().Add(-time.Hour)
	now := base
	svc.now = func() time.Time { return now }
	svc.maxAge = 1000 * time.Hour

	for _, name := range []string{"A.md", "B.md", "C.md"} {
		now = now.Add(time.Minute)
		writeTestFile(t, filepath.Join(root, name), strings.Repeat("x", 10))
		if err := svc.Move(filepath.Join(root, name)); err != nil {
			t.Fatal(err)
		}
	}
	svc.maxBytes = 25
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	items, _ := svc.List()
	if len(items) != 2 || items[0].Name != "C.md" || items[1].Name != "B.md" {
		t.Fatalf("esperava manter B e C: %+v", items)
	}
}

func TestTrashCrossDeviceFallback(t *testing.T) {
	svc, _, root := newTestTrash(t)
	note := filepath.Join(root, "Nota.md")
	writeTestFile(t, note, "conteúdo")
	calls := 0
	svc.rename = func(src, dst string) error {
		calls++
		if calls == 1 {
			return errors.New("cross-device")
		}
		return os.Rename(src, dst)
	}

	if err := svc.Move(note); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(note); !os.IsNotExist(err) {
		t.Fatal("origem deveria ter sido removida após a cópia")
	}
	items, _ := svc.List()
	result, err := svc.Restore(items[0].ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Restored {
		t.Fatalf("restore: %+v", result)
	}
	data, _ := os.ReadFile(note)
	if string(data) != "conteúdo" {
		t.Fatalf("conteúdo: %q", data)
	}
}

func TestTrashDoesNotListOtherVaults(t *testing.T) {
	rootA := t.TempDir()
	rootB := t.TempDir()
	trashDir := filepath.Join(t.TempDir(), "trash")
	filesA := NewFileService(rootA)
	filesB := NewFileService(rootB)
	trashA := newTrashService(filesA, trashDir)
	trashB := newTrashService(filesB, trashDir)

	noteB := filepath.Join(rootB, "B.md")
	writeTestFile(t, noteB, "B")
	if err := trashB.Move(noteB); err != nil {
		t.Fatal(err)
	}
	itemsA, err := trashA.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(itemsA) != 0 {
		t.Fatalf("cofre A viu itens do cofre B: %+v", itemsA)
	}
	itemsB, _ := trashB.List()
	if len(itemsB) != 1 {
		t.Fatalf("cofre B: %+v", itemsB)
	}
	if _, err := trashA.Restore(itemsB[0].ID, ""); err == nil {
		t.Fatal("restaurar item de outro cofre deveria falhar")
	}
}
