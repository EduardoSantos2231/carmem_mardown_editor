# D10 — Focus trap

Status: planned
Owner/sessão: —
Branch: `feat/d10-focus-trap`
Base: `main`
Depende de: D19
Grupo: Wave 1
Arquivos owned: `frontend/src/components/ui/Modal.tsx`,
`frontend/src/components/UpdateAlert.tsx`,
`frontend/src/components/ui/Modal.test.tsx`,
`frontend/e2e/d10-focus-trap.spec.ts` (novo).

## Objetivo

Fechar o modal sem deixar o foco escapar ou reacionar o fundo.

## Escopo

- W1-04:
  - foco inicial no campo/botão principal;
  - Tab/Shift-Tab presos no modal;
  - Esc fecha/cancela;
  - foco volta ao elemento que abriu;
  - Enter não dispara ação do fundo;
  - `UpdateAlert` recebe role/Esc/focus trap.

## Fora de escopo

- refactor do sistema de modal;
- toasts.

## Sequência interna

1. Focus trap do Modal.
2. UpdateAlert/Esc.
3. Testes de teclado.

## Testes

- Componente: tab cycling, Esc, restore focus, Enter, alert/dialog.
- E2E: abrir/fechar modal com teclado; fundo não reage.
- A11y: role, aria-modal, labels.

## Aceite

- [ ] Tab não sai do modal;
- [ ] Esc restaura foco correto;
- [ ] Enter não reaciona fundo;
- [ ] UpdateAlert acessível;
- [ ] sem regressão nos prompts/confirm;
- [ ] suíte e Wails verdes.

## Riscos

- múltiplos modais; foco no topo;
- elemento de origem removido; fallback body;
- Menu não é modal; não prender desnecessariamente.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
