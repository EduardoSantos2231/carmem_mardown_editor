package services

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type Config struct {
	Theme     string `json:"theme"`
	Documents string `json:"documents"`
}

type ConfigService struct {
	mu         sync.RWMutex
	configPath string
	config     Config
}

func NewConfigService() *ConfigService {
	homeDir, _ := os.UserHomeDir()
	appDir := filepath.Join(homeDir, ".carmem")

	return &ConfigService{
		configPath: filepath.Join(appDir, "config.json"),
		config: Config{
			Theme:     "dark",
			Documents: filepath.Join(appDir, "documents"),
		},
	}
}

func (s *ConfigService) Load() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	homeDir, _ := os.UserHomeDir()
	appDir := filepath.Join(homeDir, ".carmem")

	if err := os.MkdirAll(appDir, 0755); err != nil {
		return err
	}

	if err := os.MkdirAll(s.config.Documents, 0755); err != nil {
		return err
	}

	if _, err := os.Stat(s.configPath); os.IsNotExist(err) {
		return s.saveLocked()
	}

	data, err := os.ReadFile(s.configPath)
	if err != nil {
		return err
	}

	return json.Unmarshal(data, &s.config)
}

func (s *ConfigService) Save() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.saveLocked()
}

// saveLocked exige s.mu.
func (s *ConfigService) saveLocked() error {
	data, err := json.MarshalIndent(s.config, "", "  ")
	if err != nil {
		return err
	}

	return writeFileAtomic(s.configPath, data)
}

func (s *ConfigService) GetTheme() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.config.Theme
}

func (s *ConfigService) SetTheme(theme string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	old := s.config.Theme
	s.config.Theme = theme
	if err := s.saveLocked(); err != nil {
		s.config.Theme = old
		return err
	}
	return nil
}

func (s *ConfigService) GetDocumentsPath() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.config.Documents
}

// SetDocumentsPath troca o cofre ativo. Se a gravação falhar, o valor antigo
// volta para não deixar memória e disco divergentes.
func (s *ConfigService) SetDocumentsPath(path string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	old := s.config.Documents
	s.config.Documents = path
	if err := s.saveLocked(); err != nil {
		s.config.Documents = old
		return err
	}
	return nil
}
