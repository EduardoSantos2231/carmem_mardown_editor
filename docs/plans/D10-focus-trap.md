# D10 — Focus trap

Status: review
Owner/sessão: Frontend Developer (OpenCode)
Branch: `feat/d10-focus-trap`
Base: `main`
Depende de: D19
Grupo: Wave 1
Arquivos owned: `frontend/src/components/ui/Modal.tsx`,
`frontend/src/components/UpdateAlert.tsx`,
`frontend/src/components/ui/Modal.test.tsx`,
`frontend/src/hooks/useFocusTrap.ts` (novo),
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

## Decisões aprovadas (11 dez 2026)

- Confirmação perigosa abre com foco em Cancelar; as demais focam Confirmar.
- `UpdateAlert` abre com foco em Depois; Enter não abre o download.
- Esc e clique no scrim cancelam (chamam `onCancel`).
- Pilha de modais: só o topo responde; origem removida cai em `body`.
- Menu e paleta não são modais; não entram no trap.
- O caminho de destino da nota continua vindo do `hint` já passado pela Sidebar;
  o `GraphView` fica fora deste escopo (D4).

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

- [x] Tab não sai do modal;
- [x] Esc restaura foco correto;
- [x] Enter não reaciona fundo;
- [x] UpdateAlert acessível;
- [x] sem regressão nos prompts/confirm;
- [x] suíte e Wails verdes.

## Resultado da implementação

- `useFocusTrap` compartilhado: captura a origem, pilha de traps, Tab/Shift+Tab,
  Esc, restauração e fallback `body`.
- `Modal`: foco inicial por modo (perigo → Cancelar), `aria-labelledby`,
  Esc/scrim cancelam, Enter local.
- `UpdateAlert`: `role="dialog"`, `aria-modal`, `aria-labelledby`, foco em
  Depois e Esc.
- 75 testes unitários frontend (16 arquivos) e 41 E2E Chromium verdes;
  lint, typecheck, build, Go e Wails verdes.
- E2E novo: `frontend/e2e/d10-focus-trap.spec.ts`.
- Fora: `GraphView`/caminho de destino (D4) e E2E de UpdateAlert (fake sem
  atualização).

## Riscos

- múltiplos modais; foco no topo;
- elemento de origem removido; fallback body;
- Menu não é modal; não prender desnecessariamente.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
