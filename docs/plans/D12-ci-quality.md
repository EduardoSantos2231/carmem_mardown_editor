# D12 — CI, fuzz e benchmarks

Status: planned
Owner/sessão: —
Branch: `chore/d12-ci-quality`
Base: `main`
Depende de: D0
Grupo: Wave 1
Arquivos owned: `.github/workflows/`, novos `services/fuzz_*_test.go` e
`services/*_bench_test.go`, scripts de CI, `docs/TESTING.md`. Não editar testes
existentes nem `smoke.spec.ts`/`fakeVault.ts`.

## Objetivo

Transformar regressão de performance e path safety em sinal de CI.

## Escopo

- F0-07:
  - jobs Linux/Windows com `-race` (completar matrix);
  - fuzz de path/links com seeds no PR e nightly maior;
  - benchmarks de índice, árvore e grafo com budget;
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
