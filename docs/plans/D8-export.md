# D8 — Export

Status: planned
Owner/sessão: —
Branch: `feat/d8-export`
Base: `main`
Depende de: D4, D7
Grupo: Wave 6
Arquivos owned: `services/export.go` (novo), `services/export_test.go` (novo),
`app.go`, `frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
`frontend/src/components/Toolbar.tsx` (menu de exportação),
`frontend/src/lib/export.ts` (novo), `frontend/src/lib/export.css` (novo),
`frontend/e2e/d8-export.spec.ts` (novo),
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`. `ui/Menu.tsx` é D5-owned; usar read-only.

## Objetivo

Exportar a nota mantendo o visual do app, começando por HTML e depois PDF.

## Escopo

- W3-04:
  - HTML standalone com tema/tokens, código, tabelas, math e links;
  - PDF via print/engine disponível, sem dependência nova sem aprovação;
  - exportar nota atual e/ou cofre? Começar pela nota;
  - arquivo de saída com nome seguro;
  - aviso de recursos não suportados (imagens futuras).
- UI no menu de exportação.

## Fora de escopo

- export de cofre inteiro;
- site estático;
- PDF perfeito em todas as plataformas.

## Sequência interna

1. HTML standalone e sanitização.
2. PDF pela engine disponível.
3. UI/menu e nome de arquivo.
4. Testes e smoke.

## Testes

- Go/unit: nome, path, HTML gerado, sanitização.
- E2E: exportar HTML, abrir arquivo, conteúdo/estilo essencial.
- Manual: PDF no Linux/Windows.

## Aceite

- [ ] HTML abre offline com conteúdo e design;
- [ ] código/tabela/math/links preservados;
- [ ] nome/path não escapam do destino;
- [ ] erro visível e log;
- [ ] sem dependência nova sem aval;
- [ ] suíte e Wails verdes.

## Riscos

- fontes e CSS no HTML standalone; embutir o necessário;
- PDF varia por WebView; documentar limitação;
- links locais; converter para âncoras/arquivo.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
