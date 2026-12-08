# D12 — CI, fuzz e benchmarks

Status: planned
Owner/sessão: —
Branch: `chore/d12-ci-quality`
Base: `main`
Depende de: D0
Paralelo com: D1, D7-D11, D18
Arquivos owned: `.github/workflows/`, `services/*_test.go` de bench/fuzz,
`docs/TESTING.md`, scripts de CI.

## Objetivo

Transformar regressão de performance e path safety em sinal de CI.

## Escopo

- F0-07:
  - jobs Linux/Windows com `-race` (completar matrix);
  - fuzz de path/links com seeds no PR e nightly maior;
  - benchmarks de índice, árvore, grafo e busca com budget;
  - cache e tempo de CI;
  - upload de artefatos em falha;
  - documentar como rodar local.
- Não criar dependência nova além das ferramentas padrão.

## Fora de escopo

- visual regression;
- CI de release (já existe).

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
