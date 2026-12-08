# Roadmap do Carmem

Última atualização: 2026-12-08
Fonte de verdade das entregas: [`plans/README.md`](plans/README.md)
Instruções para agentes: [`../AGENTS.md`](../AGENTS.md)

## Estado atual

Já está na `main` local:

- editor CodeMirror com live preview, wikilinks, tabelas por célula, math, task
  lists e autosave;
- abas com `EditorState` por path, undo/cursor preservados e autosave por aba;
- escrita atômica, fechamento seguro, config/cofre serializados;
- índice direcionado, grafo com setas, hover, recorte de 5k/20k e busca por nome;
- seletor de cofre, sidebar minimizada só com toggle, layout fluido;
- log local, banner de erro, `ErrorBoundary` e retry do grafo;
- README com screenshots.

`main` local está à frente de `origin/main`. **Sem push até autorização.**

## Princípios

- Estável antes de feature nova.
- Teste antes de merge; correção de dados nasce com teste de falha.
- Uma entrega contém toda a sequência interna que não pode ser paralela.
- Sem slop: sem código morto, abstração especulativa ou feature pela metade.
- Markdown simples é o contrato; nada de banco proprietário.
- Performance é feature: cofres de 10k notas são o alvo imediato; 100k é G1b.
- Docs e status andam com o código.

## Entregas

O índice completo, com status, dependências, arquivos owned e paralelismo, está
em [`plans/README.md`](plans/README.md).

### Trilha A — Confiabilidade e cofre

- **D1 — Confiabilidade do cofre:** F0-05 watcher/conflito + F0-06
  compatibilidade. Sequencial; mexe em `file.go`, `index.go` e `app.go`.
- **D2 — Recuperação:** W2-05 lixeira + W2-06 histórico. Depende de D1.
- **D5 — Ações da sidebar:** W1-02 copiar link + W1-03 mover. Depende de D1.
- **D6 — Cofre completo:** W2-01 recentes + criar cofre. Depende de D1.

### Trilha B — Cofre que pensa

- **D3 — Busca e contexto:** W2-03 busca full-text + W4-01 backlinks com
  contexto + W4-02 links quebrados/saúde. Depende de D1 e D2.
- **D4 — Grafo em escala:** G1b overview/LOD/worker + W4-03 grafo local e
  caminho entre notas. Depende de D3.
- **D13 — Tags e properties:** W4-04. Depende de D1 e D18.
- **D17 — IA:** W6-01. Só depois de D3.

### Trilha C — Escrita e leitura

- **D7 — Focus mode:** W3-02 focus/typewriter/metas/estatísticas. Depende de D1.
- **D8 — Export:** W3-04 HTML/PDF. Depende de D7 (Toolbar).
- **D9 — Modo leitura:** W3-05 tipografia de revisão. Depende de D7, D8 e D18.
- **D18 — Frontmatter visual:** cartão de propriedades em vez de code block.
  Independente; antes de D13.
- **D14 — Imagens:** W3-03 anexos e render. Depende de D1 e D2.
- **D15 — Daily e captura:** W4-05 daily notes, templates e quick capture.
  Depende de D6.

### Trilha D — Polimento, qualidade e plataforma

- **D10 — Focus trap:** W1-04. Independente.
- **D11 — Ajuda de atalhos:** W1-06. Independente.
- **D12 — CI, fuzz e benchmarks:** F0-07. Independente.
- **D16 — Plataforma:** W5-01 abrir com/single instance + W5-02 tray/hotkey.
  Depende de D6.

## Ondas de execução

### Primeira rodada paralela, depois de D0

Podem rodar juntas, desde que respeitem os arquivos owned:

- D1 — confiabilidade do cofre
- D10 — focus trap
- D11 — ajuda de atalhos
- D12 — CI/fuzz/bench
- D18 — frontmatter visual

### Depois de D1

- D2 — recuperação
- D5 — ações da sidebar
- D7 — focus mode

### Depois de D2/D5/D7

- D3 após D2 — busca e contexto
- D6 após D5 — cofre completo
- D8 após D7 — export
- D9 após D7 + D8 + D18 — modo leitura
- D14 após D2 — imagens
- D13 após D3 + D18 — tags/properties
- D15 após D6 — daily/captura
- D16 após D6 — plataforma

### Depois de D3

- D4 — grafo em escala
- D17 — IA

## Releases sugeridos

| Release | Foco | Critério de saída |
|---|---|---|
| v1.5.0 | fundação + uso diário + abas + busca | cofre real abre, edita, busca e fecha sem perder nada |
| v1.5.1 | confiança visível | lixeira, histórico e restauração |
| v1.6.0 | cofre que pensa | backlinks contextuais, links quebrados, tags e grafo local |
| v1.7.0 | escrita | focus mode, metas, imagens e export |
| v2.0.0 | IA | pergunta ao cofre com citação e link |

## Fora de escopo agora

- IA antes de busca e índice.
- Sync em nuvem, colaboração, mobile.
- WYSIWYG por blocos ou banco proprietário.
- Plugins/marketplace.
- Release/push sem validação humana.
