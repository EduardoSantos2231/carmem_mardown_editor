# Entregas do Carmem

Status: plano vivo
Última atualização: 2026-12-11
Contrato de trabalho: [`../../AGENTS.md`](../../AGENTS.md)
Roadmap: [`../ROADMAP.md`](../ROADMAP.md)

## Regras

- Uma sessão = uma entrega = uma branch.
- Tasks sequenciais do mesmo objetivo ficam na mesma entrega.
- Paralelo só nos grupos explicitamente aprovados abaixo; o resto é sequencial.
- Sem push, tag ou release sem autorização.
- Atualizar este índice e o plano da entrega ao iniciar, bloquear e concluir.
- Hotspot tem um único owner por vez.
- Docs de produto (`FUNCIONALIDADES`, `ROADMAP`) são atualizados no merge local
  da entrega, não em paralelo.

## Status

`planned` · `in_progress` · `blocked` · `review` · `backlog` · `done`

## Índice

| ID | Entrega | Contém | Status | Depende | Plano |
|---|---|---|---|---|---|
| D0 | Docs | AGENTS, ROADMAP, TESTING, plans, limpeza | done | — | [D0](D0-docs.md) |
| D1 | Confiabilidade do cofre | watcher/conflito + compatibilidade de cofre | done | D19 | [D1](D1-trust.md) |
| D2 | Recuperação | W2-05 lixeira + W2-06 histórico | done | D1 | [D2](D2-recovery.md) |
| D3 | Busca e contexto | W2-03 busca + W4-01 backlinks + W4-02 saúde | planned | D2, D7 | [D3](D3-vault-intelligence.md) |
| D4 | Grafo em escala | G1b overview/LOD/worker + W4-03 grafo local | planned | D3, D6 | [D4](D4-graph-scale.md) |
| D5 | Ações da sidebar | W1-02 copiar + W1-03 mover | planned | D2 | [D5](D5-sidebar-actions.md) |
| D6 | Cofre completo | W2-01 recentes + criar cofre | planned | D3, D5 | [D6](D6-vault-picker.md) |
| D7 | Focus mode | W3-02 focus/typewriter/metas | done | D1 | [D7](D7-focus-mode.md) |
| D8 | Export | W3-04 HTML/PDF | planned | D4, D7 | [D8](D8-export.md) |
| D9 | Modo leitura | W3-05 tipografia de revisão | planned | D8, D18 | [D9](D9-reading-mode.md) |
| D10 | Focus trap | W1-04 modal | done | D19 | [D10](D10-focus-trap.md) |
| D11 | Ajuda de atalhos | W1-06 | planned | D6, D9 | [D11](D11-shortcut-help.md) |
| D12 | CI, fuzz e bench | F0-07 | done | D19 | [D12](D12-ci-quality.md) |
| D13 | Tags e properties | W4-04 | backlog | D3, D4, D18 | [backlog](BACKLOG.md#d13--tags-e-properties) |
| D14 | Imagens | W3-03 | backlog | D2 | [backlog](BACKLOG.md#d14--imagens) |
| D15 | Daily e captura | W4-05 | backlog | D6 | [backlog](BACKLOG.md#d15--daily-templates-e-captura) |
| D16 | Plataforma | W5-01 + W5-02 | backlog | D15 | [backlog](BACKLOG.md#d16--plataforma) |
| D17 | IA | W6-01 | backlog | D4 | [backlog](BACKLOG.md#d17--ia) |
| D18 | Frontmatter visual | cartão de propriedades no live preview | done | D0 | [D18](D18-frontmatter-view.md) |
| D19 | Lint e disciplina estática | golangci-lint + ESLint + gate de CI | done | D0 | [D19](D19-lint.md) |

## IDs

- `F0-*` = fundação; `W*` = itens das ondas antigas; `G1b` = grafo em escala.
- `D*` = entrega atual; o D é a unidade de sessão.
- IDs antigos são referência de escopo, não nomes de branch.

## Hotspots

Um owner por vez:

- `services/index.go`
- `services/file.go`
- `app.go`
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/components/Toolbar.tsx`
- `frontend/src/components/ui/Menu.tsx`
- `frontend/src/hooks/useAutosave.ts`
- `frontend/src/store/useAppStore.ts`
- `frontend/src/components/EditorContainer.tsx`
- `frontend/src/components/CodeMirrorEditor.tsx`
- `frontend/src/App.tsx`
- `frontend/src/components/GraphView.tsx`
- `frontend/src/lib/editor-tabs.ts`
- `frontend/src/lib/cm-live-preview.ts`
- `frontend/src/index.css`
- `docs/FUNCIONALIDADES.md`
- `docs/plans/README.md`
- `frontend/e2e/smoke.spec.ts`
- `frontend/src/test/fakeVault.ts`
- `frontend/src/test/api.fake.ts`
- `frontend/src/test/api.mock.ts`
- `frontend/src/lib/api.ts`
- `frontend/package.json`
- `frontend/package-lock.json`
- `.github/workflows/ci.yml`
- `frontend/wailsjs/**`

Testes novos de uma entrega vão em arquivo próprio (`e2e/d1-*.spec.ts`,
`e2e/d18-*.spec.ts`); editar `smoke.spec.ts`/`fakeVault.ts` exige serialização.
Atualizar uma linha de status neste índice é permitido; editar conteúdo/hotspot
 exige serialização.

## Grupos paralelos aprovados

Só estes grupos podem rodar juntos. Se um arquivo owned aparecer em dois, a
sessão não começa.

### Pré-Wave 1 — D19

D19 roda sozinha antes das features: configura lint, limpa o baseline e fecha o
gate. D1, D10 e D12 só começam depois dela.

### Wave 1 — após D19

- D1 — Go/store/autosave
- D10 — Modal/UpdateAlert
- D12 — CI e arquivos novos de fuzz/bench

Wave 1 concluída em 2026-12-12. Wave 2 concluída em 2026-12-12: D2 e D7.
Próxima wave: D3 e D5.

### Wave 2 — após D1

- D2 — Sidebar/Menu
- D7 — Toolbar/editor/store

### Wave 3 — após D2 + D7

- D3 — índice/busca/ContextPanel
- D5 — Sidebar/Menu

### Wave 4

- D6 — Sidebar/app/config (após D3 + D5)

### Wave 5

- D4 — GraphView/índice/api (após D3 + D6)

### Wave 6

- D8 — export service/Toolbar/api (após D4 + D7)

### Wave 7

- D9 — editor/Toolbar (após D8 + D18)

### Wave 8

- D11 — Toolbar/Menu (após D6 + D9)

### Backlog

D13-D17 só entram quando o plano detalhado for criado. Dependências e ordem
estão no índice; não iniciar em paralelo sem revisar os arquivos owned.

## Ordem de merge

Dentro de cada wave, merge na ordem listada. Se uma entrega falhar review, não
abra a próxima que depende dela.

## Gate de aceite

Obrigatório para toda entrega.

### Requisitos

- [ ] comportamento do plano implementado;
- [ ] casos de erro e limites cobertos;
- [ ] dados existentes preservados;
- [ ] docs e índice atualizados.

### Não quebrar

- [ ] `test -z "$(gofmt -l .)"`, `golangci-lint run`, `go vet`, `go test -race` verdes;
- [ ] `npm run lint`, typecheck, unit, E2E, build e Wails verdes;
- [ ] nenhuma perda de texto, erro silencioso ou regressão em abas/save/layout;
- [ ] smoke manual nativo quando tocar diálogo, drop, quit ou SO.

### Boas práticas

- [ ] menor diff que resolve o problema;
- [ ] sem dependência nova sem aprovação;
- [ ] sem código morto, abstração especulativa ou refactor fora do escopo;
- [ ] teste falha se o comportamento quebrar;
- [ ] acessibilidade, foco e teclado quando houver UI;
- [ ] performance medida quando tocar caminho quente.

### Review limpo

- Subagente em contexto limpo, read-only.
- Quem implementou ou já tem contexto da branch não pode revisar.
- Read-only pode gerar artefatos ignorados de build/teste; não pode editar source.
- Recebe este plano, branch, diff, comandos e critérios.
- Lê call sites, não só o diff.
- Roda os testes/builds relevantes.
- Retorna `APPROVED` ou `CHANGES_REQUESTED` com `arquivo:linha`, caso concreto e
  correção mínima.
- Merge local só com `APPROVED`.
- Depois de correção, nova revisão limpa.

Prompt base:

```text
You are a clean, senior reviewer with no prior context. Repository: ...
If you implemented this branch or have prior context, do not review it.
Read-only: do not modify source, commit, merge, or push. Ignored build/test
artifacts may be generated.
Review branch <branch> against <base> for delivery <ID>.
Read the plan at docs/plans/<plan>.md and the full diff/call sites.
Verify requirements, data safety, regressions, tests, accessibility, and lean.
Run: test -z "$(gofmt -l .)", golangci-lint run, go vet, go test -race, frontend lint/typecheck/unit/E2E, build, Wails.
Return VERDICT: APPROVED only if there are no blocking findings.
Otherwise VERDICT: CHANGES_REQUESTED with file:line, concrete case, minimal fix.
List non-blocking suggestions separately and state commands run.
```

## Template de plano

```md
# D<N> — <nome>

Status:
Owner/sessão:
Branch:
Base:
Depende de:
Grupo:
Arquivos owned:

## Objetivo
## Escopo
## Fora de escopo
## Sequência interna
## Decisões abertas (quando houver)
## Testes
## Aceite
## Riscos
```

## Rollback

Reverter o merge da branch. Sem migração destrutiva; mudança de formato de cofre
exige compatibilidade com o formato antigo.
