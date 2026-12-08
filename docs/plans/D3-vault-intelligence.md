# D3 — Busca e contexto

Status: planned
Owner/sessão: —
Branch: `feat/d3-intelligence`
Base: `main`
Depende de: D2, D7
Grupo: Wave 3
Arquivos owned: `services/search.go` (novo), `services/index.go`,
`frontend/src/components/SearchPalette.tsx`,
`frontend/src/components/ContextPanel.tsx`, `frontend/src/store/useAppStore.ts`,
`app.go`, `frontend/src/lib/api.ts`, `frontend/wailsjs/**`,
`frontend/src/test/api.fake.ts`, `frontend/src/test/api.mock.ts`,
`frontend/src/test/fakeVault.ts`, `services/search_test.go` (novo),
`frontend/e2e/d3-search.spec.ts` (novo), `frontend/src/components/SearchPalette.test.tsx`,
`frontend/src/components/ContextPanel.test.tsx`, `services/testdata/search/` (novo).

## Objetivo

Encontrar conteúdo, entender quem aponta para a nota e ver links quebrados.

## Escopo

- W2-03 busca full-text:
  - sem acento/case, snippets, ranking, limite, cancelamento;
  - busca em título, caminho e corpo;
  - abrir resultado preservando aba.
- W4-01 backlinks com contexto:
  - trecho da linha, não só nome;
  - menções não vinculadas quando viável.
- W4-02 saúde:
  - links quebrados, duplicados/ambíguos, órfãs;
  - lista acionável no painel.
- Índice atualizado após save/delete/rename; sem varredura por consulta.

## Fora de escopo

- busca semântica/IA;
- tags/properties (D13);
- grafo em escala (D4).

## Sequência interna

1. Índice de conteúdo e tokenização.
2. Serviço de busca + bench 10k.
3. UI da palette/snippets.
4. Backlinks com contexto.
5. Saúde do cofre.
6. Testes e docs.

## Decisões abertas

- índice em memória por enquanto; medir antes de disco.
- snippet por linha ou janela de N caracteres.
- menções não vinculadas nesta entrega ou D13.

## Testes

- Go: acento/case/símbolo, snippets, limite, arquivo removido, índice velho,
  benchmark 10k.
- Unit: ranking, snippet, agrupamento.
- E2E: busca por conteúdo, abrir, backlinks com contexto, links quebrados.
- Manual: cofre 10k.

## Aceite

- [ ] busca acha conteúdo sem acento e destaca trecho;
- [ ] resultados abrem na aba certa;
- [ ] backlinks mostram contexto;
- [ ] links quebrados/órfãs são listáveis e acionáveis;
- [ ] índice não fica fantasma após editar/excluir/renomear;
- [ ] orçamento de busca definido e medido;
- [ ] suíte e Wails verdes.

## Riscos

- memória do índice; limitar e medir;
- O(n²) em links/contexto; usar mapa;
- snippets com HTML; renderizar como texto/chips seguros.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
