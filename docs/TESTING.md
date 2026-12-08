# Testes do Carmem

Objetivo: provar que o app não perde dados, não trava, não sobrescreve edição
externa e não mente sobre o que salvou.

Gate completo de entrega: [`plans/README.md`](plans/README.md).
Instruções para agentes: [`../AGENTS.md`](../AGENTS.md).

## Comandos

```bash
# Backend
gofmt -l .
go vet ./...
go test -race ./...

# Frontend
cd frontend
npm run typecheck
npm test
npm run test:e2e       # Chromium
npm run test:e2e:all   # Chromium + WebKit, CI
npm run build

# App empacotado
cd ..
wails build -tags webkit2_41
```

Snapshot em 2026-12-08: 49 testes unitários e 32 E2E Chromium.

## Camadas

| Camada | Ferramenta | Cobre |
|---|---|---|
| Go | `testing`, `-race`, `-fuzz`, `testing.B` | arquivos, paths, índice, links, log, config |
| Unit frontend | Vitest | paths, abas, fila de autosave, store, helpers |
| Componente | RTL + jsdom | modal, palette, sidebar, status, banner, boundary |
| E2E | Playwright Chromium/WebKit | digitação, abas, wikilinks, tabela, save, conflito, tema/zoom |
| Manual nativo | Wails | diálogos do SO, drop, quit, update, single instance |

CodeMirror depende de layout real: jsdom não mede; fluxos do editor vão para
Playwright.

## Regra de ouro: API isolada

Todo acesso ao backend passa por `frontend/src/lib/api.ts`. Componentes e hooks
não importam `wailsjs` diretamente. O CI falha se isso acontecer.

- Vitest usa `src/test/api.mock.ts`.
- E2E usa `src/test/api.fake.ts` com `VITE_E2E=1`.
- `src/test/fakeVault.ts` é o cofre em memória, com erros injetáveis.
- Cada teste reseta store, timers, abas, erros e API.

## O que testar

### Go

- CRUD, path traversal, symlink, nomes inválidos, permissões.
- Escrita atômica e config atômica.
- Índice, links, headings, stats, rebuild concorrente, ignores.
- Watcher: evento externo, escrita própria, loop, conflito.
- Lixeira/histórico: retenção, colisão, restore.
- Log: rotação, permissão, concorrência, UTF-8.

### Frontend

- Remap de path em rename/move.
- Estado de abas e autosave por path.
- Busca, snippets, ranking, headings e backlinks.
- Banner, boundary, modal, foco, atalhos.
- Grafo: retry, resposta antiga, filtro, dados vazios.

### E2E crítico

- criar pasta/nota, digitar, autosave, fechar;
- abrir, editar, trocar aba, voltar, undo;
- rename/move e links;
- delete e restaurar;
- falha de save, troca/fechamento bloqueado, retry;
- edição externa e conflito;
- tema, zoom 50/200, sidebar/painel, janela pequena;
- fluxo de teclado;
- grafo 0/1/vários nós.

## Cenários adversos prioritários

P0 = perda de dados/bloqueio; P1 = corrupção/UX grave; P2 = escala/polimento.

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

Fixtures desejadas: `vault-small`, `vault-obsidian`, `vault-large`,
`malformed`, `fault` (escritor/erro injetável).

## Como testar um bug

1. Reproduza no nível mais baixo possível.
2. Veja falhar pelo motivo certo.
3. Corrija.
4. Veja passar.
5. Adicione E2E se for fluxo crítico.
6. Nomeie o teste com o ID (`A01`, `B05`) quando aplicável.

Sem correção sem teste, exceto docs/typo.

## CI

- Go Linux + Windows: `gofmt`, `vet`, `test -race`.
- Frontend: `npm ci`, typecheck, unit, build.
- E2E: Chromium + WebKit; trace/screenshot em falha.
- Bench/fuzz: PR curto, nightly maior (D12).
- Sem rede; update checker mockado.
- Teste flaky é bug; não esconder com retry.

## Manual nativo

Antes de release, em Linux e Windows:

- primeiro run, cofre vazio, criar nota;
- abrir/trocar cofre;
- editar, autosave, fechar/reabrir;
- fechar com save pendente e falha;
- drag/drop e clipboard;
- diálogos do SO;
- update online/offline;
- tema, zoom, janela pequena, grafo;
- ícone, About e log.

## Review checklist

- [ ] O teste falha se o comportamento quebrar?
- [ ] Testa comportamento, não implementação?
- [ ] Cobre erro, não só o caminho feliz?
- [ ] Sem sleep; usa `waitFor`/fake timers?
- [ ] Determinístico e sem rede?
- [ ] Queries acessíveis?
- [ ] Cleanup de temp dir/listeners?
- [ ] Tempo de CI aceitável?
