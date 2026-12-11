# D19 — Lint e disciplina estática

Status: review
Owner/sessão: —
Branch: `chore/d19-lint`
Base: `main`
Depende de: D0
Grupo: pré-Wave 1 (antes de D1, D10 e D12)
Arquivos owned: `.golangci.yml`, `frontend/eslint.config.js`,
`frontend/package.json`, `frontend/package-lock.json`,
`.github/workflows/ci.yml`, `AGENTS.md`, `docs/TESTING.md`,
`docs/plans/README.md`, `docs/plans/D19-lint.md`, e correções de baseline em
`services/**`, `app.go`, `frontend/src/**`, `frontend/e2e/**`.

## Objetivo

Colocar um gate de lint bloqueante e de alto sinal antes de retomar as features,
com o baseline atual limpo e sem silenciar problemas reais.

## Escopo

### Go

- `golangci-lint` com conjunto enxuto:
  - `govet`, `staticcheck`, `ineffassign`, `unused`, `errcheck`;
  - sem `funlen`, `gocyclo`, `lll` ou regras de estilo.
- Configuração em `.golangci.yml`.
- Versão pinada no CI e documentada em `docs/TESTING.md`.
- `errcheck` com exceções pontuais apenas para limpeza comprovadamente
  irrelevante; sem `//nolint` genérico.

### Frontend

- ESLint 9 flat config em `frontend/eslint.config.js`.
- `typescript-eslint` com type-checking.
- Regras:
  - `no-floating-promises`;
  - `no-misused-promises`;
  - `react-hooks/exhaustive-deps`;
  - `jsx-a11y` recomendado.
- Scripts em `frontend/package.json`:
  - `lint`: `eslint . --max-warnings=0`;
  - `lint:fix`: `eslint . --fix` (uso local; CI não roda fix).
- Sem Prettier nesta entrega.

### CI

- `golangci-lint` no job Go Linux, com versão pinada.
- `npm run lint` no job Frontend unit.
- Sem autofix no CI.
- Cache mantido; sem job extra para não duplicar instalação.

### Baseline

- Rodar os dois linters no código atual.
- Corrigir os achados reais.
- Usar disable somente quando a regra não fizer sentido, com justificativa na
  mesma linha ou na linha anterior.
- Remover código morto/imports apontados por `unused`/`staticcheck`.
- Não alterar comportamento funcional sem teste.

## Fora de escopo

- Prettier e reformatação em massa.
- `govulncheck`, Dependabot, CodeQL e auditoria de dependências.
- Novas features.
- Refactors amplos não exigidos pelo lint.

## Sequência interna

1. Criar branch e atualizar D19 no índice, dependências e waves.
2. Adicionar devDeps e configs do ESLint; rodar `lint` e medir o baseline.
3. Adicionar `.golangci.yml`; rodar e medir o baseline.
4. Corrigir o baseline frontend e Go; remover código morto.
5. Adicionar os passos no CI.
6. Atualizar `AGENTS.md` e `docs/TESTING.md`.
7. Rodar suíte completa; revisão limpa; só então commitar.

## Testes

- `npm run lint` zero erros e zero warnings.
- `golangci-lint run` zero issues.
- `gofmt -l .` vazio.
- `go vet ./...` e `go test -race ./...`.
- `npm run typecheck`, `npm test`, `npm run test:e2e -- --project=chromium`.
- `npm run build` e `wails build -tags webkit2_41`.
- Workflow YAML válido; CI verde após push autorizado.

## Aceite

- [ ] lint Go e frontend bloqueantes no CI;
- [ ] baseline atual limpo;
- [ ] nenhum disable sem justificativa;
- [ ] nenhuma dependência de runtime nova;
- [ ] comportamento do app inalterado;
- [ ] suíte completa e Wails verdes;
- [ ] docs e índice atualizados;
- [ ] revisão limpa `APPROVED`.

## Riscos

- Baseline grande de hooks/a11y; pode exigir correções reais de UI.
- ESLint type-aware é mais lento; usar cache e limitar a `src`/`e2e`.
- `errcheck` pode reclamar de `Close`/`Remove` em limpeza; configurar exceções.
- Versão do `golangci-lint` pode divergir entre local e CI; pinar e documentar.
- Não afrouxar regra para ficar verde: corrigir ou justificar.

## Resultado da implementação

- `golangci-lint` v2.15.0, ação `golangci/golangci-lint-action@v9`.
- ESLint 9.39.5, `typescript-eslint` 8.75.0, `react-hooks` 5.2.0,
  `jsx-a11y` 6.10.2.
- ESLint 9 pinado: `jsx-a11y` 6.10.2 declara peer só até 9; subir os dois juntos.
- `react-hooks` 5.x pinado: versões 6+ adicionam regras de React Compiler.
- Baseline: 1 achado Go + 41 frontend tratados (33 correções + 8 disables em
  5 pontos, todos justificados).
- `ContextPanel` passou a usar botões para os títulos, com teste de teclado.
- `frontend/package.json.md5` regenerado pelo Wails.

## Política de commit

- Nenhum commit antes de lint, testes, build e Wails verdes.
- Se o baseline for grande, separar em commits lógicos apenas depois de tudo
  verde; não commitar estados intermediários quebrados.
- Merge local só após revisão limpa e validação humana.
