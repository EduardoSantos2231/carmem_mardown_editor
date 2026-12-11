package services

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

const (
	benchTreeNotes = 2000
	treeBudget     = 500 * time.Millisecond
)

func seedTreeBenchVault(tb testing.TB, root string) {
	tb.Helper()
	for dir := 0; dir < benchTreeNotes/20; dir++ {
		path := filepath.Join(root, fmt.Sprintf("pasta %03d", dir))
		if err := os.MkdirAll(path, 0755); err != nil {
			tb.Fatal(err)
		}
		for i := 0; i < 20; i++ {
			p := filepath.Join(path, fmt.Sprintf("Nota %03d.md", i))
			if err := os.WriteFile(p, []byte("# Nota\n"), 0644); err != nil {
				tb.Fatal(err)
			}
		}
	}
}

func BenchmarkFileTree(b *testing.B) {
	root := b.TempDir()
	seedTreeBenchVault(b, root)
	svc := NewFileService(root)

	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := svc.GetFileTree(); err != nil {
			b.Fatal(err)
		}
	}
}

// TestFileTreeBudget alerta regressão grosseira; o baseline real fica em
// docs/TESTING.md. Só roda no nightly para não brigar com runner compartilhado.
func TestFileTreeBudget(t *testing.T) {
	if os.Getenv("CARMEM_BENCH_BUDGET") == "" {
		t.Skip("budget roda no nightly; defina CARMEM_BENCH_BUDGET=1")
	}
	res := testing.Benchmark(BenchmarkFileTree)
	t.Logf("GetFileTree: %s/op, %d B/op, %d allocs/op",
		time.Duration(res.NsPerOp()), res.AllocedBytesPerOp(), res.AllocsPerOp())
	if ns := res.NsPerOp(); ns > int64(treeBudget) {
		t.Fatalf("GetFileTree: %s/op acima do budget de %s", time.Duration(ns), treeBudget)
	}
}
