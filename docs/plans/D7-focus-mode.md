# D7 — Focus mode

Status: review
Owner/sessão: sessão D7
Branch: `feat/d7-focus-mode`
Base: `main`
Depende de: D1
Grupo: Wave 2
Arquivos owned: `frontend/src/components/EditorContainer.tsx`,
`frontend/src/components/CodeMirrorEditor.tsx`,
`frontend/src/components/Toolbar.tsx`, `frontend/src/components/StatusBar.tsx`,
`frontend/src/store/useAppStore.ts`, `frontend/src/index.css`,
`frontend/e2e/d7-focus.spec.ts` (novo),
`frontend/src/components/StatusBar.test.tsx`.

## Objetivo

Criar um modo de escrita silencioso com metas e estatísticas básicas.

## Escopo

- W3-02:
  - focus mode esconde sidebar, painel e tab bar via `data-focus-mode` no root,
  setado pela Toolbar e estilizado em `index.css` (sem editar App/TabBar);
  - typewriter mantém a linha do cursor centralizada;
  - meta de palavras/sessão;
  - contagem de palavras/caracteres e tempo de sessão;
  - sair com Esc/atalho explícito.
- persistir preferência de UI;
- nenhum impacto no autosave/histórico.

## Fora de escopo

- IA, export, temas novos;
- metas por projeto/cofre;
- estatísticas históricas em banco.

## Decisões

- meta = total de palavras da nota, padrão 500, editável no menu da Toolbar;
- tempo de sessão começa ao entrar no foco e zera ao sair;
- preferências persistidas: foco ativo e meta;
- typewriter sempre ativo no foco.

## Sequência interna

1. Layout/focus mode e persistência.
2. Typewriter.
3. Contagem/metas/sessão.
4. Testes e regressão de autosave.

## Testes

- Componente: botão/atalho, classes, persistência.
- E2E: entrar/sair, digitar, typewriter, contagem, sidebar/painel não voltam
  errados, autosave continua.
- Manual: janela pequena e zoom alto.

## Aceite

- [ ] focus mode não perde editor/aba;
- [ ] typewriter não quebra seleção/IME;
- [ ] contagem corresponde ao documento;
- [ ] sair restaura layout anterior;
- [ ] autosave/undo intactos;
- [ ] suíte e Wails verdes.

## Riscos

- esconder chrome sem prender o usuário; Esc e botão visível;
- typewriter brigar com scroll do CodeMirror; testar;
- contagem em notas grandes; debounce.

Revisão: APPROVED em 2026-12-12 (subagente limpo, read-only); merge local
aguardando a D2 pela ordem da Wave 2. Gate em [`README.md`](README.md).
