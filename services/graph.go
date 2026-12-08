package services

type GraphNode struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Path      string `json:"path"`
	LinkCount int    `json:"linkCount"`
	Inbound   int    `json:"inbound"`
	Outbound  int    `json:"outbound"`
}

type GraphEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Count  int    `json:"count"`
}

type GraphData struct {
	Nodes      []GraphNode `json:"nodes"`
	Edges      []GraphEdge `json:"edges"`
	TotalNodes int         `json:"totalNodes"`
	TotalEdges int         `json:"totalEdges"`
	Truncated  bool        `json:"truncated"`
}

// Teto de segurança enquanto o overview agregado (G1b) não existe. O canvas
// nunca deve receber um cofre de milhões de nós.
const (
	maxGraphNodes = 5000
	maxGraphEdges = 20000
)

type GraphService struct {
	index *VaultIndex
}

func NewGraphService(fileSvc *FileService) *GraphService {
	return &GraphService{index: NewVaultIndex(fileSvc)}
}

func (s *GraphService) Invalidate() {
	s.index.Invalidate()
}

func (s *GraphService) UpdateFile(path string) error {
	return s.index.UpdateFile(path)
}

func (s *GraphService) GetGraphData() (GraphData, error) {
	return s.index.GraphData()
}

func (s *GraphService) Stats() (IndexStats, error) {
	return s.index.Stats()
}

func (s *GraphService) Connections(path string) (NoteConnections, error) {
	return s.index.Connections(path)
}
