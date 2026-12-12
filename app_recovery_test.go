package main

import (
	"os"
	"path/filepath"
	"testing"

	"carmem/services"
)

func newRecoveryTestApp(t *testing.T) (*App, string) {
	t.Helper()
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	root := t.TempDir()
	fileSvc := services.NewFileService(root)
	app := &App{
		fileSvc:  fileSvc,
		linkSvc:  services.NewLinkService(root, fileSvc),
		graphSvc: services.NewGraphService(fileSvc),
	}
	app.startRecoveryServices()
	return app, root
}

func TestDeleteMovesToTrashAndRestoreReturnsContent(t *testing.T) {
	app, root := newRecoveryTestApp(t)
	note := filepath.Join(root, "Nota.md")
	if err := app.WriteFile(note, "conteúdo"); err != nil {
		t.Fatal(err)
	}

	if err := app.Delete(note); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(note); !os.IsNotExist(err) {
		t.Fatal("delete deveria mover para a lixeira, não deixar o arquivo")
	}
	items, err := app.GetTrash()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 {
		t.Fatalf("lixeira: %+v", items)
	}

	result, err := app.RestoreFromTrash(items[0].ID, "")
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
	if string(data) != "conteúdo" {
		t.Fatalf("conteúdo restaurado: %q", data)
	}
}

func TestHistorySnapshotsOnlyConfirmedWrites(t *testing.T) {
	app, root := newRecoveryTestApp(t)
	note := filepath.Join(root, "Nota.md")

	if err := app.WriteFile(note, "v1"); err != nil {
		t.Fatal(err)
	}
	versions, err := app.GetHistory(note)
	if err != nil {
		t.Fatal(err)
	}
	if len(versions) != 1 {
		t.Fatalf("histórico após write: %+v", versions)
	}

	result, err := app.WriteFileIfUnchanged(note, "v2", "v1")
	if err != nil || !result.Written {
		t.Fatalf("write guarded: %+v %v", result, err)
	}
	versions, _ = app.GetHistory(note)
	if len(versions) != 2 {
		t.Fatalf("histórico após save confirmado: %+v", versions)
	}

	result, err = app.WriteFileIfUnchanged(note, "v3", "conteúdo errado")
	if err != nil {
		t.Fatal(err)
	}
	if !result.Conflict || result.Written {
		t.Fatalf("esperava conflito: %+v", result)
	}
	versions, _ = app.GetHistory(note)
	if len(versions) != 2 {
		t.Fatalf("conflito não pode criar snapshot: %+v", versions)
	}
}
