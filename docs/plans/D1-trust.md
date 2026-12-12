# D1 — Confiabilidade do cofre

Status: done
Owner/sessão: —
Branch: `feat/d1-trust`
Base: `main`
Depende de: D19
Grupo: Wave 1
Arquivos owned: `services/watcher.go` (novo), `services/watcher_test.go` (novo),
`services/compat_test.go` (novo), `services/file.go`, `services/atomic.go`,
`services/ignore.go`, `services/index.go`,
`app.go`, `frontend/src/hooks/useAutosave.ts`, `frontend/src/lib/editor-tabs.ts`,
`frontend/src/store/useAppStore.ts`,
`frontend/src/components/ConflictBanner.tsx` (novo),
`frontend/src/components/ConflictBanner.css` (novo),
`frontend/src/components/Sidebar.tsx`,
`frontend/src/components/Sidebar.test.tsx`,
`frontend/src/components/ConflictBanner.test.tsx` (novo),
`frontend/src/App.tsx` (montar o ConflictBanner), `frontend/src/hooks/useAutosave.test.ts`,
`frontend/src/lib/editor-tabs-crlf.test.ts` (novo),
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

- [x] edição externa é detectada em até 2–5s;
- [x] save não sobrescreve disco sem escolha;
- [x] recarregar/manter/ver diferenças funcionam;
- [x] escrita própria não gera conflito/loop;
- [x] cofre Obsidian abre e fecha sem alterar arquivos;
- [x] varredura de 10k no watcher < 2s (Go); UI de 10k é manual e fora do D1;
- [x] suíte completa e Wails verdes.

## Resultado da implementação

- Watcher por polling de 1,5s, snapshot com mtime+tamanho e hash SHA-256 só
  quando o stat muda; `ExpectWrite` antes da escrita e `MarkWritten` depois;
  create/delete/rename usam `Pause`/`Resync`.
- Raiz symlink resolvida para o walk, mantendo os paths exibidos iguais aos do
  cofre configurado.
- Evento `file-changed` com o path; o frontend lê o disco e decide entre
  recarregar, bloquear o save ou abrir conflito.
- Baseline registrado ao abrir a aba; save usa `WriteFileIfUnchanged` no Go,
  que recusa conteúdo diferente do esperado, inclusive arquivo removido.
- Conflito com três escolhas, `ConflictBanner` no `App` e painel de diferenças;
  célula de tabela ativa é commitada antes do evento; arquivo ilegível permite
  sobrescrita explícita.
- `ReadFile` recusa UTF-8 inválido; `.obsidian`/`.trash` ignorados; `FileExists`
  passa por `safePath`; `EditorState.lineSeparator` preserva CRLF.
- Testes: watcher (incluindo raiz symlink e 10k), escrita guardada,
  compatibilidade Obsidian/CRLF/BOM/UTF-8, guarda de save, banner e E2E de
  edição externa suja/limpa.

## Riscos

- falso positivo por mtime; mitigar com hash;
- loop de watcher; testes de escrita própria;
- polling caro; medir;
- janela residual entre o compare final e o rename; sem lock do SO não é
  atômica contra escritor externo;
- cofre com arquivos inválidos; nunca reescrever silenciosamente.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
