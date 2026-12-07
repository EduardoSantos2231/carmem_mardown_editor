package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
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

// RenameResult separa o rename do arquivo da atualização das referências.
// O arquivo pode ter sido renomeado mesmo quando uma referência falha.
type RenameResult struct {
	ReferencesUpdated bool   `json:"referencesUpdated"`
	Warning           string `json:"warning,omitempty"`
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

func validateDocumentsPath(p string) (string, error) {
	p = strings.TrimSpace(p)
	if p == "" {
		return "", errors.New("pasta vazia")
	}
	abs, err := filepath.Abs(p)
	if err != nil {
		return "", errors.New("caminho inválido")
	}
	info, err := os.Stat(abs)
	if err != nil {
		return "", errors.New("pasta não encontrada")
	}
	if !info.IsDir() {
		return "", errors.New("o caminho não é uma pasta")
	}
	return abs, nil
}

// ChooseDocumentsFolder abre o seletor nativo. Não troca nada; quem decide é
// o frontend, depois de salvar a nota atual.
func (a *App) ChooseDocumentsFolder() (string, error) {
	if a.ctx == nil || a.configSvc == nil {
		return "", errors.New("app não iniciado")
	}
	defaultDir := a.configSvc.GetDocumentsPath()
	if _, err := os.Stat(defaultDir); err != nil {
		defaultDir = ""
	}
	return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title:                "Escolher cofre",
		DefaultDirectory:     defaultDir,
		CanCreateDirectories: true,
	})
}

// SetDocumentsFolder troca o cofre ativo e recria os serviços que dependem da
// raiz. A chamada só deve acontecer depois de saveNow no frontend.
func (a *App) SetDocumentsFolder(path string) error {
	if a.configSvc == nil || a.fileSvc == nil {
		return errors.New("app não iniciado")
	}
	abs, err := validateDocumentsPath(path)
	if err != nil {
		return err
	}
	if err := a.configSvc.SetDocumentsPath(abs); err != nil {
		return err
	}
	a.fileSvc = services.NewFileService(abs)
	a.linkSvc = services.NewLinkService(abs, a.fileSvc)
	a.graphSvc = services.NewGraphService(a.fileSvc)
	return nil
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

func (a *App) Rename(oldPath, newName string) (RenameResult, error) {
	a.graphSvc.Invalidate()
	if err := a.fileSvc.Rename(oldPath, newName); err != nil {
		return RenameResult{}, err
	}
	oldName := filepath.Base(oldPath)
	referencesUpdated, refsErr := a.linkSvc.UpdateReferences(oldName, newName)
	if refsErr != nil {
		return RenameResult{
			ReferencesUpdated: false,
			Warning:           refsErr.Error(),
		}, nil
	}
	return RenameResult{ReferencesUpdated: referencesUpdated}, nil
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
