package services

import (
	"path/filepath"
	"strings"
)

// Pastas de ferramentas que nunca são conteúdo do cofre.
var ignoredVaultNames = map[string]struct{}{
	".git":         {},
	".carmem":      {},
	".obsidian":    {},
	".trash":       {},
	"node_modules": {},
}

func isIgnoredName(name string) bool {
	_, ignored := ignoredVaultNames[name]
	return ignored
}

// isIgnoredPath reports whether a vault path is inside an ignored directory.
func isIgnoredPath(p, root string) bool {
	rel := strings.TrimPrefix(
		filepath.ToSlash(p),
		strings.TrimSuffix(filepath.ToSlash(root), "/")+"/",
	)
	// Fora da raiz não é problema do índice; não ignorar por causa de um
	// ancestral chamado .carmem/.git.
	if rel == filepath.ToSlash(p) {
		return false
	}
	for _, part := range strings.Split(rel, "/") {
		if isIgnoredName(part) {
			return true
		}
	}
	return false
}
