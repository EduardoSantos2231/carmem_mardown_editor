package services

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
)

type GraphNode struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Path      string `json:"path"`
	LinkCount int    `json:"linkCount"`
}

type GraphEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
}

type GraphData struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

type GraphService struct {
	mu      sync.Mutex
	fileSvc *FileService
	linkSvc *LinkService
	cache   *GraphData
	dirty   bool
	gen     uint64
}

var wikiRegex = regexp.MustCompile(`\[\[([^\]]+)\]\]`)

func NewGraphService(fileSvc *FileService, linkSvc *LinkService) *GraphService {
	return &GraphService{fileSvc: fileSvc, linkSvc: linkSvc, dirty: true}
}

func (s *GraphService) Invalidate() {
	s.mu.Lock()
	s.dirty = true
	s.gen++
	s.mu.Unlock()
}

func (s *GraphService) GetGraphData() GraphData {
	s.mu.Lock()
	if !s.dirty && s.cache != nil {
		data := *s.cache
		s.mu.Unlock()
		return data
	}
	gen := s.gen
	s.mu.Unlock()

	// Varredura sem segurar o lock; só publica se nada invalidou no meio.
	data, err := s.compute()
	if err != nil {
		// não cacheia falha: o próximo pedido tenta de novo
		return GraphData{Nodes: []GraphNode{}, Edges: []GraphEdge{}}
	}

	s.mu.Lock()
	if gen == s.gen {
		s.cache = &data
		s.dirty = false
	}
	s.mu.Unlock()

	return data
}

func (s *GraphService) compute() (GraphData, error) {
	tree, err := s.fileSvc.GetFileTree()
	if err != nil {
		return GraphData{}, err
	}

	nodes := []GraphNode{}
	edgesMap := map[string]bool{}
	edgeList := []GraphEdge{}

	s.collectNodes(tree, &nodes)

	for i := range nodes {
		data, err := os.ReadFile(nodes[i].Path)
		if err != nil {
			continue
		}
		matches := wikiRegex.FindAllStringSubmatch(string(data), -1)
		for _, m := range matches {
			target := s.linkSvc.ResolveLink(m[1], nodes[i].Path)
			if target == "" || target == nodes[i].Path {
				continue
			}
			key := edgeKey(nodes[i].Path, target)
			if !edgesMap[key] {
				edgesMap[key] = true
				edgeList = append(edgeList, GraphEdge{Source: nodes[i].Path, Target: target})
			}
		}
	}

	// LinkCount = conexões (entrada + saída, arestas únicas), não grau de saída.
	degree := map[string]int{}
	for _, e := range edgeList {
		degree[e.Source]++
		degree[e.Target]++
	}
	for i := range nodes {
		nodes[i].LinkCount = degree[nodes[i].ID]
	}

	return GraphData{Nodes: nodes, Edges: edgeList}, nil
}

func (s *GraphService) collectNodes(nodes []FileNode, out *[]GraphNode) {
	for _, n := range nodes {
		if n.IsDir && n.Children != nil {
			s.collectNodes(n.Children, out)
		} else if !n.IsDir && strings.HasSuffix(n.Name, ".md") {
			*out = append(*out, GraphNode{
				ID:   filepath.ToSlash(n.Path),
				Name: strings.TrimSuffix(n.Name, ".md"),
				Path: filepath.ToSlash(n.Path),
			})
		}
	}
}

func edgeKey(a, b string) string {
	if a < b {
		return a + "|||" + b
	}
	return b + "|||" + a
}
