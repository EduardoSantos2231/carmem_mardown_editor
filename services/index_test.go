package services

import (
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

func writeVaultFile(t *testing.T, root, rel, content string) string {
	t.Helper()
	full := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(full), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(full, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
	return filepath.ToSlash(full)
}

func newIndex(t *testing.T) (*VaultIndex, string) {
	t.Helper()
	root := t.TempDir()
	return NewVaultIndex(NewFileService(root)), root
}

func findEdge(edges []GraphEdge, source, target string) (GraphEdge, bool) {
	for _, edge := range edges {
		if edge.Source == source && edge.Target == target {
			return edge, true
		}
	}
	return GraphEdge{}, false
}

func TestIndexBuildsDirectedEdges(t *testing.T) {
	idx, root := newIndex(t)
	a := writeVaultFile(t, root, "A.md", "# A\n\n[[B]] e [[C|apelido]] e [[B#secao]]")
	b := writeVaultFile(t, root, "B.md", "# B\n\n[[C]]")
	c := writeVaultFile(t, root, "C.md", "# C\n\n[[A]]")

	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	graph := idx.GraphData()
	if len(graph.Nodes) != 3 {
		t.Fatalf("nós: %d", len(graph.Nodes))
	}

	if edge, ok := findEdge(graph.Edges, a, b); !ok || edge.Count != 2 {
		t.Fatalf("A->B esperado com 2 menções, veio %+v", edge)
	}
	if edge, ok := findEdge(graph.Edges, a, c); !ok || edge.Count != 1 {
		t.Fatalf("A->C ausente: %+v", edge)
	}
	if edge, ok := findEdge(graph.Edges, b, c); !ok || edge.Count != 1 {
		t.Fatalf("B->C ausente: %+v", edge)
	}
	if edge, ok := findEdge(graph.Edges, c, a); !ok || edge.Count != 1 {
		t.Fatalf("C->A ausente: %+v", edge)
	}
	if _, ok := findEdge(graph.Edges, b, a); ok {
		t.Fatal("B->A não existe")
	}

	byPath := map[string]GraphNode{}
	for _, node := range graph.Nodes {
		byPath[node.Path] = node
	}
	if got := byPath[a]; got.Outbound != 2 || got.Inbound != 1 || got.LinkCount != 3 {
		t.Fatalf("A conexões erradas: %+v", got)
	}
	if got := byPath[b]; got.Outbound != 1 || got.Inbound != 1 {
		t.Fatalf("B conexões erradas: %+v", got)
	}
	if got := byPath[c]; got.Outbound != 1 || got.Inbound != 2 {
		t.Fatalf("C conexões erradas: %+v", got)
	}
}

func TestIndexSkipsCodeFrontmatterAndIgnoredDirs(t *testing.T) {
	idx, root := newIndex(t)
	a := writeVaultFile(t, root, "A.md", "---\nlink: [[C]]\n---\n\n```md\n[[C]]\n```\n\n[[B]] e `[[C]]`")
	b := writeVaultFile(t, root, "B.md", "# B")
	writeVaultFile(t, root, ".git/hidden.md", "[[A]]")

	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	graph := idx.GraphData()
	if len(graph.Nodes) != 2 {
		t.Fatalf("nós: %d", len(graph.Nodes))
	}
	if edge, ok := findEdge(graph.Edges, a, b); !ok || edge.Count != 1 {
		t.Fatalf("A->B esperado: %+v", edge)
	}
	if len(graph.Edges) != 1 {
		t.Fatalf("arestas: %+v", graph.Edges)
	}
	if stats := idx.Stats(); stats.Unresolved != 0 {
		t.Fatalf("links dentro de código/frontmatter não podem contar: %+v", stats)
	}
}

func TestIndexChoosesNearestDuplicate(t *testing.T) {
	idx, root := newIndex(t)
	a := writeVaultFile(t, root, "sub/A.md", "[[B]]")
	near := writeVaultFile(t, root, "sub/B.md", "# B")
	far := writeVaultFile(t, root, "other/B.md", "# B other")

	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	graph := idx.GraphData()
	if edge, ok := findEdge(graph.Edges, a, near); !ok || edge.Target == far {
		t.Fatalf("deveria escolher o B da mesma pasta: %+v", graph.Edges)
	}
}

func TestIndexUpdateFileAndConnections(t *testing.T) {
	idx, root := newIndex(t)
	a := writeVaultFile(t, root, "A.md", "[[B]]")
	b := writeVaultFile(t, root, "B.md", "# B")
	c := writeVaultFile(t, root, "C.md", "# C")
	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}

	writeVaultFile(t, root, "A.md", "[[B]]\n\n[[C]]")
	if err := idx.UpdateFile(a); err != nil {
		t.Fatal(err)
	}
	graph := idx.GraphData()
	if _, ok := findEdge(graph.Edges, a, c); !ok {
		t.Fatalf("update não trouxe A->C: %+v", graph.Edges)
	}

	conn := idx.Connections(b)
	if conn.Inbound != 1 || len(conn.Backlinks) != 1 || conn.Backlinks[0].Path != a {
		t.Fatalf("backlinks de B: %+v", conn)
	}
	conn = idx.Connections(a)
	if conn.OutboundN != 2 || len(conn.Outbound) != 2 {
		t.Fatalf("saídas de A: %+v", conn)
	}
}

func TestIndexUnresolved(t *testing.T) {
	idx, root := newIndex(t)
	writeVaultFile(t, root, "A.md", "[[NaoExiste]]")
	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	if stats := idx.Stats(); stats.Unresolved != 1 {
		t.Fatalf("unresolved: %+v", stats)
	}
	graph := idx.GraphData()
	if len(graph.Edges) != 0 {
		t.Fatalf("link quebrado não vira aresta: %+v", graph.Edges)
	}
}

func TestIndexInvalidateRebuilds(t *testing.T) {
	idx, root := newIndex(t)
	writeVaultFile(t, root, "A.md", "[[B]]")
	writeVaultFile(t, root, "B.md", "# B")
	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	writeVaultFile(t, root, "C.md", "# C")
	idx.Invalidate()
	if stats := idx.Stats(); stats.Notes != 3 {
		t.Fatalf("stats após invalidate: %+v", stats)
	}
}

func TestGraphDataTruncatesHugeVault(t *testing.T) {
	totalNodes := maxGraphNodes + 5
	totalEdges := maxGraphEdges + 5
	idx := &VaultIndex{
		notes: map[string]*IndexedNote{},
		edges: map[edgePair]int{},
		built: true,
	}
	for i := 0; i < totalNodes; i++ {
		p := "/vault/" + string(rune('a'+i%26)) + string(rune('a'+i/26)) + ".md"
		idx.notes[p] = &IndexedNote{Path: p, Name: p}
	}
	for i := 0; i < totalEdges; i++ {
		idx.edges[edgePair{source: "a", target: string(rune(i))}] = 1
	}

	data := idx.GraphData()
	if !data.Truncated {
		t.Fatal("esperava truncated")
	}
	if len(data.Nodes) != maxGraphNodes || data.TotalNodes != totalNodes {
		t.Fatalf("nós: %d/%d", len(data.Nodes), data.TotalNodes)
	}
	if len(data.Edges) != maxGraphEdges || data.TotalEdges != totalEdges {
		t.Fatalf("arestas: %d/%d", len(data.Edges), data.TotalEdges)
	}
}

func TestIndexRecognizesVaultInsideCarmemHome(t *testing.T) {
	root := filepath.Join(t.TempDir(), ".carmem", "documents")
	writeVaultFile(t, root, "Nota.md", "# Nota")

	idx := NewVaultIndex(NewFileService(root))
	graph := idx.GraphData()
	if len(graph.Nodes) != 1 {
		t.Fatalf("cofre dentro de ~/.carmem deve ser reconhecido: %+v", graph.Nodes)
	}
	if stats := idx.Stats(); stats.Notes != 1 {
		t.Fatalf("stats: %+v", stats)
	}
}

func TestIndexIgnoresInternalCarmemInsideVault(t *testing.T) {
	idx, root := newIndex(t)
	writeVaultFile(t, root, "Nota.md", "# Nota")
	writeVaultFile(t, root, ".carmem/internal.md", "# interno")

	if err := idx.Rebuild(); err != nil {
		t.Fatal(err)
	}
	graph := idx.GraphData()
	if len(graph.Nodes) != 1 || !strings.HasSuffix(graph.Nodes[0].Path, "Nota.md") {
		t.Fatalf("só a nota real deve aparecer: %+v", graph.Nodes)
	}
}

func TestIndexConcurrentEnsureBuilt(t *testing.T) {
	idx, root := newIndex(t)
	writeVaultFile(t, root, "A.md", "[[B]]")
	writeVaultFile(t, root, "B.md", "# B")

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if err := idx.EnsureBuilt(); err != nil {
				t.Errorf("EnsureBuilt: %v", err)
			}
			_ = idx.Stats()
			_ = idx.GraphData()
		}()
	}
	wg.Wait()

	if stats := idx.Stats(); stats.Notes != 2 || stats.Edges != 1 {
		t.Fatalf("índice inconsistente: %+v", stats)
	}
}
