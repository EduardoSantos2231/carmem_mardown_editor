package services

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	defaultLogMaxBytes = 1 << 20
	maxLogFieldRunes   = 4 << 10
)

type Logger struct {
	mu       sync.Mutex
	path     string
	maxBytes int64
	now      func() time.Time
}

func DefaultLogPath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		return "", errors.New("home do usuário não encontrada")
	}
	return filepath.Join(home, ".carmem", "carmem.log"), nil
}

func NewLogger(path string) (*Logger, error) {
	if strings.TrimSpace(path) == "" {
		return nil, errors.New("caminho de log vazio")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		return nil, err
	}
	return &Logger{
		path:     path,
		maxBytes: defaultLogMaxBytes,
		now:      time.Now,
	}, nil
}

func (l *Logger) Log(level, source, message string) error {
	if l == nil {
		return errors.New("logger não iniciado")
	}
	line := l.formatLine(level, source, message)

	l.mu.Lock()
	defer l.mu.Unlock()

	if info, err := os.Stat(l.path); err == nil && info.Size()+int64(len(line)) > l.maxBytes {
		backup := l.path + ".1"
		_ = os.Remove(backup)
		if err := os.Rename(l.path, backup); err != nil && !os.IsNotExist(err) {
			return err
		}
	}

	file, err := os.OpenFile(l.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	if err := file.Chmod(0600); err != nil {
		_ = file.Close()
		return err
	}
	if _, err := file.WriteString(line); err != nil {
		_ = file.Close()
		return err
	}
	return file.Close()
}

func (l *Logger) formatLine(level, source, message string) string {
	level = cleanLogField(level, 16)
	if level == "" {
		level = "ERROR"
	}
	source = cleanLogField(source, 128)
	if source == "" {
		source = "app"
	}
	message = cleanLogField(message, maxLogFieldRunes)
	if message == "" {
		message = "(sem mensagem)"
	}
	return fmt.Sprintf("%s %s %s %s\n", l.now().Format(time.RFC3339), level, source, message)
}

func cleanLogField(value string, limit int) string {
	value = strings.TrimSpace(value)
	value = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return ' '
		}
		return r
	}, value)
	runes := []rune(value)
	if len(runes) > limit {
		value = string(runes[:limit]) + "…"
	}
	return value
}
