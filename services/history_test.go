package services

import (
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"
)

func newTestHistory(t *testing.T) (*HistoryService, string) {
	t.Helper()
	root := t.TempDir()
	files := NewFileService(root)
	return newHistoryService(files, filepath.Join(t.TempDir(), "history")), filepath.Join(root, "Nota.md")
}

func historyContents(t *testing.T, svc *HistoryService, note string) []string {
	t.Helper()
	versions, err := svc.List(note)
	if err != nil {
		t.Fatal(err)
	}
	contents := make([]string, 0, len(versions))
	for _, version := range versions {
		content, err := svc.Read(note, version.ID)
		if err != nil {
			t.Fatal(err)
		}
		contents = append(contents, content)
	}
	return contents
}

func TestHistorySnapshotListRead(t *testing.T) {
	svc, note := newTestHistory(t)
	if err := svc.Snapshot(note, "versão 1"); err != nil {
		t.Fatal(err)
	}
	versions, err := svc.List(note)
	if err != nil {
		t.Fatal(err)
	}
	if len(versions) != 1 {
		t.Fatalf("versões: %d", len(versions))
	}
	if versions[0].ID == "" || versions[0].Size != int64(len("versão 1")) {
		t.Fatalf("versão: %+v", versions[0])
	}
	content, err := svc.Read(note, versions[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if content != "versão 1" {
		t.Fatalf("conteúdo: %q", content)
	}

	path := filepath.Join(svc.baseDir, svc.vaultKey)
	var snapshot string
	_ = filepath.WalkDir(path, func(p string, entry os.DirEntry, err error) error {
		if err == nil && !entry.IsDir() && strings.HasSuffix(p, ".snap") {
			snapshot = p
		}
		return nil
	})
	info, err := os.Stat(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	if runtime.GOOS != "windows" && info.Mode().Perm() != 0600 {
		t.Fatalf("snapshot deveria ser 0600, veio %o", info.Mode().Perm())
	}
}

func TestHistoryDeduplicatesIdenticalContent(t *testing.T) {
	svc, note := newTestHistory(t)
	for i := 0; i < 3; i++ {
		if err := svc.Snapshot(note, "igual"); err != nil {
			t.Fatal(err)
		}
	}
	versions, _ := svc.List(note)
	if len(versions) != 1 {
		t.Fatalf("conteúdo repetido criou %d versões", len(versions))
	}
}

func TestHistoryRetentionByCount(t *testing.T) {
	svc, note := newTestHistory(t)
	base := time.Now().Add(-time.Hour)
	svc.maxVersions = 2
	for i := 1; i <= 3; i++ {
		svc.now = func() time.Time { return base.Add(time.Duration(i) * time.Minute) }
		if err := svc.Snapshot(note, "v"+strconv.Itoa(i)); err != nil {
			t.Fatal(err)
		}
	}
	got := historyContents(t, svc, note)
	if len(got) != 2 || got[0] != "v3" || got[1] != "v2" {
		t.Fatalf("retenção por contagem: %v", got)
	}
}

func TestHistoryRetentionByBytes(t *testing.T) {
	svc, note := newTestHistory(t)
	base := time.Now().Add(-time.Hour)
	svc.maxVersions = 50
	svc.maxBytesPerNote = 10
	for i := 1; i <= 3; i++ {
		svc.now = func() time.Time { return base.Add(time.Duration(i) * time.Minute) }
		if err := svc.Snapshot(note, strings.Repeat(strconv.Itoa(i), 5)); err != nil {
			t.Fatal(err)
		}
	}
	got := historyContents(t, svc, note)
	if len(got) != 2 || got[0] != "33333" || got[1] != "22222" {
		t.Fatalf("retenção por bytes: %v", got)
	}
}

func TestHistorySkipsAndRejectsCorruption(t *testing.T) {
	svc, note := newTestHistory(t)
	if err := svc.Snapshot(note, "boa"); err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(svc.baseDir, svc.vaultKey)
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	noteDir := filepath.Join(dir, entries[0].Name())
	if err := os.WriteFile(filepath.Join(noteDir, "invalido.snap"), []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	badID := "1899999999999999999-deadbeef"
	if err := os.WriteFile(filepath.Join(noteDir, badID+".snap"), []byte{0xff, 0xfe}, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(noteDir, "8999999999999999999-deadbeef"), []byte("sem extensão"), 0600); err != nil {
		t.Fatal(err)
	}

	versions, err := svc.List(note)
	if err != nil {
		t.Fatal(err)
	}
	if len(versions) != 2 {
		t.Fatalf("arquivos sem .snap deveriam ser ignorados: %+v", versions)
	}
	if _, err := svc.Read(note, badID); err == nil {
		t.Fatal("versão com bytes inválidos deveria falhar na leitura")
	}
	if _, err := svc.Read(note, "../fora"); err == nil {
		t.Fatal("id com traversal deveria falhar")
	}
}

func TestHistoryCleanupByAge(t *testing.T) {
	svc, note := newTestHistory(t)
	base := time.Now().Add(-24 * time.Hour)
	svc.now = func() time.Time { return base }
	if err := svc.Snapshot(note, "antiga"); err != nil {
		t.Fatal(err)
	}
	svc.now = func() time.Time { return base.Add(8 * time.Hour) }
	if err := svc.Snapshot(note, "nova"); err != nil {
		t.Fatal(err)
	}

	svc.now = func() time.Time { return base.Add(10 * time.Hour) }
	svc.maxAge = 5 * time.Hour
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	got := historyContents(t, svc, note)
	if len(got) != 1 || got[0] != "nova" {
		t.Fatalf("limpeza por idade: %v", got)
	}
}

func TestHistoryCleanupBySize(t *testing.T) {
	svc, note := newTestHistory(t)
	base := time.Now().Add(-time.Hour)
	for i := 1; i <= 3; i++ {
		svc.now = func() time.Time { return base.Add(time.Duration(i) * time.Minute) }
		if err := svc.Snapshot(note, strings.Repeat(strconv.Itoa(i), 5)); err != nil {
			t.Fatal(err)
		}
	}
	svc.maxBytes = 10
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	got := historyContents(t, svc, note)
	if len(got) != 2 || got[0] != "33333" || got[1] != "22222" {
		t.Fatalf("limpeza por tamanho: %v", got)
	}
}

func TestHistoryCleanupRemovesEmptyNoteDirectory(t *testing.T) {
	svc, note := newTestHistory(t)
	svc.now = func() time.Time { return time.Now().Add(-48 * time.Hour) }
	if err := svc.Snapshot(note, "antiga"); err != nil {
		t.Fatal(err)
	}
	svc.now = time.Now
	svc.maxAge = time.Hour
	if err := svc.Cleanup(); err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(filepath.Join(svc.baseDir, svc.vaultKey))
	if os.IsNotExist(err) {
		return
	}
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("diretório de nota vazio deveria sair: %+v", entries)
	}
}

func TestHistoryCleanupCoversOtherVaults(t *testing.T) {
	base := filepath.Join(t.TempDir(), "history")
	rootA := t.TempDir()
	rootB := t.TempDir()
	svcA := newHistoryService(NewFileService(rootA), base)
	svcB := newHistoryService(NewFileService(rootB), base)
	noteB := filepath.Join(rootB, "Nota.md")

	svcB.now = func() time.Time { return time.Now().Add(-48 * time.Hour) }
	if err := svcB.Snapshot(noteB, "antiga"); err != nil {
		t.Fatal(err)
	}
	svcA.now = time.Now
	svcA.maxAge = time.Hour
	if err := svcA.Cleanup(); err != nil {
		t.Fatal(err)
	}
	versions, err := svcB.List(noteB)
	if err != nil {
		t.Fatal(err)
	}
	if len(versions) != 0 {
		t.Fatalf("limpeza deveria alcançar outros cofres: %+v", versions)
	}
}

func TestHistoryRejectsOutsideVaultAndIgnoresNonMarkdown(t *testing.T) {
	svc, note := newTestHistory(t)
	outside := filepath.Join(t.TempDir(), "Fora.md")
	if err := svc.Snapshot(outside, "x"); err == nil {
		t.Fatal("snapshot fora do cofre deveria falhar")
	}
	if _, err := svc.List(outside); err == nil {
		t.Fatal("list fora do cofre deveria falhar")
	}
	if err := svc.Snapshot(strings.TrimSuffix(note, ".md")+".png", "x"); err != nil {
		t.Fatal(err)
	}
	versions, _ := svc.List(strings.TrimSuffix(note, ".md") + ".png")
	if len(versions) != 0 {
		t.Fatalf("não-markdown não deveria ter histórico: %+v", versions)
	}
}

func BenchmarkHistorySnapshot(b *testing.B) {
	root := b.TempDir()
	files := NewFileService(root)
	svc := newHistoryService(files, filepath.Join(b.TempDir(), "history"))
	note := filepath.Join(root, "Nota.md")
	if err := os.WriteFile(note, []byte("x"), 0644); err != nil {
		b.Fatal(err)
	}
	content := strings.Repeat("texto de benchmark ", 300)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := svc.Snapshot(note, content+strconv.Itoa(i)); err != nil {
			b.Fatal(err)
		}
	}
}
