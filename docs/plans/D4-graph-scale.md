# D4 — Grafo em escala

Status: planned
Owner/sessão: —
Branch: `feat/d4-graph-scale`
Base: `main`
Depende de: D3, D6
Grupo: Wave 5
Arquivos owned: `frontend/src/components/GraphView.tsx`,
`frontend/src/lib/graph-edges.ts`, `frontend/src/lib/graph-folders.ts`,
`services/graph.go`, `services/index.go`, `app.go`,
`frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
`frontend/src/lib/graph-worker.ts` (novo), `frontend/e2e/d4-graph.spec.ts` (novo),
`services/graph_scale_test.go` (novo), `frontend/src/components/GraphView.test.tsx`,
`frontend/src/lib/graph-edges.test.ts`,
`frontend/src/lib/graph-folders.test.ts` (novo), `services/index_test.go`,
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`. `TestGraphDataTruncatesHugeVault` é atualizado
junto com a mudança de truncamento para overview.

## Objetivo

Manter o grafo útil em cofres grandes: visão agregada, LOD, filtros e grafo
local.

## Escopo

- G1b:
  - overview por pasta/comunidade;
  - LOD por zoom/contagem;
  - simulação/desenho em worker ou orçamento de frame;
  - sem O(n²) por frame em hulls.
- W4-03:
  - grafo local da nota atual;
  - filtros por pasta/subpasta;
  - caminho entre duas notas;
  - clique/navegação.
- manutenção de posições e recorte atual.

## Fora de escopo

- 3D;
- edição do grafo;
- IA.

## Sequência interna

1. Medir 1k/5k/10k/100k e definir budget.
2. Separar agregação/hulls do render.
3. Worker/LOD.
4. Filtros/grafo local/caminho.
5. E2E e bench.

## Decisões abertas

- worker dedicado vs chunked no main thread;
- agregar por pasta, tag ou comunidade;
- persistir posições de 100k? limitar.

## Testes

- Unit: agregação, LOD, filtros, caminho.
- Go/bench: índice e recorte.
- E2E: 0/1/100/1000/5000 nós, filtro, local, caminho; sem freeze.
- Manual: cofre 10k.

## Aceite

- [ ] grafo abre e interage em 10k sem travar;
- [ ] 100k mostra overview agregado, não amostra arbitrária (o teste de
  truncamento existente é reescrito para o novo contrato);
- [ ] LOD e filtros reduzem trabalho;
- [ ] caminho entre notas correto;
- [ ] memória/CPU dentro do budget;
- [ ] suíte e Wails verdes.

## Riscos

- WebView sem worker robusto; fallback chunked;
- O(n²) em hulls; memoizar;
- 100k em memória; agregação antes do render.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
