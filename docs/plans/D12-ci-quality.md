# D12 — CI, fuzz e benchmarks

Status: review
Owner/sessão: —
Branch: `chore/d12-ci-quality`
Base: `main`
Depende de: D19
Grupo: Wave 1
Arquivos owned: `.github/workflows/ci.yml`, novos
`services/fuzz_path_test.go`, `services/fuzz_links_test.go`,
`services/tree_bench_test.go`, `services/graph_bench_test.go`, `docs/TESTING.md`.
Não editar testes existentes (inclui `services/index_bench_test.go`) nem
`smoke.spec.ts`/`fakeVault.ts`.

## Objetivo

Transformar regressão de performance e path safety em sinal de CI.

## Escopo

- F0-07:
  - jobs Linux/Windows com `-race` (completar matrix);
  - fuzz de path/links com seeds no PR e nightly maior;
  - benchmarks de árvore e grafo com budget; o bench de índice existente
    (`services/index_bench_test.go`) serve de baseline, sem editá-lo;
  - cache e tempo de CI;
  - upload de artefatos adicionais somente se necessário;
  - documentar como rodar local.
- Não criar dependência nova além das ferramentas padrão.

## Fora de escopo

- visual regression;
- CI de release (já existe).

## Sequência interna

1. Completar matrix/checks reais.
2. Fuzz seeds.
3. Bench baseline.
4. Documentação.

## Testes

- Workflow YAML válido.
- Rodar jobs localmente quando possível (`go test`, `npm`).
- Fuzz smoke curto.
- Bench registrado com baseline.

## Aceite

- [ ] CI cobre Go Linux/Windows, frontend, E2E e build;
- [ ] fuzz roda sem falhar com seeds atuais;
- [ ] benchmark tem baseline e alerta de regressão;
- [ ] docs explicam como reproduzir;
- [ ] tempo aceitável;
- [ ] sem push se não autorizado.

## Riscos

- CI lento; separar nightly;
- flaky; sem retry para esconder;
- falta de hardware; budgets conservadores.

## Resultado da implementação

- `ci.yml`: Windows passou a rodar `go test -race ./...` (stub de assets,
  `CGO_ENABLED=1`), seeds de fuzz no PR e nightly (03:17 UTC) com fuzz de 5 min
  por alvo e budgets; cache de browsers do Playwright e timeouts por job.
- Fuzz: `FuzzSafePath` e `FuzzValidNotePath` para confinamento na raiz (B03) e
  `FuzzResolveLink` para alvo existente e determinístico. Sem dependência nova.
- Bench: `BenchmarkFileTree` (2k notas/100 pastas) e `BenchmarkGraphData`
  (2k notas/4k arestas), com budget de 500 ms via `CARMEM_BENCH_BUDGET=1` no
  nightly; `index_bench_test.go` intacto e registrado como baseline.
- Baseline local (Ryzen 7 5700U): árvore ~1,8 ms/op, 887 KB, 7.920 allocs;
  grafo ~1,8 ms/op, 312 KB, 8 allocs; índice 200 notas ~5,0 ms/op e update
  ~0,35 ms/op. Tabela completa em `TESTING.md`.
- Validação local: gofmt, golangci-lint, vet, `go test -race`, seeds, fuzz curto
  dos 3 alvos, budgets, lint/typecheck/unit/E2E Chromium (37) e Wails build.
- Pendente: job Windows só é exercitado no primeiro push autorizado.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
