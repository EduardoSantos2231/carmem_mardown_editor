package services

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

type LinkService struct {
	rootPath string
	fileSvc  *FileService
}

func NewLinkService(rootPath string, fileSvc *FileService) *LinkService {
	return &LinkService{rootPath: rootPath, fileSvc: fileSvc}
}

func (s *LinkService) ResolveLink(linkName, currentPath string) string {
	name := strings.TrimSpace(linkName)
	if name == "" {
		return ""
	}

	// [[Nota|apelido]] e [[Nota#Seção]] apontam para Nota: o alias/âncora é
	// apresentação, não destino. Mesma regra do editor (cm-wikilinks).
	name = strings.TrimSpace(strings.SplitN(name, "|", 2)[0])
	name = strings.TrimSpace(strings.SplitN(name, "#", 2)[0])
	if name == "" {
		return ""
	}

	if !strings.HasSuffix(name, ".md") {
		name += ".md"
	}

	if found := s.search(name, currentPath); found != "" {
		return found
	}

	if found := s.searchTreeFuzzy(name); found != "" {
		return found
	}
	return ""
}

// ponytail: busca em cascata — diretório atual, pais, árvore inteira
func (s *LinkService) search(target, currentPath string) string {
	if found := s.tryDir(target, filepath.Dir(currentPath)); found != "" {
		return found
	}

	dir := filepath.Dir(currentPath)
	for dir != s.rootPath && dir != "/" && dir != "." {
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
		if found := s.tryDir(target, dir); found != "" {
			return found
		}
	}

	return s.searchTree(target)
}

func (s *LinkService) tryDir(target, dir string) string {
	candidate := filepath.Join(dir, target)
	if _, err := os.Stat(candidate); err == nil {
		return filepath.ToSlash(candidate)
	}
	return ""
}

func (s *LinkService) searchTree(target string) string {
	tree, err := s.fileSvc.GetFileTree()
	if err != nil {
		return ""
	}
	return s.findInTree(tree, target)
}

func (s *LinkService) findInTree(nodes []FileNode, target string) string {
	for _, n := range nodes {
		if !n.IsDir && strings.EqualFold(n.Name, target) {
			return filepath.ToSlash(n.Path)
		}
		if n.IsDir && n.Children != nil {
			if found := s.findInTree(n.Children, target); found != "" {
				return found
			}
		}
	}
	return ""
}

// ponytail: fuzzy fallback — busca por substring no nome base (ex: "nota" casa com "nota-antiga.md")
func (s *LinkService) searchTreeFuzzy(target string) string {
	base := strings.TrimSuffix(target, ".md")
	tree, err := s.fileSvc.GetFileTree()
	if err != nil {
		return ""
	}
	return s.findInTreeFuzzy(tree, base)
}

func (s *LinkService) findInTreeFuzzy(nodes []FileNode, base string) string {
	for _, n := range nodes {
		if !n.IsDir && strings.HasSuffix(n.Name, ".md") {
			nb := strings.TrimSuffix(n.Name, ".md")
			if strings.Contains(strings.ToLower(nb), strings.ToLower(base)) {
				return filepath.ToSlash(n.Path)
			}
		}
		if n.IsDir && n.Children != nil {
			if found := s.findInTreeFuzzy(n.Children, base); found != "" {
				return found
			}
		}
	}
	return ""
}

// UpdateReferences reescreve só o alvo dos wikilinks. Alias, âncora, extensão
// e prefixo de pasta são preservados; código e frontmatter não são tocados.
// Retorna false quando alguma escrita falha, mesmo que outras tenham passado.
func (s *LinkService) UpdateReferences(oldName, newName string) (bool, error) {
	oldBase := noteBase(oldName)
	newBase := noteBase(newName)
	if oldBase == "" || oldBase == newBase {
		return true, nil
	}

	tree, err := s.fileSvc.GetFileTree()
	if err != nil {
		return false, err
	}

	var errs []error
	walkForReferences(tree, func(node FileNode) {
		if !strings.HasSuffix(strings.ToLower(node.Name), ".md") {
			return
		}
		data, err := s.fileSvc.ReadFile(node.Path)
		if err != nil {
			errs = append(errs, fmt.Errorf("ler %s: %w", node.Path, err))
			return
		}
		updated, changed := rewriteNoteLinks(data, oldBase, newBase)
		if !changed {
			return
		}
		if err := s.fileSvc.WriteFile(node.Path, updated); err != nil {
			errs = append(errs, fmt.Errorf("gravar %s: %w", node.Path, err))
		}
	})

	return len(errs) == 0, errors.Join(errs...)
}

func walkForReferences(nodes []FileNode, visit func(FileNode)) {
	for _, n := range nodes {
		if n.IsDir {
			walkForReferences(n.Children, visit)
			continue
		}
		visit(n)
	}
}

func noteBase(name string) string {
	name = strings.TrimSpace(name)
	if strings.HasSuffix(strings.ToLower(name), ".md") {
		return name[:len(name)-3]
	}
	return name
}

func rewriteNoteLinks(content, oldBase, newBase string) (string, bool) {
	lines := strings.Split(content, "\n")
	inFence := false
	inFrontmatter := false
	changed := false

	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if i == 0 && trimmed == "---" {
			inFrontmatter = true
			continue
		}
		if inFrontmatter {
			if trimmed == "---" {
				inFrontmatter = false
			}
			continue
		}
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			inFence = !inFence
			continue
		}
		if inFence {
			continue
		}

		updated, lineChanged := rewriteLineLinks(line, oldBase, newBase)
		if lineChanged {
			lines[i] = updated
			changed = true
		}
	}

	return strings.Join(lines, "\n"), changed
}

func rewriteLineLinks(line, oldBase, newBase string) (string, bool) {
	matches := wikiLinkRe.FindAllStringSubmatchIndex(line, -1)
	if len(matches) == 0 {
		return line, false
	}

	var b strings.Builder
	last := 0
	changed := false
	for _, m := range matches {
		if insideInlineCode(line, m[0]) {
			continue
		}
		inner := line[m[2]:m[3]]
		newInner, ok := rewriteLinkInner(inner, oldBase, newBase)
		if !ok {
			continue
		}
		b.WriteString(line[last:m[0]])
		b.WriteString("[[")
		b.WriteString(newInner)
		b.WriteString("]]")
		last = m[1]
		changed = true
	}
	if !changed {
		return line, false
	}
	b.WriteString(line[last:])
	return b.String(), true
}

func rewriteLinkInner(inner, oldBase, newBase string) (string, bool) {
	alias := ""
	if i := strings.Index(inner, "|"); i >= 0 {
		alias = inner[i:]
		inner = inner[:i]
	}
	anchor := ""
	if i := strings.Index(inner, "#"); i >= 0 {
		anchor = inner[i:]
		inner = inner[:i]
	}

	leading := inner[:len(inner)-len(strings.TrimLeft(inner, " \t"))]
	trailing := inner[len(strings.TrimRight(inner, " \t")):]
	target := strings.TrimSpace(inner)
	if target == "" {
		return inner, false
	}

	slash := strings.LastIndex(target, "/")
	prefix := target[:slash+1]
	base := target[slash+1:]
	ext := ""
	if strings.HasSuffix(strings.ToLower(base), ".md") {
		ext = base[len(base)-3:]
		base = base[:len(base)-3]
	}
	if !strings.EqualFold(base, oldBase) {
		return inner, false
	}

	return leading + prefix + newBase + ext + trailing + anchor + alias, true
}
