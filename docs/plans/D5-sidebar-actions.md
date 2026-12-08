# D5 — Ações da sidebar

Status: planned
Owner/sessão: —
Branch: `feat/d5-sidebar-actions`
Base: `main`
Depende de: D2
Grupo: Wave 3
Arquivos owned: `frontend/src/components/Sidebar.tsx`,
`frontend/src/components/ui/Menu.tsx`, `docs/FUNCIONALIDADES.md`,
`frontend/e2e/d5-sidebar.spec.ts` (novo),
`frontend/src/components/Sidebar.d5.test.tsx` (novo).

## Objetivo

Completar as ações do menu de contexto da nota.

## Escopo

- W1-02 copiar wikilink e caminho;
- W1-03 “Mover para…” com seletor de pasta;
- feedback de sucesso/erro;
- atualizar tabs/selected/árvore após mover;
- atalho de copiar link quando fizer sentido.

## Fora de escopo

- drag/drop (já existe);
- mover em massa;
- mover por teclado além do menu.

## Sequência interna

1. Copiar link/caminho + clipboard.
2. Seletor de pasta e MoveFile.
3. Remap de abas/seleção e erro.
4. Testes E2E/componente.

## Testes

- Componente: menu mostra ações, clipboard chamado.
- E2E: copiar link, mover nota aberta e preservar aba/autosave, destino ocupado.
- Manual: cofre com pastas aninhadas.

## Aceite

- [ ] copiar link gera `[[Nota]]`/caminho correto;
- [ ] mover para pasta atualiza path e aba;
- [ ] não sobrescreve destino;
- [ ] erro visível e log;
- [ ] suíte e Wails verdes.

## Riscos

- path remap após mover; usar `renameTabsUnder`;
- autosave no path antigo; salvar antes e remapear;
- conflito de nome; bloquear com mensagem.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
