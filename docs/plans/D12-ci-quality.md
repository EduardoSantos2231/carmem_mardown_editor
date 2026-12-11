# D12 — CI, fuzz e benchmarks

Status: planned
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

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
