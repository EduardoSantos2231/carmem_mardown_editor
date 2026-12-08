# D6 — Cofre completo

Status: planned
Owner/sessão: —
Branch: `feat/d6-vault-picker`
Base: `main`
Depende de: D3, D5
Grupo: Wave 4
Arquivos owned: `app.go`, `services/config.go`, `frontend/src/lib/api.ts`,
`frontend/wailsjs/**`, `frontend/src/components/Sidebar.tsx` (menu de cofre),
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`, `services/config_recent_test.go` (novo),
`frontend/e2e/d6-vault.spec.ts` (novo), `frontend/src/components/Sidebar.test.tsx`.
`ui/Menu.tsx` é D5-owned; usar read-only.

## Objetivo

Trocar de cofre rapidamente e criar um cofre novo sem sair do app.

## Escopo

- W2-01 recentes:
  - lista persistida no config;
  - abrir recente com validação;
  - remover inexistente sem travar.
- criar cofre:
  - escolher pasta pai + nome;
  - criar pasta, validar, persistir e trocar;
  - erro claro em conflito/permissão.
- recentes no menu de cofre e/ou boas-vindas.

## Fora de escopo

- sync/cloud;
- múltiplos cofres abertos;
- migração de conteúdo.

## Sequência interna

1. Modelo de recentes no config + teste de migração.
2. UI de recentes/abrir.
3. Criar cofre + validação.
4. Testes de cofre ausente/permissão.

## Testes

- Go: config antigo/novo, lista, path inválido, criar/rollback.
- E2E: abrir recente, criar cofre, falha de save antes de trocar.
- Manual: diálogo nativo e persistência após restart.

## Aceite

- [ ] recentes persistem e abrem;
- [ ] recente inexistente é removido com mensagem;
- [ ] criar cofre abre vazio e grava config;
- [ ] troca não perde nota suja;
- [ ] suíte e Wails verdes.

## Riscos

- config concorrente; usar config lock existente;
- cofre novo sem permissão; validar antes de trocar;
- path duplicado; mensagem clara.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
