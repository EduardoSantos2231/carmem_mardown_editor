# Arquitetura do Carmem

Estado atual, decisões que não devem ser quebradas e onde tocar. Para entregas
pendentes, ver [`ROADMAP.md`](ROADMAP.md) e [`plans/`](plans/README.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Desktop | Wails v2.17.1 |
| Backend | Go 1.26 |
| Frontend | React 18 + TypeScript 5.7 |
| Build | Vite 6 |
| Editor | CodeMirror 6 |
| Markdown | @lezer/markdown |
| Estado | Zustand |
| Estilo | Tailwind 4 + tokens CSS |
| Fontes | Bricolage empacotada; mono local/fallback |

## Mapa de arquivos

```text
main.go / app.go          entrypoint e bindings Wails
services/                 arquivos, config, índice, links, grafo, log, update
frontend/src/main.tsx     ErrorBoundary + App
frontend/src/App.tsx      shell, init, composição
frontend/src/components/  Sidebar, Toolbar, TabBar, Editor, Graph, Painel,
                          Search, Status, ErrorBanner, Modal
frontend/src/hooks/       autosave, atalhos, zoom
frontend/src/lib/         API, CodeMirror, tabs, wikilinks, tabelas
frontend/src/store/       Zustand: app e erros
frontend/src/styles/      tokens.css
frontend/wailsjs/         bindings gerados pelo Wails; não editar à mão
```

## Fluxo de save

```text
digitação -> markTabDirty -> debounce 2s -> fila serial
-> WriteFile atômico -> índice incremental -> status/banner
```

Invariantes:

- nunca duas escritas simultâneas;
- save por path, nunca “salvar conteúdo da aba ativa no path da aba B”;
- erro mantém buffer e marca a aba;
- fechar/trocar cofre espera a fila;
- fluxo com modal usa `banner: false` para não duplicar erro.

`services/atomic.go`: temp no mesmo diretório + `fsync` + rename; falha preserva
o original. `config.go` usa a mesma escrita e um mutex.

## Fechamento

`beforeClose` segura a janela e emite `before-close` a cada clique. O frontend
salva todas as abas; `ConfirmClose` libera, `AbortClose` mantém aberto. Sem
timeout; evento perdido pode ser reemitido.

## Abas

- Uma `EditorView`; um `EditorState` por path em `editor-tabs.ts`.
- O path da aba vive em `StateField`; rename/move atualiza por efeito, sem perder
  undo.
- Aba ativa é espelhada no store; seleção da sidebar segue a aba.
- `closeTabsUnder` remove abas de path excluído sem salvar.

## Índice e grafo

- `services/index.go` mantém notas, headings, links, arestas, stats e resolução
  por mais próximo.
- `EnsureBuilt`/`Rebuild` serializam com `buildMu`; `dirty/version` invalidam.
- `GraphData`, `Stats` e `Connections` retornam erro quando a raiz falha.
- `.git`, `node_modules`, `.carmem` e temporários são ignorados.
- `graph.go` é fachada; `GraphView` usa d3-force, SVG até 800 nós e canvas acima.
- Teto de 5k nós/20k arestas; D4 substitui por overview/LOD.

## Segurança de path

- Toda operação de conteúdo (criar/ler/escrever/apagar/renomear/mover) passa
  por `safePath`; `FileExists` e a leitura da árvore são exceções read-only.
- Resolve symlinks do ancestral e confina na raiz; symlink final só é aceito se
  apontar para a própria raiz.
- Criação usa O_EXCL; rename/move recusam sobrescrever.
- Nomes de nota são normalizados para `.md`; `CreateFile` valida caminho relativo
  (permite `[[pasta/Nota]]`).
- Delete da raiz é bloqueado.

## Estado e UI

- Zustand: `useAppStore` (tema, abas, árvore, grafo, zoom) e `useErrorStore`
  (banner).
- Erros passam por `report-error.ts`: log local + banner; `logError` só loga.
- `ErrorBoundary` no `main.tsx` evita tela branca.
- Modais usam focus trap: Tab/Shift+Tab presos, Esc/scrim cancelam e o foco
  volta à origem; `UpdateAlert` segue o mesmo contrato.
- Log em `~/.carmem/carmem.log`, mutex, `0600`, rotação 1 MB, sem conteúdo.
- Layout: sidebar/painel em rem; editor fluido; tab bar em rem.
- Zoom altera `font-size` raiz, não `body.zoom`.
- Tokens: componentes usam cores por tema; canvas e CodeMirror mantêm fallback
  hex para contextos sem CSS. Hairline 1px.

## Limitações atuais

- Sem watcher/conflito externo (D1).
- Sem lixeira/histórico (D2).
- Sem busca full-text/tags/images/daily (D3/D13/D14/D15).
- Sem export/reading/focus (D7-D9).
- Grafo sem LOD/overview (D4).
- WebKit local não validado; CI cobre.
