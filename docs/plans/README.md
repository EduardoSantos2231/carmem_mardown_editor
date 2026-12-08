# Entregas do Carmem

Status: plano vivo
Última atualização: 2026-12-08
Contrato de trabalho: [`../../AGENTS.md`](../../AGENTS.md)
Roadmap: [`../ROADMAP.md`](../ROADMAP.md)

## Regras

Este diretório é a fonte de verdade. Planos em `.opencode/plan` são históricos e não devem ser editados.

- Uma sessão = uma entrega = uma branch.
- Tasks sequenciais do mesmo objetivo ficam na mesma entrega.
- Só sessões com dependências satisfeitas e arquivos disjuntos rodam em paralelo.
- Sem push, tag ou release sem autorização.
- Atualizar este índice e o plano da entrega ao iniciar, bloquear e concluir.
- Arquivo marcado como hotspot tem um único owner por vez.

## Status

`planned` · `in_progress` · `blocked` · `review` · `done`

## Índice

| ID | Entrega | Contém | Status | Depende | Paralelo com | Plano |
|---|---|---|---|---|---|---|
| D0 | Docs | AGENTS, ROADMAP, TESTING, plans, limpeza | review | — | não | este arquivo |
| D1 | Confiabilidade do cofre | F0-05 watcher/conflito + F0-06 compatibilidade | planned | D0, F0-04 | D10, D11, D12, D18 | [D1](D1-trust.md) |
| D2 | Recuperação | W2-05 lixeira + W2-06 histórico | planned | D1 | D5, D10-D12, D18 | [D2](D2-recovery.md) |
| D3 | Busca e contexto | W2-03 busca + W4-01 backlinks + W4-02 saúde | planned | D1, D2 | — | [D3](D3-vault-intelligence.md) |
| D4 | Grafo em escala | G1b overview/LOD/worker + W4-03 grafo local | planned | D3 | — | [D4](D4-graph-scale.md) |
| D5 | Ações da sidebar | W1-02 copiar + W1-03 mover | planned | D1 | D2, D10-D12, D18 | [D5](D5-sidebar-actions.md) |
| D6 | Cofre completo | W2-01 recentes + criar cofre | planned | D1, D5 | D10-D12, D18 | [D6](D6-vault-picker.md) |
| D7 | Focus mode | W3-02 focus/typewriter/metas | planned | D1 | D10-D12, D18 | [D7](D7-focus-mode.md) |
| D8 | Export | W3-04 HTML/PDF | planned | D7 | D10-D12, D18 | [D8](D8-export.md) |
| D9 | Modo leitura | W3-05 tipografia de revisão | planned | D7, D8, D18 | D10-D12 | [D9](D9-reading-mode.md) |
| D10 | Focus trap | W1-04 modal | planned | D0 | D1, D7-D9, D11, D12, D18 | [D10](D10-focus-trap.md) |
| D11 | Ajuda de atalhos | W1-06 | planned | D0 | D1, D7-D10, D12, D18 | [D11](D11-shortcut-help.md) |
| D12 | CI, fuzz e bench | F0-07 | planned | D0 | D1, D7-D11, D18 | [D12](D12-ci-quality.md) |
| D13 | Tags e properties | W4-04 | backlog | D1, D3, D18 | — | [backlog](BACKLOG.md#d13--tags-e-properties) |
| D14 | Imagens | W3-03 | backlog | D1, D2 | — | [backlog](BACKLOG.md#d14--imagens) |
| D15 | Daily e captura | W4-05 | backlog | D6 | — | [backlog](BACKLOG.md#d15--daily-templates-e-captura) |
| D16 | Plataforma | W5-01 + W5-02 | backlog | D6 | — | [backlog](BACKLOG.md#d16--plataforma) |
| D17 | IA | W6-01 | backlog | D3 | — | [backlog](BACKLOG.md#d17--ia) |
| D18 | Frontmatter visual | cartão de propriedades no live preview | planned | D0 | D1, D5, D6, D7, D8, D10-D12 | [D18](D18-frontmatter-view.md) |

## Hotspots

Um owner por vez:

- `services/index.go`
- `services/file.go`
- `app.go`
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/hooks/useAutosave.ts`
- `frontend/src/components/GraphView.tsx`
- `frontend/src/lib/editor-tabs.ts`
- `frontend/src/lib/cm-live-preview.ts`
- `frontend/src/index.css`

Se a entrega precisa de um hotspot de outra, espere a ordem de merge.

## Ondas

### Wave 1 — após D0

Paralelo, respeitando hotspots:

- D1
- D10
- D11
- D12
- D18

### Wave 2

Depois de D1:

- D2
- D5
- D7

Depois de D2/D5/D7:

- D3 após D2
- D6 após D5
- D8 após D7
- D9 após D7 + D8 + D18
- D14 após D2
- D13 após D3 + D18
- D15 após D6
- D16 após D6

### Wave 3

- D4 após D3
- D17 após D3

## Gate de aceite

Obrigatório para toda entrega.

### Requisitos

- [ ] comportamento do plano implementado;
- [ ] casos de erro e limites cobertos;
- [ ] dados existentes preservados;
- [ ] docs e índice atualizados.

### Não quebrar

- [ ] `gofmt`, `go vet`, `go test -race` verdes;
- [ ] typecheck, unit, E2E e build verdes;
- [ ] Wails build verde;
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
- Recebe este plano, branch, diff, comandos e critérios.
- Lê call sites, não só o diff.
- Roda os testes/builds relevantes.
- Retorna `APPROVED` ou `CHANGES_REQUESTED` com `arquivo:linha`, caso concreto
  e correção mínima.
- Merge local só com `APPROVED`.
- Depois de correção, nova revisão limpa.

Prompt base:

```text
You are a clean, senior reviewer with no prior context. Repository: ...
Read-only: do not modify, commit, merge, or push.
Review branch <branch> against <base> for delivery <ID>.
Read the plan at docs/plans/<plan>.md and the full diff/call sites.
Verify requirements, data safety, regressions, tests, accessibility, and lean.
Run: gofmt, go vet, go test -race, frontend typecheck/unit/E2E, build, Wails.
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
Paralelo com:
Arquivos owned:

## Objetivo
## Escopo
## Fora de escopo
## Comportamento e decisões
## Dados e APIs
## Erros e limites
## Testes
## Aceite
## Riscos
## Rollback
```

## Rollback

Reverter o merge da branch. Sem migração destrutiva; mudanças de formato de
cofre exigem compatibilidade com o formato antigo.
