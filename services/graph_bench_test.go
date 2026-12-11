package services

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

const (
	benchGraphNotes = 2000
	graphBudget     = 500 * time.Millisecond
)

func seedGraphBenchVault(tb testing.TB, root string) {
	tb.Helper()
	for i := 0; i < benchGraphNotes; i++ {
		content := fmt.Sprintf("# Nota %d\n\n[[Nota %04d]]\n[[Nota %04d]]\n",
			i, (i+1)%benchGraphNotes, (i+7)%benchGraphNotes)
		p := filepath.Join(root, fmt.Sprintf("Nota %04d.md", i))
		if err := os.WriteFile(p, []byte(content), 0644); err != nil {
			tb.Fatal(err)
		}
	}
}

func BenchmarkGraphData(b *testing.B) {
	root := b.TempDir()
	seedGraphBenchVault(b, root)
	idx := NewVaultIndex(NewFileService(root))
	if err := idx.Rebuild(); err != nil {
		b.Fatal(err)
	}

	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := idx.GraphData(); err != nil {
			b.Fatal(err)
		}
	}
}

// TestGraphDataBudget alerta regressão grosseira; o baseline real fica em
// docs/TESTING.md. Só roda no nightly para não brigar com runner compartilhado.
func TestGraphDataBudget(t *testing.T) {
	if os.Getenv("CARMEM_BENCH_BUDGET") == "" {
		t.Skip("budget roda no nightly; defina CARMEM_BENCH_BUDGET=1")
	}
	res := testing.Benchmark(BenchmarkGraphData)
	t.Logf("GraphData: %s/op, %d B/op, %d allocs/op",
		time.Duration(res.NsPerOp()), res.AllocedBytesPerOp(), res.AllocsPerOp())
	if ns := res.NsPerOp(); ns > int64(graphBudget) {
		t.Fatalf("GraphData: %s/op acima do budget de %s", time.Duration(ns), graphBudget)
	}
}
