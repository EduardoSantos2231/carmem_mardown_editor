# Testes do frontend

Este diretório usa três camadas:

| Camada | Ferramenta | O que cobre |
|---|---|---|
| Unit/componente | Vitest + Testing Library + jsdom | modais, palette, sidebar, status, autosave, lógica pura |
| Editor/fluxo real | Playwright (Chromium + WebKit) | digitação, wikilinks, tabelas, tema, save |
| Backend | Go `testing` | arquivos, paths, índice, watcher, links |

## Como rodar

```bash
cd frontend
npm test              # unit/componente
npm run test:watch    # modo watch
npm run test:coverage # cobertura
npm run test:e2e      # E2E no Chromium (local)
npm run test:e2e:all  # E2E em Chromium + WebKit (CI)
```

No Linux, o WebKit do Playwright precisa de dependências do sistema:

```bash
sudo npx playwright install-deps webkit
```

Sem isso, rode só o Chromium localmente; o CI cobre os dois.

## Regra de ouro: nada importa `wailsjs` direto

Todo acesso ao backend passa por [`src/lib/api.ts`](src/lib/api.ts). Isso permite:

- trocar a fachada pelo cofre falso em teste;
- trocar por [`src/test/api.fake.ts`](src/test/api.fake.ts) no E2E (`VITE_E2E=1`);
- manter os bindings gerados isolados em um arquivo.

O CI falha se `wailsjs` aparecer fora de `src/lib/api.ts`.

## Cofre falso

[`src/test/fakeVault.ts`](src/test/fakeVault.ts) é um backend em memória com:

- árvore e arquivos iniciais;
- escrita/leitura/rename/move/delete;
- links e grafo simplificados;
- erros injetáveis (`failWriteError`, `failReadError`, etc.);
- hook de browser em `window.__carmemTest`.

Cada teste zera o cofre e o store em `src/test/setup.ts`.

## Como adicionar um teste

1. Se for bug, escreva o teste que falha pelo motivo certo.
2. Prefira o nível mais baixo possível: unit/Go antes de E2E.
3. Para UI, use queries acessíveis (`getByRole`, `getByLabelText`).
4. Para editor, use Playwright: jsdom não mede layout do CodeMirror.
5. Se o fluxo for crítico, adicione também um E2E.
6. Nome do teste deve citar o cenário (`A01`, `B05`) quando ligado à matriz.

## E2E

Os testes ficam em [`e2e/`](e2e/). O Playwright sobe o Vite com `VITE_E2E=1`; o alias em `vite.config.ts` troca o backend real pelo falso.

O WebKit do Playwright não é o WebKitGTK do Wails. A integração nativa (diálogo de pasta, drop do SO, quit, single instance) continua com smoke manual curto.
