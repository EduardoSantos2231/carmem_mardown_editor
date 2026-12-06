package main

import (
	"context"
	"path/filepath"
	"sync/atomic"

	"carmem/services"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	ctx         context.Context
	configSvc   *services.ConfigService
	fileSvc     *services.FileService
	updateSvc   *services.UpdateService
	linkSvc     *services.LinkService
	graphSvc    *services.GraphService
	closing     atomic.Bool
	readyToQuit atomic.Bool
}

// Injetados nos testes para observar o handshake sem Wails.
var emitEvent = runtime.EventsEmit
var quitApp = runtime.Quit

func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	a.configSvc = services.NewConfigService()
	if err := a.configSvc.Load(); err != nil {
		println("Error loading config:", err.Error())
	}

	a.fileSvc = services.NewFileService(a.configSvc.GetDocumentsPath())
	a.updateSvc = services.NewUpdateService(version)
	a.linkSvc = services.NewLinkService(a.configSvc.GetDocumentsPath(), a.fileSvc)
	a.graphSvc = services.NewGraphService(a.fileSvc)
}

func (a *App) GetConfig() map[string]string {
	return map[string]string{
		"theme":     a.configSvc.GetTheme(),
		"documents": filepath.ToSlash(a.configSvc.GetDocumentsPath()),
	}
}

func (a *App) SetTheme(theme string) error {
	return a.configSvc.SetTheme(theme)
}

func (a *App) GetFileTree() ([]services.FileNode, error) {
	return a.fileSvc.GetFileTree()
}

func (a *App) CreateFile(name, parentPath string) error {
	a.graphSvc.Invalidate()
	return a.fileSvc.CreateFile(name, parentPath)
}

func (a *App) CreateFolder(name, parentPath string) error {
	return a.fileSvc.CreateFolder(name, parentPath)
}

func (a *App) ReadFile(path string) (string, error) {
	return a.fileSvc.ReadFile(path)
}

func (a *App) WriteFile(path, content string) error {
	if err := a.fileSvc.WriteFile(path, content); err != nil {
		return err
	}
	// O índice acompanha o save sem varrer o cofre de novo. Se a atualização
	// falhar, a próxima consulta reconstrói.
	if err := a.graphSvc.UpdateFile(path); err != nil {
		a.graphSvc.Invalidate()
	}
	return nil
}

func (a *App) Delete(path string) error {
	a.graphSvc.Invalidate()
	return a.fileSvc.Delete(path)
}

func (a *App) Rename(oldPath, newName string) error {
	a.graphSvc.Invalidate()
	err := a.fileSvc.Rename(oldPath, newName)
	if err != nil {
		return err
	}
	oldName := filepath.Base(oldPath)
	a.linkSvc.UpdateReferences(oldName, newName)
	return nil
}

func (a *App) MoveFile(oldPath, newParentPath string) error {
	a.graphSvc.Invalidate()
	return a.fileSvc.MoveFile(oldPath, newParentPath)
}

func (a *App) FileExists(path string) bool {
	return a.fileSvc.FileExists(path)
}

// beforeClose segura o fechamento para o frontend salvar o que estiver
// pendente. Um segundo clique do usuário continua cancelando; só ConfirmClose
// (chamado pelo frontend depois do save OK) libera a saída. Sem timeout.
func (a *App) beforeClose(ctx context.Context) bool {
	if a.readyToQuit.Load() {
		a.readyToQuit.Store(false)
		a.closing.Store(false)
		return false
	}
	if a.closing.CompareAndSwap(false, true) {
		emitEvent(ctx, "before-close")
	}
	return true
}

// ConfirmClose é chamado pelo frontend somente depois de gravar tudo.
func (a *App) ConfirmClose() {
	a.readyToQuit.Store(true)
	quitApp(a.ctx)
}

// AbortClose libera o handshake para o usuário tentar fechar de novo depois
// de um save que falhou.
func (a *App) AbortClose() {
	a.closing.Store(false)
	a.readyToQuit.Store(false)
}

func (a *App) CheckUpdate() services.UpdateInfo {
	return a.updateSvc.Check()
}

func (a *App) ResolveLink(linkName, currentPath string) string {
	return a.linkSvc.ResolveLink(linkName, currentPath)
}

func (a *App) GetGraphData() services.GraphData {
	return a.graphSvc.GetGraphData()
}

func (a *App) GetGraphStats() services.IndexStats {
	return a.graphSvc.Stats()
}

func (a *App) GetNoteConnections(path string) services.NoteConnections {
	return a.graphSvc.Connections(path)
}
