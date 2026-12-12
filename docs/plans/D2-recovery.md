# D2 — Recuperação

Status: review
Owner/sessão: sessão D2
Branch: `feat/d2-recovery`
Base: `main`
Depende de: D1
Grupo: Wave 2
Arquivos owned: `services/trash.go` (novo), `services/history.go` (novo),
`services/file.go`, `app.go`, `app_recovery_test.go` (novo),
`frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
`frontend/src/components/Sidebar.tsx`, `frontend/src/components/ui/Menu.tsx`,
`frontend/src/components/RecoveryDialog.tsx` (novo),
`frontend/src/components/RecoveryDialog.css` (novo),
`frontend/src/components/RecoveryDialog.test.tsx` (novo),
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`, `services/trash_test.go` (novo),
`services/history_test.go` (novo), `frontend/e2e/d2-recovery.spec.ts` (novo),
`frontend/src/components/Sidebar.test.tsx`.

## Objetivo

Excluir sem medo e recuperar uma versão anterior sem sair do app.

## Escopo

- lixeira local fixa em `~/.carmem/trash`, com cofre no metadata;
- excluir move para lixeira com metadata (path original, data, id);
- restaurar com resolução de conflito de nome;
- histórico por nota, snapshot no save confirmado em `app.go` com retenção
  limitada;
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

## Decisões

- retenção: ambos com teto — 50 versões e 5 MB por nota; limpeza global de
  90 dias e 500 MB. Lixeira: 30 dias e 1 GB (teto suave: o item mais novo nunca
  sai só por tamanho).
- lixeira global com `vaultRoot` no metadata; a UI lista só o cofre atual.
- restaurar nota cuja pasta original sumiu recria a pasta dentro do cofre.
- conflito devolve `conflict` sem sobrescrever; a UI pede outro nome.
- restaurar versão entra no buffer e segue o save guarded normal, não escreve
  por fora do conflito.
- exclusão de nota com buffer sujo mantém o comportamento atual: descarta o
  buffer e a lixeira guarda o último save (Toolbar não é owned desta entrega).

## Testes

- Go: delete/restore, nome duplicado, pasta, path removido, retenção, corrupção.
- E2E: excluir nota aberta, restaurar, abrir; restaurar versão com a nota
  aberta e fechada; conflito de nome; guarda de save na restauração de versão;
  provar que a nota excluída não é recriada após o debounce do autosave (A07).
- Manual: excluir pasta, restaurar, conferir árvore/índice.

## Aceite

- [x] excluir não apaga definitivamente no primeiro clique;
- [x] restaurar devolve path e conteúdo;
- [x] colisão pede decisão, não sobrescreve;
- [x] retenção não cresce sem limite;
- [x] excluir/restaurar não recria abas fantasmas nem recria o arquivo após o
  debounce;
- [x] suíte e Wails verdes.

## Resultado da implementação

- `services/trash.go`: lixeira em `~/.carmem/trash/<id>/{meta.json,data}`,
  rename com fallback de cópia atômica para outro volume, restore com conflito e
  recriação de pasta-pai, limpeza 30 dias/1 GB com teto suave no item mais novo.
- `services/history.go`: snapshots `.snap` 0600 em
  `~/.carmem/history/<vault>/<nota>/`, dedupe, retenção 50 versões/5 MB por nota
  e 90 dias/500 MB global.
- `app.go`: `Delete` move para a lixeira; `WriteFile`/`WriteFileIfUnchanged`
  criam snapshot só após save confirmado; bindings `GetTrash`,
  `RestoreFromTrash`, `GetHistory`, `ReadHistoryVersion`.
- `RecoveryDialog` na sidebar: lixeira no menu raiz e no rodapé, histórico no
  menu da nota; lista, prévia, restauração e conflito de nome. Ações repetidas
  têm nomes acessíveis únicos.
- A07 coberto no E2E: excluir nota aberta não recria o arquivo após o debounce.
- Restauração de versão coberta com a nota aberta/fechada e com disco externo
  divergente: o save guarded bloqueia a sobrescrita.
- Lixeira recusa mover a si mesma; o teto de 1 GB é suave no item mais novo.

## Riscos

- disco crescendo; teto e limpeza;
- lixeira dentro do cofre; ignorar no índice;
- restauração ambígua; confirmação explícita;
- cofre configurado exatamente em `~/.carmem`: `trash`/`history` ficariam
  visíveis na árvore (fora do caminho normal de cofre);
- histórico é por path; rename/move começa uma chave nova e as versões antigas
  ficam até a limpeza por idade.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
