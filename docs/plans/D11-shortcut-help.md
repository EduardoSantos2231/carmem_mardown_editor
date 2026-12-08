# D11 — Ajuda de atalhos

Status: planned
Owner/sessão: —
Branch: `feat/d11-shortcut-help`
Base: `main`
Depende de: D6, D9
Grupo: Wave 8
Arquivos owned: `frontend/src/hooks/useKeyboardShortcuts.ts`,
`frontend/src/components/Toolbar.tsx`, `frontend/src/components/ui/Menu.tsx`,
`frontend/src/components/ShortcutHelp.tsx` (novo),
`frontend/src/components/ShortcutHelp.test.tsx` (novo),
`frontend/e2e/d11-shortcuts.spec.ts` (novo), `docs/FUNCIONALIDADES.md`.

## Objetivo

Tornar os atalhos descobríveis e deixar claro o papel do `Ctrl P`.

## Escopo

- W1-06:
  - modal/ajuda de atalhos acessível;
  - lista por contexto: global, editor, abas, tabela;
  - `Ctrl P` documentado como alternar marcação/renderizado;
  - evitar conflito com busca (`Ctrl K`);
  - link para ajuda no menu.
- Ajuda em português, sem inventar atalhos não implementados.

## Fora de escopo

- command palette (W3-01);
- remapeamento de atalhos.

## Sequência interna

1. Catálogo de atalhos reais.
2. Modal de ajuda.
3. Ctrl P na docs.
4. Testes.

## Testes

- Componente: abre/fecha, foco/Esc, conteúdo essencial.
- E2E: abrir ajuda, `Ctrl P`, busca, abas.
- Docs: tabela de atalhos atualizada.

## Aceite

- [ ] ajuda lista só atalhos reais;
- [ ] `Ctrl P` funciona e está descrito;
- [ ] Esc/foco corretos;
- [ ] sem capturar teclas dentro de input/modal;
- [ ] suíte e Wails verdes.

## Riscos

- conflito de teclado; centralizar no hook;
- ajuda desatualizada; derivar de fonte única se possível.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
