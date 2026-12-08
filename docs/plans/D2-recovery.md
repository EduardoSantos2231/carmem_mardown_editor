# D2 — Recuperação

Status: planned
Owner/sessão: —
Branch: `feat/d2-recovery`
Base: `main`
Depende de: D1
Grupo: Wave 2
Arquivos owned: `services/trash.go` (novo), `services/history.go` (novo),
`services/file.go`, `app.go`, `frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
`frontend/src/components/Sidebar.tsx`, `frontend/src/components/ui/Menu.tsx`,
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`, `services/trash_test.go` (novo),
`services/history_test.go` (novo), `frontend/e2e/d2-recovery.spec.ts` (novo),
`frontend/src/components/Sidebar.test.tsx`.

## Objetivo

Excluir sem medo e recuperar uma versão anterior sem sair do app.

## Escopo

- lixeira local em `~/.carmem/trash` ou pasta configurável;
- excluir move para lixeira com metadata (path original, data, id);
- restaurar com resolução de conflito de nome;
- histórico por nota, snapshot no save com retenção limitada;
- listar, visualizar e restaurar versões;
- limpeza por idade/tamanho;
- paths de lixeira/histórico fora do índice e da árvore.

## Fora de escopo

- sync de lixeira/histórico;
- diff visual completo;
- histórico global de cofre.

## Sequência interna

1. Formato e serviço de lixeira.
2. Delete/restore + testes de colisão.
3. Snapshot/retention do histórico.
4. UI de listar/restaurar.
5. Testes e limpeza.

## Decisões abertas

- lixeira por cofre ou global? Preferir por cofre identificado.
- retenção: N versões ou bytes? Começar por ambos com teto.
- snapshot no autosave ou no save confirmado? Evitar spam.

## Testes

- Go: delete/restore, nome duplicado, pasta, path removido, retenção, corrupção.
- E2E: excluir nota aberta, restaurar, abrir; restaurar versão; conflito de nome;
  provar que a nota excluída não é recriada após o debounce do autosave (A07).
- Manual: excluir pasta, restaurar, conferir árvore/índice.

## Aceite

- [ ] excluir não apaga definitivamente no primeiro clique;
- [ ] restaurar devolve path e conteúdo;
- [ ] colisão pede decisão, não sobrescreve;
- [ ] retenção não cresce sem limite;
- [ ] excluir/restaurar não recria abas fantasmas nem recria o arquivo após o
  debounce;
- [ ] suíte e Wails verdes.

## Riscos

- disco crescendo; teto e limpeza;
- lixeira dentro do cofre; ignorar no índice;
- restauração ambígua; confirmação explícita.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
