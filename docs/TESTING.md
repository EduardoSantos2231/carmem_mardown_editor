# Testes do Carmem

Objetivo: não perder dados, não travar, não sobrescrever edição externa e não
mentir sobre o que salvou.

Gate de entrega: [`plans/README.md`](plans/README.md).
Contrato de agentes: [`../AGENTS.md`](../AGENTS.md).

## Comandos

```bash
# Backend
gofmt -l .
golangci-lint run
go vet ./...
go test -race ./...

# Fuzz e benchmarks (backend)
go test ./services -run '^Fuzz'                    # seeds; roda no PR
go test ./services -run '^$' -fuzz='^FuzzSafePath$' -fuzztime=30s
go test ./services -run '^$' -bench . -benchmem    # baseline local
CARMEM_BENCH_BUDGET=1 go test ./services -run Budget -v

# Frontend
cd frontend
npm run lint
npm run typecheck
npm test
npm run test:e2e       # Chromium
npm run test:e2e:all   # Chromium + WebKit, CI
npm run build

# App empacotado
cd ..
wails build -tags webkit2_41
```

Snapshot em 2026-12-12: 103 unitários frontend e 59 E2E Chromium; suíte Go verde; lint Go/frontend limpo; fuzz seeds e budgets verdes.

Versões do lint: `golangci-lint` v2.15.0 (`golangci-lint-action@v9`);
ESLint 9.39.5, `typescript-eslint` 8.75.0, `react-hooks` 5.2.0 e `jsx-a11y`
6.10.2. ESLint 9 fica pinado enquanto `jsx-a11y` não declarar suporte a 10.

## Camadas

| Camada | Ferramenta | Cobertura atual |
|---|---|---|
| Go | `testing`, `-race` | arquivos, paths, atomic, config, índice, links, log, app |
| Fuzz Go | `testing.F` | `safePath`/`validNotePath` confinados, resolução de links |
| Bench Go | `testing.B` + budget | árvore 2k, grafo 2k; índice 200 como baseline |
| Unit frontend | Vitest | abas, autosave, paths, note-name, graph edges, frontmatter, erros |
| Componente | RTL + jsdom | Modal, palette, sidebar, status, tabs, banner, boundary |
| E2E | Playwright Chromium | editor, abas, wikilinks, tabela, frontmatter, save, tema/zoom, sidebar |
| Manual nativo | Wails | diálogos do SO, quit, update, drop nativo quando existir |

CodeMirror depende de layout real; fluxos do editor vão para Playwright.
O WebKit do Playwright **não é** o WebKitGTK do Wails: integração nativa continua
manual.

## API isolada

Todo backend passa por `frontend/src/lib/api.ts`. Componentes não importam
`wailsjs`; o CI falha se isso acontecer.

- Vitest: `src/test/api.mock.ts`.
- E2E: `src/test/api.fake.ts` + `VITE_E2E=1`.
- `src/test/fakeVault.ts`: cofre em memória, erros injetáveis.
- Cada teste reseta store, abas, timers, erros e API.

## Cobertura atual

### Go

- `safePath`: traversal, symlink, raiz ausente.
- criar/renomear/mover/deletar sem sobrescrever.
- escrita atômica e config atômica com falha de rename.
- índice: links direcionados, aliases/âncoras, ignores, rebuild concorrente,
  erro de raiz, truncamento.
- rename de referências: âncora, alias, `.md`, código, `$`, erro de escrita.
- logger: rotação, permissão, UTF-8, concorrência.
- config/cofre concorrentes, fechamento e `LogError`.
- watcher: polling/hash, escrita própria, rename atômico, create/delete, ignores,
  raiz symlink e 10k.
- escrita guardada por conteúdo esperado; UTF-8 inválido, CRLF/BOM, Obsidian
  sem reescrita e `FileExists` confinado.
- lixeira: mover/restaurar nota e pasta, colisão de nome, pasta-pai ausente,
  metadata corrompida, cofre diferente, limpeza por idade/tamanho e cópia entre
  volumes.
- histórico: snapshot/list/read, dedupe, retenção por contagem e bytes, limpeza
  por idade/tamanho, corrupção e path fora do cofre.
- fuzz: caminho confinado (`safePath`, `validNotePath`) e resolução de links.
- bench: árvore 2k e grafo 2k; índice existente como baseline.

### Frontend

- abas, remap de path, fechamento, seleção.
- autosave por path, falha, retry, close guard.
- conflito externo: baseline na abertura, guarda de save, reload, keep e banner;
  arquivo ilegível permite sobrescrita explícita.
- note-name, graph edges, frontmatter (range/parsing), error store, banner, boundary.
- ContextPanel, SearchPalette, Sidebar, StatusBar, TabBar, Modal.
- RecoveryDialog: lixeira, conflito de nome, prévia/restauração de versão,
  vazio, erro/retry e foco/Esc.
- Modal/UpdateAlert: focus trap, Tab/Shift+Tab, Esc, restauração e stacking.
- Focus mode: botão/atalho, `data-focus-mode`, persistência de foco/meta,
  typewriter e contagem no StatusBar.

### E2E Chromium

- abrir/editar/autosave e trocar abas;
- abrir/criar nota, palette, wikilink;
- renomear e autosave no path novo;
- excluir por sidebar/toolbar;
- falha de save mantém buffer/banner;
- fechar tabela ativa;
- abrir cofre, grafo com setas/hover, retry do grafo;
- frontmatter: cartão, fences escondidas, revelação no cursor, source mode,
  caret seguro;
- conflito externo: buffer sujo bloqueia save, recarregar, manter e diferenças;
  buffer limpo recarrega; célula de tabela ativa é commitada antes do evento;
- modal: focus trap, Esc restaura o gatilho e Enter não reaciona o fundo;
- zoom, sidebar minimizada, layout fluido;
- falhas de árvore/abrir/duplicar/excluir;
- D10: foco preso no prompt, Esc restaura o gatilho e confirm perigoso não exclui.
- D2: excluir/restaurar nota e pasta, conflito de nome, A07 após o debounce,
  restauração de versão com a nota aberta e fechada, guarda de save e
  erro/retry da lixeira.
- D7: entrar/sair do foco restaurando o layout, Esc em overlays, typewriter,
  contagem, meta editável e persistência; autosave segue funcionando.

## Alvos por entrega

Não tratar como cobertura atual.

| Entrega | Alvos novos |
|---|---|
| D3 | busca full-text/acento/snippet, backlinks contexto, links quebrados, bench 10k |
| D4 | LOD/overview/worker, filtros, caminho entre notas |
| D5 | copiar link/caminho, mover nota e remap de aba |
| D6 | recentes, criar cofre, cofre ausente |
| D8 | export HTML/PDF, nome/path e conteúdo essencial |
| D9 | modo leitura, tipografia, entrada/saída |
| D11 | catálogo de atalhos e papel do Ctrl P |
| D16 | single instance, abrir com, tray/hotkey, teste manual por SO |

## Cenários adversos alvo

P0 = perda de dados/bloqueio; P1 = corrupção/UX grave; P2 = escala/polimento.
A01–A05, A07, B10 e C05/C06 já têm cobertura; os demais são alvos.

| ID | Cenário | Nível | P |
|---|---|---|---|
| A01 | Save falha; buffer intacto e banner | Go + E2E | P0 |
| A02 | Fechar durante save | Go + E2E | P0 |
| A03 | Célula de tabela ativa ao fechar | E2E | P0 |
| A04/A05 | Edição externa limpa/suja; conflito | Go + E2E | P0 |
| A06 | Rename/move com buffer sujo | Go + E2E | P0 |
| A07 | Excluir nota aberta e não recriar | E2E | P0 |
| A10 | Crash no meio da escrita | Go | P0 |
| B01/B02 | Cofre ausente, symlink e escape | Go + E2E | P0 |
| B03 | `../` e caminho absoluto | fuzz | P0 |
| B05/B06 | Unicode, nomes reservados, duplicados | Go + E2E | P1 |
| B08/B09 | 10k notas; `.git`/`node_modules` | Go + E2E | P1 |
| B10 | CRLF, BOM, UTF-8 inválido | Go | P1 |
| C01 | Documento 1MB/10k linhas | E2E | P1 |
| C05/C06 | Focus trap, zoom 50–200 | Componente + E2E | P1 |
| D01/D02 | Busca por acento/case; índice velho | Unit + E2E | P1 |
| F01 | Watcher durante save | Go | P0 |
| H01/H02 | Markdown malicioso, path de anexo | Go/unit | P0/P1 |

## Fuzz e benchmarks

- `FuzzSafePath`: caminho aceito por `safePath` não escapa da raiz real.
- `FuzzValidNotePath`: nome aceito por `CreateFile` não escapa da raiz ao ser
  unido ao diretório pai (B03).
- `FuzzResolveLink`: resolução devolve vazio ou arquivo `.md` existente, de
  forma determinística, com alias/âncora/absoluto/traversal.
- Seeds rodam em todo `go test` e no PR; nightly roda 5 min por alvo.
- Budgets (`CARMEM_BENCH_BUDGET=1`) rodam só no nightly: `GetFileTree` com 2k
  notas e `GraphData` com 2k notas/4k arestas, teto de 500 ms cada. É alerta
  grosseiro de regressão, não benchmark de precisão.
- Baseline local em 2026-12-11 (Ryzen 7 5700U):

| Bench | Cenário | tempo/op | B/op | allocs/op |
|---|---|---|---|---|
| `BenchmarkFileTree` | 2k notas em 100 pastas | ~1,8 ms | ~887 KB | 7.920 |
| `BenchmarkGraphData` | 2k notas, 4k arestas | ~1,8 ms | ~312 KB | 8 |
| `BenchmarkVaultIndexBuild` | 200 notas (existente) | ~5,0 ms | ~1,14 MB | 12.079 |
| `BenchmarkVaultIndexUpdateFile` | save em 200 notas (existente) | ~0,35 ms | ~218 KB | 2.486 |

- Subir um budget exige medir antes/depois e justificar; não ajustar para
  esconder regressão.

## Como testar um bug

1. Reproduza no nível mais baixo possível.
2. Veja falhar pelo motivo certo.
3. Corrija.
4. Veja passar.
5. Adicione E2E se for fluxo crítico.
6. Nomeie com o ID (`A01`, `B05`) quando aplicável.

Sem correção sem teste, exceto docs/typo.

## CI atual

- Go Linux: `gofmt`, `golangci-lint`, `vet`, seeds de fuzz e `test -race`.
- Go Windows: suíte completa com `-race` (cgo/mingw do runner) e assets stub.
- Frontend: lint, typecheck, unit e build.
- E2E: Chromium + WebKit; browsers com cache por `package-lock.json`; trace em
  falha, sem screenshot.
- Nightly (03:17 UTC): fuzz de 5 min por alvo e benchmarks com budget; baseline
  reportado no log.
- Sem rede; update checker mockado.
- Visual regression fica fora.

Teste flaky é bug; não esconder com retry.

## Manual nativo

Antes de release, em Linux e Windows:

- primeiro run, cofre vazio, criar nota;
- abrir/trocar cofre;
- editar, autosave, fechar/reabrir;
- fechar com save pendente e falha;
- diálogos do SO e drop nativo quando existir;
- update online/offline;
- tema, zoom, janela pequena, grafo;
- ícone e log.

## Review checklist

- [ ] O teste falha se o comportamento quebrar?
- [ ] Testa comportamento, não implementação?
- [ ] Cobre erro, não só caminho feliz?
- [ ] Sem sleep; usa `waitFor`/fake timers?
- [ ] Determinístico e sem rede?
- [ ] Queries acessíveis?
- [ ] Cleanup de temp dir/listeners?
- [ ] Tempo de CI aceitável?
- [ ] Lint Go/frontend sem achados?
