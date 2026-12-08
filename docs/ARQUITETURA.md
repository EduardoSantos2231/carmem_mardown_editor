# Arquitetura do Carmem

## Stack Tecnológica

| Componente | Tecnologia | Versão |
|------------|------------|---------|
| Framework | Wails | v2.17.1 |
| Backend | Go | 1.26+ |
| Frontend | React + TypeScript | React 18, TS 5.7 |
| Build Tool | Vite | 6.x |
| Editor | CodeMirror | 6.x |
| Parser Markdown (editor) | @lezer/markdown (via CodeMirror) | — |
| Estilização | Tailwind CSS | 4.x |
| Estado | Zustand | 5.x |
| Ícones | Icon.tsx (SVGs inline próprios) | — |
| Fontes | @fontsource/bricolage-grotesque | — |

## Estrutura de Arquivos

```
carmem/
├── main.go              # Entry point da aplicação
├── app.go               # Bindings Go → JavaScript
├── wails.json           # Configuração do Wails
├── go.mod               # Dependências Go
├── services/
│   ├── config.go        # Gerenciamento de configuração
│   ├── file.go          # Operações de arquivo (CRUD + path traversal protection)
│   ├── atomic.go        # Escrita temp + fsync + rename
│   ├── index.go         # Índice do cofre: links direcionados, headings, stats
│   ├── update.go        # Update checker (GitHub Releases API + semver compare)
│   ├── link.go          # Resolução de wikilinks [[link]] (busca em cascata)
│   └── graph.go         # Fachada do grafo sobre o índice
├── assets/icons/         # Ícones da aplicação (PNG + SVG + .desktop)
├── frontend/
│   ├── index.html       # HTML principal (Wails entry point)
│   ├── package.json     # Dependências npm
│   ├── tsconfig.json    # Configuração TypeScript
│   ├── vite.config.ts   # Configuração Vite + Tailwind
│   ├── src/
│   │   ├── main.tsx     # Inicialização React
│   │   ├── App.tsx      # Componente raiz + init + toggle editor/grafo
│   │   ├── index.css    # Tokens (paleta + semântica), base e classes
│   │   ├── store/
│   │   │   └── useAppStore.ts  # Estado global (Zustand)
│   │   ├── components/
│   │   │   ├── Sidebar.tsx        # Sidebar + FileTree + SidebarActions
│   │   │   ├── Toolbar.tsx        # Breadcrumb, busca, olho, tema, painel, menu
│   │   │   ├── TabBar.tsx         # Abas abertas (ativa, dirty, erro, fechar)
│   │   │   ├── EditorContainer.tsx # Container editor (papel com placeholder)
│   │   │   ├── CodeMirrorEditor.tsx # View única do CodeMirror + tema
│   │   │   ├── GraphView.tsx       # Canvas/grafo de conexões (SVG + Canvas 2D)
│   │   │   ├── UpdateAlert.tsx     # Modal de update disponível
│   │   │   ├── ContextPanel.tsx   # Painel direito (outline, backlinks, conexões)
│   │   │   ├── SearchPalette.tsx  # Busca (Ctrl K)
│   │   │   ├── StatusBar.tsx      # Barra de status (save, contagens, zoom)
│   │   │   └── ui/
│   │   │       ├── Modal.tsx      # Modal (prompt, confirm, alert)
│   │   │       ├── Menu.tsx       # Popover de menu/contexto
│   │   │       └── Icon.tsx       # SVGs inline próprios (traço arredondado)
│   │   ├── hooks/
│   │   │   ├── useAutosave.ts       # Lógica de autosave (debounce 2s)
│   │   │   ├── useKeyboardShortcuts.ts # Atalhos de teclado
│   │   │   └── useZoom.ts          # Controle de zoom (font-size da raiz)
│   │   ├── styles/tokens.css        # Paleta + semântica + escala em rem
│   │   ├── lib/
│   │   │   ├── cm-theme.ts           # Temas CodeMirror (lê os tokens em runtime)
│   │   │   ├── editor-tabs.ts        # EditorState por aba + troca de view
│   │   │   ├── cm-live-preview.ts    # ViewPlugin de live preview inline
│   │   │   ├── live-preview.css      # CSS do live preview
│   │   │   ├── cm-wikilinks.ts       # ViewPlugin de wikilinks [[link]]
│   │   │   ├── wikilink.css          # CSS dos wikilinks
│   │   │   ├── cm-markdown-math.ts   # MarkdownConfig para $...$ e $$...$$
│   │   │   ├── cm-katex.ts           # Widget KaTeX para as fórmulas
│   │   │   ├── cm-table.ts           # Widget de tabela GFM
│   │   │   ├── table-preview.css     # CSS da tabela
│   │   │   ├── katex.css             # CSS da matemática
│   │   │   └── themes.ts             # Lista de temas do menu Aparência
│   │   └── types/
│   │       └── index.ts      # Tipos compartilhados
│   └── wailsjs/               # Bindings auto-gerados Wails (não modificar)
└── .github/workflows/
    └── release.yml            # CI/CD para releases
```

## Decisões Técnicas Importantes

### 1. Zoom pela fonte da raiz

O zoom altera `document.documentElement.style.fontSize` (16px × fator) em vez de
`body.style.zoom` — `zoom` multiplica unidades de viewport e estourava o layout
de `100vh`; com a fonte raiz, tudo que é `rem` escala e o palco não.
`document.body.style.zoom` não é mais usado (o snippet antigo ficou no histórico):

```typescript
export function zoomIn() {
  const next = Math.min(2, useAppStore.getState().zoomLevel + 0.05);
  useAppStore.getState().setZoomLevel(next);
  localStorage.setItem("carmem-zoom-level", String(next));
  document.documentElement.style.fontSize = `${16 * next}px`;
}
```

**Por quê?** `zoom` multiplica unidades de viewport e estourava o `100vh` da
casca; com a fonte raiz, tudo que é `rem` escala e o palco não. Funciona de 50%
a 200%.

### 2. Tema via CodeMirror Compartment

A troca de tema usa `Compartment.reconfigure()` em vez de destruir/recriar o editor:

```typescript
const themeCompartment = new Compartment();

// Na criação do editor:
themeCompartment.of(getTheme(theme))

// Na troca de tema:
cmView.dispatch({ effects: themeCompartment.reconfigure(getTheme(theme)) })
```

**Por quê?** Troca atômica de tema sem perder cursor, undo history ou causar flicker.
Elimina race conditions com `document.body.className`.

### 3. Autosave com Debounce

O sistema de autosave usa debounce de 2 segundos, gerenciado via hook `useAutosave.ts`:

```typescript
const AUTOSAVE_DELAY = 2000;

function debouncedSave() {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(performSave, AUTOSAVE_DELAY);
}
```

**Por quê?** Evita múltiplos salvamentos durante digitação contínua.

### 4. Estado Global com Zustand

Estado gerenciado em `store/useAppStore.ts` com Zustand:

```typescript
export const useAppStore = create<AppState>((set) => ({
    editor: null,
    currentFilePath: null,
    theme: "dark",
    showGraph: false,
    // ... ações ...
    setTheme: (theme) => set({ theme }),
    setShowGraph: (show) => set({ showGraph: show }),
}));
```

### 5. Fluxo de Dados

```
Usuário digita
    ↓
CodeMirror dispara 'docChanged'
    ↓
markUnsaved() → atualiza UI + debounce 2s
    ↓
performSave() → go.WriteFile() → atualiza status + invalida cache do grafo
    ↓
(em paralelo)
livePreviewPlugin → re-decora syntax tree → renderiza inline
wikiLinkPlugin → detecta [[...]] → decora como link clicável
```

### 6. Segurança de Path Traversal

Todas as operações de arquivo passam por `safePath()` que valida que o caminho está dentro de `rootPath`:

```go
func (s *FileService) safePath(path string) (string, error) {
    clean := filepath.Clean(path)
    if !strings.HasPrefix(clean, s.rootPath) {
        return "", errors.New("path traversal not allowed")
    }
    return clean, nil
}
```

### 7. Guarda de Fechamento

O backend emite `before-close` via Wails Runtime. O frontend intercepta `beforeunload` para alertar sobre alterações não salvas.

### 8. Live Preview Inline

Implementado via **ViewPlugin** do CodeMirror (`cm-live-preview.ts`) que percorre a syntax tree do `@lezer/markdown`:

- **`Decoration.line`** para elementos de bloco: headings, blockquote, code blocks, horizontal rules
- **`Decoration.mark`** para elementos inline: negrito, itálico, riscado, código inline, links, wikilinks
- **`Decoration.replace({})`** para esconder caracteres de formatação (`#`, `**`, `~~`, etc.)
- **`CodeInfo` handler**: texto de linguagem (`ts`, `js`, `python`) renderizado esmaecido

O plugin re-decora via `docChanged` ou `viewportChanged`, com `visibleRanges` para performance.

### 9. Wikilinks

ViewPlugin dedicado (`cm-wikilinks.ts`) com regex `\[\[([^\]]+)\]\]`:

- Decora matches como links clicáveis (accent, sublinhado pontilhado)
- Click handler: `go.ResolveLink(linkName, currentPath)` → busca em cascata
- Se não encontrado: modal de confirmação para criar o arquivo
- Backend: `services/link.go` — busca no dir atual → pais → árvore inteira

### 10. Canvas / Grafo

Componente `GraphView.tsx` renderizado no lugar do editor quando `showGraph = true`:

- **Índice**: `services/index.go` lê cada nota uma vez, guarda links
  direcionados, headings e contagens. `GraphService` e o painel de contexto
  consultam o índice; salvar texto sem mudar links não invalida o grafo.
- **Direção**: `GraphEdge` tem `source → target` e `count`; links recíprocos
  são duas arestas. O SVG usa marker de seta; o Canvas desenha triângulos.
- **Física**: `d3-force` — mola (rest 90, força 0.35), many-body (-320), colisão,
  gravidade 0.03. Assenta com ticks manuais antes do primeiro paint
- **Arrastar**: `fx/fy` + `alphaTarget(0.3)`, inércia do gesto ao soltar
- **Círculos de pasta**: tracejado por prefixo de caminho, aninhados
- **Renderização**: SVG para ≤800 nós; Canvas 2D acima disso (clique, sem arraste)
- **Interação**: pan, zoom (85/100/145), clique no nó abre; filtro por pasta;
  hover com legenda direcional
- **Teto**: 5.000 nós / 20.000 arestas; `truncated` + totais na resposta
- **Estados vazios**: 0 arquivos (mensagem + botão)

### 11. Update Checker

`services/update.go` — `GET api.github.com/repos/.../releases/latest`:

- `semver.Compare()` implementado na mão (sem dependência externa)
- `version == "dev"` → skip (ambiente de desenvolvimento)
- Resultado exibido via `UpdateAlert.tsx` (modal com changelog + link)
- Version embedding via `-ldflags "-X main.version=vX.X.X"`

### 12. CSS Token System

Temas definidos em `src/styles/tokens.css` em duas camadas — paleta por tema
(`[data-theme]`) e semântica (`--color-ground`, `--color-surface`, `--color-ink`,
`--color-hairline`, `--color-accent`, …). Componente nenhum usa cor literal, e
`src/lib/themes.ts` lista os temas para o menu Aparência.

A paleta de referência está no canvas do Doop (esmeralda, hairline de 1px).

### 13. Matemática `$...$` e `$$...$$`

**Inline (`$...$`):** `MarkdownConfig.parseInline` registra nó `InlineMath` na syntax tree do `@lezer/markdown`. O `cm-live-preview.ts` detecta via `tree.iterate()` e aplica `Decoration.mark({ class: "cm-live-math" })`. Funciona porque `parseInline` opera em uma linha — não precisa de APIs de lookahead (`lineAt`/`lineCount`) que não existem na API pública.

**Bloco (`$$...$$`):** `MarkdownConfig.parseBlock` não serve — `BlockContext` não
expõe `lineAt`/`lineCount`. O parser registra `MathBlock` por regex de linha, e o
`cm-katex.ts` troca o bloco pelo widget KaTeX.

O widget só existe no modo renderizado. No modo fonte a matemática aparece crua,
e no modo limpo tocar na fórmula revela o `$...$` para edição.

### 14. Abas com `EditorState` por path

Uma única `EditorView` é criada em `CodeMirrorEditor.tsx`. Cada aba guarda seu
`EditorState` em `editor-tabs.ts` — doc, seleção e undo history. Trocar de aba
é `view.setState(state)`, não destruir/recriar a view.

- Antes de trocar/fechar, a célula de tabela ativa é commitada.
- O tema é reaplicado no estado ao ativar a aba.
- Autosave é por path: timers e dirty por aba, fila global serializada.
- `saveNow()` salva todas as abas sujas; fechar aba suja salva só aquela aba.
- Renomear/mover/deletar e trocar cofre remapeiam/fecham as abas.
- A tab bar só aparece com 2+ abas e some no grafo.

### 15. Log local

`services/logger.go` grava erros em `~/.carmem/carmem.log`. O `App` expõe
`LogError(source, message)` ao frontend; o logger usa mutex, append com
permissão `0600` e rotação simples em 1 MB para `.1`. O conteúdo das notas não
entra no log.

No frontend, `lib/report-error.ts` centraliza `console.error`, `LogError` e o
banner (`useErrorStore`). Erros de ação usam `logError` quando já existe um
modal; o save em fluxos de fechar/trocar cofre usa `saveAll({ banner: false })`
para não duplicar a mensagem.

## Limitações Conhecidas

### Ícone no Linux

O ícone aparece na janela via PNG embedado no binário (gerado pelo Wails). Para aparecer no lançador, é necessário instalar o arquivo `.desktop` e copiar `icon.png` para `~/.local/share/icons/hicolor/256x256/apps/carmem.png`.

### WebKit no Linux

| Distro | Pacote |
|--------|--------|
| Ubuntu/Debian | `libwebkit2gtk-4.1-dev libgtk-3-dev build-essential pkg-config` |
| Fedora | `webkit2gtk4.1-devel gtk3-devel gcc-c++ pkgconf-pkg-config` |
| Arch | `webkit2gtk-4.1 gtk3 base-devel pkgconf` |

Build tag: `-tags webkit2_41` (GTK3 + libsoup3, API atual).

## Glossário

| Termo | Significado |
|--------|-------------|
| Compartment | Recurso do CodeMirror para reconfigurar extensões dinamicamente |
| Debounce | Técnica para atrasar execução até após período de inatividade |
| Bindings | Funções Go disponíveis no JavaScript |
| WebView | Componente que renderiza HTML/JS no desktop |
| Zustand | Biblioteca de estado global para React (mínima, ~1KB) |
| Path Traversal | Ataque que tenta acessar arquivos fora do diretório permitido |
| Wikilink | Sintaxe `[[link]]` para conectar notas entre si |
| Tokens | Duas camadas: paleta por tema e semântica (`--color-surface`, `--color-accent`…), em `styles/tokens.css` |
