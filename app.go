package main

import (
	"context"
	"path/filepath"
	"sync/atomic"
	"time"

	"carmem/services"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	ctx       context.Context
	configSvc *services.ConfigService
	fileSvc   *services.FileService
	updateSvc *services.UpdateService
	linkSvc   *services.LinkService
	graphSvc  *services.GraphService
	closing   atomic.Bool
}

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
	a.graphSvc = services.NewGraphService(a.fileSvc, a.linkSvc)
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
	a.graphSvc.Invalidate()
	return a.fileSvc.WriteFile(path, content)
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
// pendente. A segunda chamada (Quit) precisa liberar, senão o app nunca fecha.
func (a *App) beforeClose(ctx context.Context) bool {
	if a.closing.Load() {
		return false
	}
	a.closing.Store(true)
	runtime.EventsEmit(a.ctx, "before-close")
	go func() {
		time.Sleep(2 * time.Second)
		runtime.Quit(a.ctx)
	}()
	// se o fechamento não aconteceu (frontend travado), permite tentar de novo
	go func() {
		time.Sleep(5 * time.Second)
		a.closing.Store(false)
	}()
	return true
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
