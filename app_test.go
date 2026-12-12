package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"carmem/services"
)

func withCloseFakes(t *testing.T) (*int, *int) {
	t.Helper()
	emits := 0
	quits := 0
	originalEmit := emitEvent
	originalQuit := quitApp
	emitEvent = func(context.Context, string, ...interface{}) { emits++ }
	quitApp = func(context.Context) { quits++ }
	t.Cleanup(func() {
		emitEvent = originalEmit
		quitApp = originalQuit
	})
	return &emits, &quits
}

func TestUserCloseRetriesHandshake(t *testing.T) {
	emits, quits := withCloseFakes(t)
	app := NewApp()

	if !app.beforeClose(context.Background()) {
		t.Fatal("primeiro close deveria cancelar para o frontend salvar")
	}
	if !app.beforeClose(context.Background()) {
		t.Fatal("segundo clique do usuário também deveria cancelar")
	}

	if *emits != 2 {
		t.Fatalf("evento emitido %d vezes, esperava 2", *emits)
	}
	if *quits != 0 {
		t.Fatal("usuário não pode matar a janela durante o save")
	}
}

func TestConfirmCloseAllowsQuitOnlyAfterReady(t *testing.T) {
	_, quits := withCloseFakes(t)
	app := NewApp()
	app.ctx = context.Background()
	app.beforeClose(context.Background())

	app.ConfirmClose()
	if *quits != 1 {
		t.Fatalf("ConfirmClose chamou Quit %d vezes", *quits)
	}
	if app.beforeClose(context.Background()) {
		t.Fatal("depois de ConfirmClose o close deve ser liberado")
	}
}

func TestAbortCloseAllowsRetry(t *testing.T) {
	emits, _ := withCloseFakes(t)
	app := NewApp()

	app.beforeClose(context.Background())
	app.AbortClose()

	if !app.beforeClose(context.Background()) {
		t.Fatal("depois de AbortClose o handshake deve recomeçar")
	}
	if *emits != 2 {
		t.Fatalf("evento emitido %d vezes, esperava 2", *emits)
	}
}

func TestWriteResultIncludesEmptyDisk(t *testing.T) {
	data, err := json.Marshal(WriteResult{Conflict: true})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), `"disk":""`) {
		t.Fatalf("disk vazio sumiu do JSON: %s", data)
	}
}

func TestValidateDocumentsPath(t *testing.T) {
	dir := t.TempDir()
	got, err := validateDocumentsPath(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got != dir {
		t.Fatalf("path: %q", got)
	}

	file := filepath.Join(dir, "nota.md")
	if err := os.WriteFile(file, []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}
	if _, err := validateDocumentsPath(file); err == nil {
		t.Fatal("arquivo não pode ser cofre")
	}
	if _, err := validateDocumentsPath(filepath.Join(dir, "nao-existe")); err == nil {
		t.Fatal("pasta inexistente não pode ser cofre")
	}
}

func TestRenameUpdatesReferencesAndReturnsResult(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "A.md"), []byte("[[Nota]]"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "Nota.md"), []byte("# Nota"), 0644); err != nil {
		t.Fatal(err)
	}

	fileSvc := services.NewFileService(root)
	app := &App{
		fileSvc:  fileSvc,
		linkSvc:  services.NewLinkService(root, fileSvc),
		graphSvc: services.NewGraphService(fileSvc),
	}
	result, err := app.Rename(filepath.Join(root, "Nota.md"), "Nova.md")
	if err != nil {
		t.Fatal(err)
	}
	if !result.ReferencesUpdated {
		t.Fatalf("referencesUpdated: %+v", result)
	}

	got, err := os.ReadFile(filepath.Join(root, "A.md"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "[[Nova]]" {
		t.Fatalf("link não atualizado: %q", string(got))
	}
}

func TestConcurrentVaultSwitchAndRead(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	app := NewApp()
	app.startup(context.Background())
	newRoot := t.TempDir()

	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		for i := 0; i < 10; i++ {
			_, _ = app.GetFileTree()
		}
	}()
	go func() {
		defer wg.Done()
		_ = app.SetDocumentsFolder(newRoot)
	}()
	wg.Wait()
}

func TestLogErrorWritesLocalFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "carmem.log")
	logger, err := services.NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}
	app := &App{logger: logger}
	if err := app.LogError("ui", "algo falhou"); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), "ERROR ui algo falhou") {
		t.Fatalf("log inesperado: %q", data)
	}
}
