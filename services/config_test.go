package services

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestSetDocumentsPathPersists(t *testing.T) {
	dir := t.TempDir()
	configPath := filepath.Join(dir, "config.json")
	svc := &ConfigService{
		configPath: configPath,
		config:     Config{Theme: "dark", Documents: filepath.Join(dir, "old")},
	}
	target := filepath.Join(dir, "vault")
	if err := os.MkdirAll(target, 0755); err != nil {
		t.Fatal(err)
	}

	if err := svc.SetDocumentsPath(target); err != nil {
		t.Fatal(err)
	}

	data, err := os.ReadFile(configPath)
	if err != nil {
		t.Fatal(err)
	}
	var saved Config
	if err := json.Unmarshal(data, &saved); err != nil {
		t.Fatal(err)
	}
	if saved.Documents != target {
		t.Fatalf("documents salvo: %q", saved.Documents)
	}
	if svc.GetDocumentsPath() != target {
		t.Fatalf("memória: %q", svc.GetDocumentsPath())
	}
}

func TestConfigConcurrentAccess(t *testing.T) {
	dir := t.TempDir()
	svc := &ConfigService{
		configPath: filepath.Join(dir, "config.json"),
		config:     Config{Theme: "dark", Documents: filepath.Join(dir, "vault")},
	}

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(2)
		go func(i int) {
			defer wg.Done()
			theme := "dark"
			if i%2 == 0 {
				theme = "light"
			}
			_ = svc.SetTheme(theme)
		}(i)
		go func() {
			defer wg.Done()
			_ = svc.GetTheme()
			_ = svc.GetDocumentsPath()
		}()
	}
	wg.Wait()
}
