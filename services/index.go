package services

import (
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

var wikiLinkRe = regexp.MustCompile(`\[\[([^\]]+)\]\]`)

type Heading struct {
	Level int    `json:"level"`
	Text  string `json:"text"`
	Line  int    `json:"line"`
}

type LinkRef struct {
	Target   string `json:"target"`
	Alias    string `json:"alias,omitempty"`
	Anchor   string `json:"anchor,omitempty"`
	Line     int    `json:"line"`
	Column   int    `json:"column"`
	Resolved string `json:"resolved,omitempty"`
	Fuzzy    bool   `json:"fuzzy,omitempty"`
}

type IndexedNote struct {
	Path      string    `json:"path"`
	Name      string    `json:"name"`
	Headings  []Heading `json:"headings"`
	Links     []LinkRef `json:"links"`
	Words     int       `json:"words"`
	Inbound   int       `json:"inbound"`
	Outbound  int       `json:"outbound"`
	LinkCount int       `json:"linkCount"`
}

type IndexStats struct {
	Notes      int `json:"notes"`
	Edges      int `json:"edges"`
	Unresolved int `json:"unresolved"`
}

type NoteConnections struct {
	Backlinks []GraphNode `json:"backlinks"`
	Outbound  []GraphNode `json:"outbound"`
	Inbound   int         `json:"inbound"`
	OutboundN int         `json:"outboundCount"`
}

type edgePair struct {
	source string
	target string
}

type VaultIndex struct {
	mu         sync.RWMutex
	fileSvc    *FileService
	root       string
	notes      map[string]*IndexedNote
	byBase     map[string][]string
	edges      map[edgePair]int
	unresolved int
	built      bool
	dirty      bool
	version    uint64
}

func NewVaultIndex(fileSvc *FileService) *VaultIndex {
	return &VaultIndex{
		fileSvc: fileSvc,
		root:    filepath.ToSlash(fileSvc.rootPath),
		notes:   map[string]*IndexedNote{},
		byBase:  map[string][]string{},
		edges:   map[edgePair]int{},
		dirty:   true,
	}
}

func (idx *VaultIndex) EnsureBuilt() error {
	idx.mu.RLock()
	ready := idx.built && !idx.dirty
	idx.mu.RUnlock()
	if ready {
		return nil
	}
	return idx.Rebuild()
}

func (idx *VaultIndex) Rebuild() error {
	idx.mu.RLock()
	startVersion := idx.version
	idx.mu.RUnlock()

	tree, err := idx.fileSvc.GetFileTree()
	if err != nil {
		return err
	}
	paths := collectNotePaths(tree, idx.root)
	sort.Strings(paths)

	notes := make(map[string]*IndexedNote, len(paths))
	for _, p := range paths {
		content, err := idx.fileSvc.ReadFile(p)
		if err != nil {
			continue
		}
		notes[p] = parseNote(p, content)
	}

	idx.mu.Lock()
	idx.notes = notes
	idx.recomputeLocked()
	idx.built = true
	// Se algo invalidou durante a varredura, o resultado é publicado mas fica
	// sujo: a próxima consulta reconstrói com o estado mais novo.
	idx.dirty = idx.version != startVersion
	idx.version++
	idx.mu.Unlock()
	return nil
}

// UpdateFile evita reler o cofre inteiro depois de um save.
func (idx *VaultIndex) UpdateFile(p string) error {
	idx.mu.RLock()
	ready := idx.built && !idx.dirty
	idx.mu.RUnlock()
	if !ready {
		idx.mu.Lock()
		idx.dirty = true
		idx.mu.Unlock()
		return nil
	}
	if !strings.HasSuffix(strings.ToLower(p), ".md") || isIgnoredPath(p, idx.root) {
		return nil
	}

	content, err := idx.fileSvc.ReadFile(p)
	if err != nil {
		return err
	}
	note := parseNote(p, content)

	idx.mu.Lock()
	idx.notes[p] = note
	idx.recomputeLocked()
	idx.version++
	idx.mu.Unlock()
	return nil
}

func (idx *VaultIndex) Invalidate() {
	idx.mu.Lock()
	idx.dirty = true
	idx.version++
	idx.mu.Unlock()
}

func (idx *VaultIndex) Version() uint64 {
	idx.mu.RLock()
	defer idx.mu.RUnlock()
	return idx.version
}

func (idx *VaultIndex) Stats() IndexStats {
	if err := idx.EnsureBuilt(); err != nil {
		return IndexStats{}
	}
	idx.mu.RLock()
	defer idx.mu.RUnlock()
	return IndexStats{
		Notes:      len(idx.notes),
		Edges:      len(idx.edges),
		Unresolved: idx.unresolved,
	}
}

func (idx *VaultIndex) GraphData() GraphData {
	if err := idx.EnsureBuilt(); err != nil {
		return GraphData{Nodes: []GraphNode{}, Edges: []GraphEdge{}}
	}
	idx.mu.RLock()
	defer idx.mu.RUnlock()

	totalNodes := len(idx.notes)
	totalEdges := len(idx.edges)
	nodeCap := totalNodes
	if nodeCap > maxGraphNodes {
		nodeCap = maxGraphNodes
	}
	edgeCap := totalEdges
	if edgeCap > maxGraphEdges {
		edgeCap = maxGraphEdges
	}

	nodes := make([]GraphNode, 0, nodeCap)
	for _, n := range idx.notes {
		if len(nodes) >= nodeCap {
			break
		}
		nodes = append(nodes, GraphNode{
			ID:        n.Path,
			Name:      n.Name,
			Path:      n.Path,
			LinkCount: n.LinkCount,
			Inbound:   n.Inbound,
			Outbound:  n.Outbound,
		})
	}
	sort.Slice(nodes, func(i, j int) bool { return nodes[i].Path < nodes[j].Path })

	edges := make([]GraphEdge, 0, edgeCap)
	for pair, count := range idx.edges {
		if len(edges) >= edgeCap {
			break
		}
		edges = append(edges, GraphEdge{
			Source: pair.source,
			Target: pair.target,
			Count:  count,
		})
	}
	sort.Slice(edges, func(i, j int) bool {
		if edges[i].Source != edges[j].Source {
			return edges[i].Source < edges[j].Source
		}
		return edges[i].Target < edges[j].Target
	})

	return GraphData{
		Nodes:      nodes,
		Edges:      edges,
		TotalNodes: totalNodes,
		TotalEdges: totalEdges,
		Truncated:  len(nodes) < totalNodes || len(edges) < totalEdges,
	}
}

func (idx *VaultIndex) Connections(p string) NoteConnections {
	if err := idx.EnsureBuilt(); err != nil {
		return NoteConnections{Backlinks: []GraphNode{}, Outbound: []GraphNode{}}
	}
	idx.mu.RLock()
	defer idx.mu.RUnlock()

	backlinks := []GraphNode{}
	outbound := []GraphNode{}
	for pair := range idx.edges {
		if pair.target == p {
			if n := idx.notes[pair.source]; n != nil {
				backlinks = append(backlinks, graphNodeOf(n))
			}
		}
		if pair.source == p {
			if n := idx.notes[pair.target]; n != nil {
				outbound = append(outbound, graphNodeOf(n))
			}
		}
	}
	sortNodes(backlinks)
	sortNodes(outbound)
	return NoteConnections{
		Backlinks: backlinks,
		Outbound:  outbound,
		Inbound:   len(backlinks),
		OutboundN: len(outbound),
	}
}

func graphNodeOf(n *IndexedNote) GraphNode {
	return GraphNode{
		ID:        n.Path,
		Name:      n.Name,
		Path:      n.Path,
		LinkCount: n.LinkCount,
		Inbound:   n.Inbound,
		Outbound:  n.Outbound,
	}
}

func sortNodes(nodes []GraphNode) {
	sort.Slice(nodes, func(i, j int) bool {
		if nodes[i].Name != nodes[j].Name {
			return nodes[i].Name < nodes[j].Name
		}
		return nodes[i].Path < nodes[j].Path
	})
}

func (idx *VaultIndex) recomputeLocked() {
	idx.byBase = make(map[string][]string, len(idx.notes))
	for p, n := range idx.notes {
		if isIgnoredPath(p, idx.root) {
			continue
		}
		idx.byBase[strings.ToLower(n.Name)] = append(idx.byBase[strings.ToLower(n.Name)], p)
	}

	idx.edges = make(map[edgePair]int)
	idx.unresolved = 0
	in := map[string]map[string]bool{}
	out := map[string]map[string]bool{}

	for p, n := range idx.notes {
		n.Inbound, n.Outbound, n.LinkCount = 0, 0, 0
		for i := range n.Links {
			target, fuzzy := idx.resolveLocked(p, n.Links[i].Target)
			n.Links[i].Resolved = target
			n.Links[i].Fuzzy = fuzzy
			if target == "" {
				idx.unresolved++
				continue
			}
			if target == p {
				continue
			}
			idx.edges[edgePair{source: p, target: target}]++
			if in[target] == nil {
				in[target] = map[string]bool{}
			}
			in[target][p] = true
			if out[p] == nil {
				out[p] = map[string]bool{}
			}
			out[p][target] = true
		}
	}

	for p, n := range idx.notes {
		n.Inbound = len(in[p])
		n.Outbound = len(out[p])
		n.LinkCount = n.Inbound + n.Outbound
	}
}

func (idx *VaultIndex) resolveLocked(sourcePath, target string) (string, bool) {
	target = strings.TrimSuffix(target, ".md")
	target = strings.TrimSpace(target)
	if target == "" {
		return "", false
	}

	// Caminho explícito: relativo à nota e depois à raiz.
	if strings.Contains(target, "/") {
		for _, candidate := range []string{
			path.Join(path.Dir(sourcePath), target+".md"),
			path.Join(idx.root, target+".md"),
		} {
			if _, ok := idx.notes[candidate]; ok {
				return candidate, false
			}
		}
	}

	candidates := idx.byBase[strings.ToLower(path.Base(target))]
	if len(candidates) > 0 {
		return chooseNearest(sourcePath, candidates), false
	}

	// Fallback fuzzy: mantém a compatibilidade com o editor antigo, mas
	// escolhe de forma determinística.
	lower := strings.ToLower(target)
	var fuzzy []string
	for base, paths := range idx.byBase {
		if strings.Contains(base, lower) {
			fuzzy = append(fuzzy, paths...)
		}
	}
	if len(fuzzy) > 0 {
		return chooseNearest(sourcePath, fuzzy), true
	}
	return "", false
}

func chooseNearest(sourcePath string, candidates []string) string {
	sourceDir := path.Dir(sourcePath)
	best := candidates[0]
	bestScore := candidateScore(sourceDir, best)
	for _, candidate := range candidates[1:] {
		score := candidateScore(sourceDir, candidate)
		if score > bestScore || (score == bestScore && candidate < best) {
			best = candidate
			bestScore = score
		}
	}
	return best
}

// Quanto mais segmentos de diretório em comum, mais perto.
func candidateScore(sourceDir, candidate string) int {
	candidateDir := path.Dir(candidate)
	a := strings.Split(sourceDir, "/")
	b := strings.Split(candidateDir, "/")
	n := 0
	for n < len(a) && n < len(b) && a[n] == b[n] {
		n++
	}
	return n
}

func collectNotePaths(nodes []FileNode, root string) []string {
	var out []string
	for _, n := range nodes {
		if n.IsDir {
			out = append(out, collectNotePaths(n.Children, root)...)
			continue
		}
		if strings.HasSuffix(strings.ToLower(n.Name), ".md") && !isIgnoredPath(n.Path, root) {
			out = append(out, n.Path)
		}
	}
	return out
}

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
	return rel == ".git" || strings.HasPrefix(rel, ".git/") ||
		rel == "node_modules" || strings.HasPrefix(rel, "node_modules/") ||
		rel == ".carmem" || strings.HasPrefix(rel, ".carmem/")
}

func parseNote(p, content string) *IndexedNote {
	name := path.Base(p)
	name = strings.TrimSuffix(name, path.Ext(name))
	note := &IndexedNote{
		Path:     p,
		Name:     name,
		Headings: []Heading{},
		Links:    []LinkRef{},
		Words:    len(strings.Fields(content)),
	}

	lines := strings.Split(content, "\n")
	inFence := false
	inFrontmatter := false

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
		if m := headingRe.FindStringSubmatch(line); m != nil {
			note.Headings = append(note.Headings, Heading{
				Level: len(m[1]),
				Text:  strings.TrimSpace(m[2]),
				Line:  i,
			})
		}
		for _, m := range wikiLinkRe.FindAllStringSubmatchIndex(line, -1) {
			if insideInlineCode(line, m[0]) {
				continue
			}
			raw := line[m[2]:m[3]]
			alias := ""
			if idx := strings.Index(raw, "|"); idx >= 0 {
				alias = strings.TrimSpace(raw[idx+1:])
				raw = raw[:idx]
			}
			anchor := ""
			if idx := strings.Index(raw, "#"); idx >= 0 {
				anchor = strings.TrimSpace(raw[idx+1:])
				raw = raw[:idx]
			}
			target := strings.TrimSpace(raw)
			if target == "" {
				continue
			}
			note.Links = append(note.Links, LinkRef{
				Target: target,
				Alias:  alias,
				Anchor: anchor,
				Line:   i,
				Column: m[0],
			})
		}
	}

	return note
}

var headingRe = regexp.MustCompile(`^(#{1,6})\s+(.+?)\s*#*\s*$`)

func insideInlineCode(line string, pos int) bool {
	backticks := 0
	for i := 0; i < pos && i < len(line); i++ {
		if line[i] == '`' {
			backticks++
		}
	}
	return backticks%2 == 1
}
