package services

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
)

func TestLoggerWritesSanitizedLine(t *testing.T) {
	path := filepath.Join(t.TempDir(), "carmem.log")
	logger, err := NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}

	if err := logger.Log("ERROR", "save", "disco cheio\nna nota"); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	line := string(data)
	if strings.Count(line, "\n") != 1 {
		t.Fatalf("log deveria ter uma linha: %q", line)
	}
	if !strings.Contains(line, "ERROR save disco cheio na nota") {
		t.Fatalf("conteúdo inesperado: %q", line)
	}
}

func TestLoggerKeepsUTF8AndStripsControlChars(t *testing.T) {
	path := filepath.Join(t.TempDir(), "carmem.log")
	logger, err := NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := logger.Log("ERROR", "ui", "ação\x01 falhou"); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), "ação") || strings.ContainsRune(string(data), '\x01') {
		t.Fatalf("UTF-8/controle inesperado: %q", data)
	}
}

func TestLoggerRotatesAtLimit(t *testing.T) {
	path := filepath.Join(t.TempDir(), "carmem.log")
	logger, err := NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}
	logger.maxBytes = 1

	if err := logger.Log("ERROR", "first", "primeiro"); err != nil {
		t.Fatal(err)
	}
	if err := logger.Log("ERROR", "second", "segundo"); err != nil {
		t.Fatal(err)
	}

	backup, err := os.ReadFile(path + ".1")
	if err != nil {
		t.Fatalf("backup de rotação ausente: %v", err)
	}
	if !strings.Contains(string(backup), "first primeiro") {
		t.Fatalf("backup não tem a linha antiga: %q", backup)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), "second segundo") {
		t.Fatalf("log atual não tem a última linha: %q", data)
	}
}

func TestLoggerFileUsesOwnerOnlyPermissions(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("permissões POSIX não se aplicam")
	}
	path := filepath.Join(t.TempDir(), "carmem.log")
	if err := os.WriteFile(path, []byte("antigo\n"), 0644); err != nil {
		t.Fatal(err)
	}
	logger, err := NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := logger.Log("ERROR", "ui", "falha"); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := info.Mode().Perm(); got != 0600 {
		t.Fatalf("permissão do log: %o", got)
	}
}

func TestLoggerConcurrentWrites(t *testing.T) {
	path := filepath.Join(t.TempDir(), "carmem.log")
	logger, err := NewLogger(path)
	if err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if err := logger.Log("ERROR", "concurrent", "falha"); err != nil {
				t.Errorf("Log: %v", err)
			}
		}()
	}
	wg.Wait()

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Count(string(data), "\n"); got != 20 {
		t.Fatalf("linhas no log: %d", got)
	}
}

func TestLoggerRejectsEmptyPath(t *testing.T) {
	if _, err := NewLogger("  "); err == nil {
		t.Fatal("esperava erro para caminho vazio")
	}
}
