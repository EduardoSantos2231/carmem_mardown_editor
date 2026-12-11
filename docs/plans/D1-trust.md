# D1 — Confiabilidade do cofre

Status: planned
Owner/sessão: —
Branch: `feat/d1-trust`
Base: `main`
Depende de: D19
Grupo: Wave 1
Arquivos owned: `services/watcher.go` (novo), `services/watcher_test.go` (novo),
`services/compat_test.go` (novo), `services/file.go`, `services/index.go`,
`app.go`, `frontend/src/hooks/useAutosave.ts`,
`frontend/src/store/useAppStore.ts`, `frontend/src/components/ConflictBanner.tsx` (novo),
`frontend/src/components/ConflictBanner.test.tsx` (novo),
`frontend/src/App.tsx` (montar o ConflictBanner), `frontend/src/hooks/useAutosave.test.ts`,
`frontend/e2e/d1-conflict.spec.ts` (novo). `smoke.spec.ts` e `fakeVault.ts` são
read-only; mudanças neles exigem serialização.

## Objetivo

Detectar edição externa sem sobrescrever texto e aceitar cofres reais sem
alterá-los.

## Escopo

- watcher do cofre sem dependência nova; polling por hash/mtime é o padrão;
- ignorar escritas do próprio app e renomeações atômicas;
- estado por path: buffer, versão em disco, última versão vista;
- save bloqueado quando o disco mudou fora do app;
- conflito com escolhas explícitas:
  - recarregar do disco;
  - manter meu texto e sobrescrever com confirmação;
  - ver diferenças antes de decidir.
- compatibilidade F0-06:
  - `.git`, `node_modules`, `.carmem` e temporários ignorados;
  - CRLF, BOM, UTF-8 inválido, unicode e nomes reservados;
  - cofres Obsidian com frontmatter/aliases/anexos sem reescrita;
  - 10k notas sem travar.
- ConflictBanner próprio montado no App; log/banner existentes para erro de fundo,
  sem modal duplicado.
- se a entrega exportar método Go novo, passa a owned também `app.go`,
  `frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
  `frontend/src/test/api.fake.ts` e `frontend/src/test/api.mock.ts`;
  `fakeVault.ts` continua read-only.

## Fora de escopo

- lixeira/histórico (D2);
- busca full-text (D3);
- imagens (D14);
- sync/colaboração.

## Sequência interna

1. Compatibilidade e ignores no file/index + fixtures.
2. Snapshot/hash por path e detecção de escrita própria.
3. Watcher/polling e eventos para o frontend.
4. Conflito e save bloqueado.
5. UI e E2E de conflito.
6. Bench de 10k e smoke de cofre Obsidian.

## Decisões abertas

- polling de 1–2s vs eventos nativos; medir custo em 10k.
- diff view completo ou apenas escolhas com resumo? Começar com resumo.
- hash do conteúdo vs mtime+tamanho; hash é mais seguro.
- onde guardar a versão vista (memória + hash em disco).

## Testes

- Go: escrita externa, própria escrita, rename atômico, conflito, path safety,
  CRLF/BOM/UTF-8, `.git`/`node_modules`, 10k.
- E2E: editar externamente com buffer limpo/sujo; três escolhas; save bloqueado;
  não sobrescreve; logs.
- Manual: cofre Obsidian real em cópia + `git diff` limpo.

## Aceite

- [ ] edição externa é detectada em até 2–5s;
- [ ] save não sobrescreve disco sem escolha;
- [ ] recarregar/manter/ver diferenças funcionam;
- [ ] escrita própria não gera conflito/loop;
- [ ] cofre Obsidian abre e fecha sem alterar arquivos;
- [ ] 10k notas sem freeze perceptível;
- [ ] suíte completa e Wails verdes.

## Riscos

- falso positivo por mtime; mitigar com hash;
- loop de watcher; testes de escrita própria;
- polling caro; medir;
- cofre com arquivos inválidos; nunca reescrever silenciosamente.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
