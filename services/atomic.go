package services

import (
	"bytes"
	"os"
	"path/filepath"
)

// Só os testes trocam isto para simular falha no rename.
var renameFile = os.Rename

func writeTemp(path string, data []byte) (string, error) {
	perm := os.FileMode(0644)
	if info, err := os.Stat(path); err == nil {
		perm = info.Mode().Perm()
	}

	tmp, err := os.CreateTemp(filepath.Dir(path), ".carmem-tmp-*")
	if err != nil {
		return "", err
	}
	tmpName := tmp.Name()
	discard := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}

	if _, err := tmp.Write(data); err != nil {
		discard()
		return "", err
	}
	if err := tmp.Chmod(perm); err != nil {
		discard()
		return "", err
	}
	if err := tmp.Sync(); err != nil {
		discard()
		return "", err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return "", err
	}
	return tmpName, nil
}

func syncDir(dir string) {
	// Durabilidade do diretório é best-effort: alguns SOs recusam.
	if d, err := os.Open(dir); err == nil {
		_ = d.Sync()
		_ = d.Close()
	}
}

// writeFileAtomic grava num temporário no mesmo diretório e troca por rename.
// Se qualquer passo falhar, o arquivo original permanece intacto.
func writeFileAtomic(path string, data []byte) error {
	tmpName, err := writeTemp(path, data)
	if err != nil {
		return err
	}
	if err := renameFile(tmpName, path); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	syncDir(filepath.Dir(path))
	return nil
}

// writeFileAtomicIfUnchanged cria o temporário e só troca se o conteúdo atual
// ainda for o esperado. A checagem fica o mais perto possível do rename.
func writeFileAtomicIfUnchanged(path string, data, expected []byte) (bool, error) {
	tmpName, err := writeTemp(path, data)
	if err != nil {
		return false, err
	}
	discard := func() { _ = os.Remove(tmpName) }

	current, readErr := os.ReadFile(path)
	if readErr != nil && !os.IsNotExist(readErr) {
		discard()
		return false, readErr
	}
	if readErr == nil {
		if !bytes.Equal(current, expected) {
			discard()
			return false, nil
		}
	} else if len(expected) != 0 {
		discard()
		return false, nil
	}

	if err := renameFile(tmpName, path); err != nil {
		discard()
		return false, err
	}
	syncDir(filepath.Dir(path))
	return true, nil
}
