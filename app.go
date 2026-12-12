package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"carmem/services"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	mu          sync.RWMutex
	ctx         context.Context
	configSvc   *services.ConfigService
	fileSvc     *services.FileService
	updateSvc   *services.UpdateService
	linkSvc     *services.LinkService
	graphSvc    *services.GraphService
	logger      *services.Logger
	watcher     *services.Watcher
	readyToQuit atomic.Bool
}

// RenameResult separa o rename do arquivo da atualização das referências.
// O arquivo pode ter sido renomeado mesmo quando uma referência falha.
type RenameResult struct {
	ReferencesUpdated bool   `json:"referencesUpdated"`
	Warning           string `json:"warning,omitempty"`
}

// WriteResult separa a escrita aceita do conflito de conteúdo.
type WriteResult struct {
	Written    bool   `json:"written"`
	Conflict   bool   `json:"conflict"`
	Deleted    bool   `json:"deleted"`
	Unreadable bool   `json:"unreadable"`
	Disk       string `json:"disk"`
}

// Injetados nos testes para observar o handshake sem Wails.
var emitEvent = runtime.EventsEmit
var quitApp = runtime.Quit

func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.ctx = ctx

	logPath, logErr := services.DefaultLogPath()
	if logErr != nil {
		println("Error resolving log path:", logErr.Error())
	} else if logger, err := services.NewLogger(logPath); err != nil {
		println("Error creating logger:", err.Error())
	} else {
		a.logger = logger
	}

	a.configSvc = services.NewConfigService()
	if err := a.configSvc.Load(); err != nil {
		if a.logger != nil {
			_ = a.logger.Log("ERROR", "startup", err.Error())
		}
		println("Error loading config:", err.Error())
	}

	a.fileSvc = services.NewFileService(a.configSvc.GetDocumentsPath())
	a.updateSvc = services.NewUpdateService(version)
	a.linkSvc = services.NewLinkService(a.configSvc.GetDocumentsPath(), a.fileSvc)
	a.graphSvc = services.NewGraphService(a.fileSvc)
	a.startWatcher(a.configSvc.GetDocumentsPath())
}

func (a *App) startWatcher(root string) {
	if a.watcher != nil {
		a.watcher.Stop()
		a.watcher = nil
	}
	if root == "" || a.ctx == nil {
		return
	}
	ctx := a.ctx
	graphSvc := a.graphSvc
	watcher := services.NewWatcher(root, 1500*time.Millisecond, func(changes []services.VaultChange) {
		graphSvc.Invalidate()
		for _, change := range changes {
			emitEvent(ctx, "file-changed", change.Path)
		}
	})
	if err := watcher.Start(); err != nil {
		if a.logger != nil {
			_ = a.logger.Log("ERROR", "watcher", err.Error())
		}
		return
	}
	a.watcher = watcher
}

func (a *App) beginWatcherMutation() func() {
	if a.watcher == nil {
		return func() {}
	}
	a.watcher.Pause()
	return func() {
		if a.watcher != nil {
			a.watcher.Resync()
			a.watcher.Resume()
		}
	}
}

func (a *App) stopWatcher() {
	if a.watcher != nil {
		a.watcher.Stop()
		a.watcher = nil
	}
}

func (a *App) GetConfig() map[string]string {
	a.mu.RLock()
	configSvc := a.configSvc
	a.mu.RUnlock()
	return map[string]string{
		"theme":     configSvc.GetTheme(),
		"documents": filepath.ToSlash(configSvc.GetDocumentsPath()),
	}
}

func (a *App) SetTheme(theme string) error {
	a.mu.RLock()
	configSvc := a.configSvc
	a.mu.RUnlock()
	return configSvc.SetTheme(theme)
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
	a.mu.RLock()
	ctx := a.ctx
	configSvc := a.configSvc
	a.mu.RUnlock()
	if ctx == nil || configSvc == nil {
		return "", errors.New("app não iniciado")
	}
	defaultDir := configSvc.GetDocumentsPath()
	if _, err := os.Stat(defaultDir); err != nil {
		defaultDir = ""
	}
	return runtime.OpenDirectoryDialog(ctx, runtime.OpenDialogOptions{
		Title:                "Escolher cofre",
		DefaultDirectory:     defaultDir,
		CanCreateDirectories: true,
	})
}

// SetDocumentsFolder troca o cofre ativo e recria os serviços que dependem da
// raiz. A chamada só deve acontecer depois de saveNow no frontend.
func (a *App) SetDocumentsFolder(path string) error {
	abs, err := validateDocumentsPath(path)
	if err != nil {
		return err
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	if a.configSvc == nil || a.fileSvc == nil {
		return errors.New("app não iniciado")
	}
	if err := a.configSvc.SetDocumentsPath(abs); err != nil {
		return err
	}
	a.stopWatcher()
	fileSvc := services.NewFileService(abs)
	a.fileSvc = fileSvc
	a.linkSvc = services.NewLinkService(abs, fileSvc)
	a.graphSvc = services.NewGraphService(fileSvc)
	a.startWatcher(abs)
	return nil
}

func (a *App) GetFileTree() ([]services.FileNode, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.fileSvc.GetFileTree()
}

func (a *App) CreateFile(name, parentPath string) error {
	a.mu.RLock()
	defer a.mu.RUnlock()
	a.graphSvc.Invalidate()
	finish := a.beginWatcherMutation()
	defer finish()
	return a.fileSvc.CreateFile(name, parentPath)
}

func (a *App) CreateFolder(name, parentPath string) error {
	a.mu.RLock()
	defer a.mu.RUnlock()
	finish := a.beginWatcherMutation()
	defer finish()
	return a.fileSvc.CreateFolder(name, parentPath)
}

func (a *App) ReadFile(path string) (string, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.fileSvc.ReadFile(path)
}

func (a *App) WriteFile(path, content string) error {
	a.mu.RLock()
	defer a.mu.RUnlock()
	watcher := a.watcher
	if watcher != nil {
		watcher.ExpectWrite(path, content)
	}
	if err := a.fileSvc.WriteFile(path, content); err != nil {
		if watcher != nil {
			watcher.CancelWrite(path)
		}
		return err
	}
	if watcher != nil {
		watcher.MarkWritten(path, content)
	}
	// O índice acompanha o save sem varrer o cofre de novo. Se a atualização
	// falhar, a próxima consulta reconstrói.
	if err := a.graphSvc.UpdateFile(path); err != nil {
		a.graphSvc.Invalidate()
	}
	return nil
}

// WriteFileIfUnchanged só grava se o disco ainda for o conteúdo esperado.
func (a *App) WriteFileIfUnchanged(path, content, expected string) (WriteResult, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	watcher := a.watcher
	if watcher != nil {
		watcher.ExpectWrite(path, content)
	}
	guarded, err := a.fileSvc.WriteFileIfUnchanged(path, content, expected)
	if err != nil {
		if watcher != nil {
			watcher.CancelWrite(path)
		}
		return WriteResult{}, err
	}
	if !guarded.Written {
		if watcher != nil {
			watcher.CancelWrite(path)
		}
		return WriteResult{
			Conflict:   !guarded.Deleted,
			Deleted:    guarded.Deleted,
			Unreadable: guarded.Unreadable,
			Disk:       guarded.Disk,
		}, nil
	}
	if watcher != nil {
		watcher.MarkWritten(path, content)
	}
	if err := a.graphSvc.UpdateFile(path); err != nil {
		a.graphSvc.Invalidate()
	}
	return WriteResult{Written: true}, nil
}

func (a *App) Delete(path string) error {
	a.mu.RLock()
	defer a.mu.RUnlock()
	a.graphSvc.Invalidate()
	finish := a.beginWatcherMutation()
	defer finish()
	return a.fileSvc.Delete(path)
}

func (a *App) Rename(oldPath, newName string) (RenameResult, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	a.graphSvc.Invalidate()
	finish := a.beginWatcherMutation()
	defer finish()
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
	a.mu.RLock()
	defer a.mu.RUnlock()
	a.graphSvc.Invalidate()
	finish := a.beginWatcherMutation()
	defer finish()
	return a.fileSvc.MoveFile(oldPath, newParentPath)
}

func (a *App) FileExists(path string) bool {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.fileSvc.FileExists(path)
}

// beforeClose segura o fechamento para o frontend salvar o que estiver
// pendente. Cada clique reemite o evento: se o primeiro chegou antes do
// listener existir, o usuário consegue tentar de novo. Só ConfirmClose libera.
func (a *App) beforeClose(ctx context.Context) bool {
	if a.readyToQuit.Load() {
		a.readyToQuit.Store(false)
		return false
	}
	emitEvent(ctx, "before-close")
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
	a.readyToQuit.Store(false)
}

func (a *App) LogError(source, message string) error {
	a.mu.RLock()
	logger := a.logger
	a.mu.RUnlock()
	if logger == nil {
		return errors.New("log local não iniciado")
	}
	return logger.Log("ERROR", source, message)
}

func (a *App) CheckUpdate() services.UpdateInfo {
	a.mu.RLock()
	updateSvc := a.updateSvc
	a.mu.RUnlock()
	return updateSvc.Check()
}

func (a *App) ResolveLink(linkName, currentPath string) string {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.linkSvc.ResolveLink(linkName, currentPath)
}

func (a *App) GetGraphData() (services.GraphData, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.graphSvc.GetGraphData()
}

func (a *App) GetGraphStats() (services.IndexStats, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.graphSvc.Stats()
}

func (a *App) GetNoteConnections(path string) (services.NoteConnections, error) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.graphSvc.Connections(path)
}
