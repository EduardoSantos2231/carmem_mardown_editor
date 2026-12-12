# Roadmap do Carmem

Última atualização: 2026-12-08
Fonte de verdade das entregas: [`plans/README.md`](plans/README.md)
Instruções para agentes: [`../AGENTS.md`](../AGENTS.md)

## Estado atual

Já está na `main` local:

- editor CodeMirror com live preview, wikilinks, tabelas por célula, frontmatter
  em cartão de propriedades, math, task lists e autosave;
- abas com `EditorState` por path, undo/cursor preservados e autosave por aba;
- escrita atômica, fechamento seguro, config/cofre serializados;
- índice direcionado, grafo com setas, hover, recorte de 5k/20k e busca por nome;
- seletor de cofre, sidebar minimizada só com toggle, layout fluido;
- log local, banner de erro, `ErrorBoundary` e retry do grafo;
- detecção de edição externa com conflito e compatibilidade de cofre real;
- lixeira com restauração e histórico por nota com versões restauráveis;
- focus mode com typewriter, meta, contagem e tempo de sessão;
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

O índice é a fonte de verdade para dependências, arquivos, grupos paralelos e
gate: [`plans/README.md`](plans/README.md).

| Trilha | Entregas |
|---|---|
| Confiabilidade e cofre | D1, D2, D5, D6, D14 |
| Cofre que pensa | D3, D4, D13, D15, D17 |
| Escrita e leitura | D7, D8, D9, D18 |
| Polimento e plataforma | D10, D11, D12, D16, D19 |

A ordem de execução e os grupos que podem rodar juntos estão no índice. Não
inferir paralelismo pelo nome da trilha.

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
