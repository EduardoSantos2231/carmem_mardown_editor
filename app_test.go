package main

import (
	"context"
	"testing"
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

func TestUserCloseCancelsAndDispatchesOnlyOnce(t *testing.T) {
	emits, quits := withCloseFakes(t)
	app := NewApp()

	if !app.beforeClose(context.Background()) {
		t.Fatal("primeiro close deveria cancelar para o frontend salvar")
	}
	if !app.beforeClose(context.Background()) {
		t.Fatal("segundo clique do usuário também deveria cancelar")
	}

	if *emits != 1 {
		t.Fatalf("evento emitido %d vezes, esperava 1", *emits)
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
