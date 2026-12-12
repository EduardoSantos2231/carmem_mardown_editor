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
services/                 arquivos, config, índice, links, grafo, log, update,
                          lixeira e histórico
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
  por `safePath`; `FileExists` também; a leitura da árvore é a exceção read-only.
- Resolve symlinks do ancestral e confina na raiz; symlink final só é aceito se
  apontar para a própria raiz.
- Criação usa O_EXCL; rename/move recusam sobrescrever.
- Nomes de nota são normalizados para `.md`; `CreateFile` valida caminho relativo
  (permite `[[pasta/Nota]]`).
- Delete da raiz é bloqueado.

## Estado e UI

- Zustand: `useAppStore` (tema, abas, árvore, grafo, zoom, foco/meta) e
  `useErrorStore` (banner).
- Erros passam por `report-error.ts`: log local + banner; `logError` só loga.
- `ErrorBoundary` no `main.tsx` evita tela branca.
- Modais usam focus trap: Tab/Shift+Tab presos, Esc/scrim cancelam e o foco
  volta à origem; `UpdateAlert` segue o mesmo contrato.
- Log em `~/.carmem/carmem.log`, mutex, `0600`, rotação 1 MB, sem conteúdo.
- Layout: sidebar/painel em rem; editor fluido; tab bar em rem.
- Zoom altera `font-size` raiz, não `body.zoom`.
- Focus mode usa `data-focus-mode` no `html`, setado pela Toolbar e estilizado
  em `index.css`; sidebar, painel e tab bar somem sem desmontar o editor. Esc
  sai, exceto com modal/paleta aberto. Typewriter centraliza a linha do cursor.
- Meta de palavras (padrão 500) e foco persistem em `localStorage`; contagem e
  tempo de sessão aparecem no StatusBar só no foco.
- Tokens: componentes usam cores por tema; canvas e CodeMirror mantêm fallback
  hex para contextos sem CSS. Hairline 1px.

## Edição externa

- Watcher por polling de 1,5s; snapshot por path com mtime/tamanho e hash
  SHA-256 quando o stat muda; escrita própria registra a expectativa antes.
- Evento `file-changed` com o path; o frontend relê o disco e decide entre
  recarregar (aba limpa), bloquear (aba suja) ou mostrar conflito.
- Save usa `WriteFileIfUnchanged` com o conteúdo visto; a checagem final fica no
  Go, logo antes do rename atômico.
- `ConflictBanner` oferece recarregar, sobrescrever com confirmação e ver
  diferenças. Célula de tabela ativa é commitada antes do evento.
- Em create/delete/rename/move o watcher pausa e ressincroniza; mudanças
  externas nessa janela não geram evento, mas a guarda de save continua.
- UTF-8 inválido é recusado na leitura; CRLF/BOM são preservados; `.obsidian`,
  `.trash`, `.git`, `node_modules`, `.carmem` e temporários são ignorados.
- Sem lock cooperativo do SO, a janela entre o compare final e o rename é
  residual contra um escritor externo que ignore o app.

## Lixeira e histórico

- `~/.carmem/trash/<id>/` guarda `meta.json` (path relativo, cofre, data, tipo)
  e `data/` com o item. A lixeira é global; a UI lista só o cofre atual.
- Excluir usa rename e, se o volume for outro, copia para um temporário e só
  publica com rename. Restaurar recusa sobrescrever, devolve conflito para a UI
  pedir outro nome e recria a pasta-pai ausente. Limpeza: 30 dias e 1 GB (teto
  suave: o item mais novo não sai só por tamanho).
- `~/.carmem/history/<vault>/<nota>/` guarda snapshots `.snap` 0600. O snapshot
  é criado só depois do save confirmado, ignora conteúdo idêntico ao anterior e
  a falha de histórico não derruba o save.
- Retenção do histórico: 50 versões e 5 MB por nota; limpeza global de 90 dias
  e 500 MB. Restaurar uma versão entra no buffer e segue o save guarded normal.
- Restaurar checa a existência antes do rename; entre a checagem e o rename há
  uma janela residual contra um escritor externo, como no save. A lixeira
  recusa mover a si mesma para dentro.
- A lixeira também tem gatilho de teclado no rodapé da sidebar (além do menu de
  contexto), e as ações repetidas do diálogo têm nomes acessíveis únicos.
- Lixeira/histórico ficam fora do cofre na configuração padrão; `.carmem` é
  ignorado quando aparece dentro do cofre.

## Limitações atuais

- Sem busca full-text/tags/images/daily (D3/D13/D14/D15).
- Sem export/reading (D8/D9).
- Grafo sem LOD/overview (D4).
- WebKit local não validado; CI cobre.
