# Funcionalidades do Carmem

## Editor

CodeMirror 6 com Markdown, live preview e syntax highlight neutro (esmeralda só
em links, código e destaque).

- **Sem números de linha** — o texto começa a 24px da borda do papel e ocupa a
  largura disponível; não há coluna de leitura fixa.
- **Matemática** — `$...$` inline e `$$...$$` em bloco, renderizados com KaTeX.
- **Tabelas GFM** — renderizadas como tabela, com alinhamento por coluna.
  Clicar numa célula abre um input sobre ela; a tabela continua renderizada.
  `Tab`/`Shift-Tab` andam entre células, `Enter` desce e, no limite, criam linha.
  Esc cancela; clicar fora confirma.
- **Código** — blocos e inline em JetBrains Mono quando instalada, com fallback
  para a fonte mono do sistema; a linguagem é respeitada.
- **Task lists** — `- [ ]` / `- [x]` viram checkbox clicável; o clique atualiza
  o documento.
- **Frontmatter** — `---` no topo vira bloco de metadados, não título.
- **Símbolos extras** — `<https://...>` e URL solta em estilo de link; `~sub~`,
  `^sup^` e `==destaque==` formatados.
- **Listas** — itens não ordenados usam `•`, `◦`, `▪` por nível; ordenados têm
  números tabulares. No modo marcação, a linha do cursor revela o `-`/`*`/`+`
  cru para edição; nas demais, o bullet continua visual. Task lists continuam
  cruas no modo marcação (`- [ ]` / `1. [ ]`), sem bullet ou número estilizado.

### O olho: renderizado ↔ marcação

O botão da toolbar alterna a nota inteira:

| estado | o que se vê |
|--------|-------------|
| renderizado (padrão) | nota limpa, sem `#`, `**`, `[[ ]]` |
| marcação | o markdown cru, símbolo por símbolo |

O editor continua **editável** nos dois estados; o olho não é modo leitura. No
modo renderizado, tocar numa fórmula revela o markdown dela; clicar numa célula
de tabela abre o editor da célula sem desmontar a tabela.

### Tabela por célula

- O clique abre a célula com o markdown cru (`**x**`, `[[Nota]]`) num input
  sobreposto; o resto da tabela continua formatado.
- `Enter` confirma e desce; `Tab`/`Shift-Tab` confirmam e andam para os lados.
  Na última célula/linha, uma linha nova é criada.
- `Esc` cancela; clicar fora confirma.
- Pipe digitado dentro da célula vira `\|` para não quebrar a tabela. Para
  separador, alinhamento e colunas, use o olho e edite o markdown cru.
- Cursor de texto entrando na tabela pelo teclado ainda revela o cru; o clique
  de célula mantém a tabela renderizada.

### Auto-fechamento

- Digitar ` ``` ` no início da linha cria o bloco já com a cerca de fechamento;
  o cursor fica após a abertura para digitar a linguagem.
- Enter numa cerca aberta insere o fechamento.
- `**`, `~~`, `==` e `[[` fecham sozinhos; digitar o fechamento de novo apenas
  atravessa o par, e Backspace entre o par vazio remove os dois.
- Cercas em listas e citações preservam o prefixo (`> `, indentação).

## Autosave

Grava 2s depois da última tecla, com as escritas **serializadas** em cadeia.

- Trocar de nota, renomear, mover ou fechar a janela **aguarda** o save pendente.
- Se o disco recusar a gravação, a operação é abortada com aviso em vez de
  descartar o buffer.
- Status na barra inferior: Salvo / Salvando… / Não salvo.

## Abas

A partir de duas notas abertas, uma tab bar aparece acima do editor.

- **Uma `EditorView`** e um `EditorState` por aba: trocar preserva texto, cursor,
  seleção e undo.
- **Aba ativa** tem sublinhado esmeralda; **suja** tem ponto âmbar; **falha de
  save** tem ponto vermelho.
- O `×` fecha a aba salvando antes. Se o disco recusar, a aba continua aberta
  com o texto e o erro.
- Abrir pela sidebar, busca, wikilink ou grafo **ativa ou cria** a aba; nunca
  destrói a nota atual.
- Renomear/mover atualiza o path e o nome das abas; excluir fecha as abas do
  path removido; trocar de cofre e fechar a janela salvam todas.
- A tab bar some no grafo; abrir um nó volta ao editor com a aba ativa.
- Atalhos: `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+W`, `Ctrl+1..9`, `Ctrl+S`.

## Wikilinks

`[[Nota]]`, `[[Nota|apelido]]` e `[[Nota#Seção]]` resolvem para o arquivo
correspondente (busca no diretório, nos pais e na árvore).

- Clique abre a nota; se não existir, oferece criar.
- Renomear atualiza só o alvo dos wikilinks; âncoras, aliases, `.md` e caminho
  são preservados. Código e frontmatter não são reescritos.
- Código (inline ou bloco) não é link: `[[x]]` ali é texto literal.

## Grafo

Física **d3-force** (a mesma do Obsidian), com mola, repulsão, colisão e
gravidade.

- **Setas direcionais**: `A → B` significa “A menciona B”; cada link tem ponta
  no destino. Links recíprocos viram duas curvas separadas.
- **Legenda no hover**: nó mostra entradas/saídas; aresta mostra
  `A → B · N menções`.
- **Índice**: grafo, links, backlinks e contagens vêm de `services/index.go`;
  salvar texto sem mudar links não recarrega o grafo.
- **Nós arrastáveis**: `fx/fy` com reaquecimento; ao soltar, a simulação esfria
  animada, com inércia do gesto.
- **Círculos de pasta**: tracejado por pasta; só pastas aninhadas se contêm.
  Pastas independentes são separadas pela física e por um passe final, sem
  sobreposição.
- **Filtro por pasta** (chips) quando há 2+ pastas.
- **Zoom** (85% / ajustar / 145%) e pan.
- **Clique** abre a nota; nós fora do filtro não respondem.
- Posições são preservadas entre atualizações e após arrastar.
- Acima de 800 nós o grafo usa canvas: clique abre, mas **não há arraste**.
- **Teto de segurança**: 5.000 nós e 20.000 arestas por canvas, com aviso de
  truncamento. O overview agregado para cofres maiores é o G1b.

## Busca — `Ctrl K`

Paleta com filtro por nome e caminho, navegação por ↑↓, ↵ abre e Esc fecha.
Busca no conteúdo está marcada como “em breve”.

## Sidebar

- **260px ↔ trilho de 56px**: minimizada, só o botão de toggle aparece —
  sem árvore, busca, marca ou rodapé.
- Clique na linha seleciona; clicar de novo desmarca; o caret expande sem mexer
  na seleção; Esc e clique no vazio também desmarcam.
- **Clique direito** abre Ações: Abrir, Duplicar, Renomear, Mover… (em breve),
  Copiar link (em breve), Excluir.
- **Rodapé**: `Nova nota` e `Nova pasta`. A pasta de destino é a selecionada —
  se nada (ou uma nota) estiver selecionado, vai para a raiz.
- Arrastar e soltar move arquivos e pastas (recusa destino existente).

## Painel direito

Colapsável pelo botão da toolbar; oculto, devolve a largura ao papel e ao
conteúdo. Mostra:

- **Nesta nota** — outline dos títulos, clicável.
- **Backlinks** — notas que apontam para a atual, clicáveis.
- **Conexões** — entrada e saída.

## Layout

```
┌──────────┬────────────────────────────┬────────────┐
│ Carmem   │ breadcrumb        ações    │ Nesta nota │
│ buscar   ├────────────────────────────┤ backlinks  │
│ árvore   │ papel (conteúdo fluido)    │ conexões   │
│          │                            │            │
├──────────┴────────────────────────────┴────────────┤
│ Salvo                  notas · conexões  100%  modo │
└─────────────────────────────────────────────────────┘
```

## Tema

Tokens em duas camadas em `src/styles/tokens.css`: paleta por tema
(`[data-theme="dark"|"light"]`) e semântica (`--color-ground`, `--color-surface`,
`--color-ink`, `--color-hairline`, `--color-accent`…).

- Componente nenhum usa cor literal; trocar de tema é trocar a paleta.
- `src/lib/themes.ts` lista os temas para o menu Aparência.
- Identidade esmeralda: verde como acento (ação, seleção, nó do grafo), hairline
  de 1px, sem sombra dura.

## Atalhos

| Atalho | Ação |
|--------|------|
| Ctrl+S | Salvar agora |
| Ctrl+K | Busca |
| Ctrl+P | Alterna marcação renderizada ↔ fonte |
| Ctrl++ / Ctrl+- / Ctrl+0 | Zoom |

## Zoom

Escala a **fonte raiz** (16px × fator), não `body { zoom }`: o que é `rem`
acompanha e o palco de `100vh` não estoura. 50% a 200%, persistido em
`localStorage`.

## Configuração

`~/.carmem/config.json`:

```json
{
  "theme": "dark",
  "documents": "/home/user/.carmem/documents"
}
```

A pasta de documentos é criada na primeira execução. Ela pode ser um symlink.

- **Abrir cofre…** no menu `⋯` da toolbar ou no clique direito da árvore.
- O cofre pode ser qualquer pasta legível/gravável; a escolha é persistida no
  `config.json`.
- Trocar de cofre salva a nota atual antes; se o save falhar, a troca é
  abortada. A árvore, o índice e o grafo são recriados para a nova raiz.
- A pasta padrão fica dentro de `~/.carmem`, mas o índice agora ignora
  `.carmem` somente quando ele está **dentro** do cofre.

## Log local

Erros de inicialização, save, árvore e grafo são gravados em
`~/.carmem/carmem.log`, com uma linha por evento. O arquivo rotaciona em 1 MB
para `carmem.log.1`. O log guarda mensagens e origem, nunca o conteúdo das
notas.

## Erros visíveis

Falhas de fundo — save, árvore, conexões e estatísticas — aparecem num banner
persistente no topo. Ações do usuário continuam em modal. Um `ErrorBoundary`
troca a tela branca por uma tela de recuperação, e o grafo oferece “Tentar de
novo” quando a leitura falha.

## Estado inicial

O editor abre bloqueado, com “Selecione ou crie uma nota na barra lateral”.
Escolher um arquivo desbloqueia.

## Limitações

1. Sem imagens em Markdown.
2. Abas não são restauradas ao reiniciar e ainda não há reorder por drag.
3. Sem sincronização em nuvem nem plugins.
4. Canvas (>800 nós) sem arraste de nó.
5. Grafo truncado em 5.000 nós / 20.000 arestas; ainda sem overview agregado.
6. Cofre com milhões de notas ainda exige índice em disco (G1c), não previsto
   nesta fase.

## Roadmap

- Temas além de claro/escuro (o sistema de tokens já suporta).
- Restaurar abas ao reabrir, reorder por drag e abrir link externo em aba.
- Imagens inline, sync, plugins.
- Overview agregado do grafo, grafo local e setas em LOD (G1b).
- Arraste no canvas e filtro por subpasta.

Problemas abertos: [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
