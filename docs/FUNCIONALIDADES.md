# Funcionalidades do Carmem

Comportamento atual do app. Para o que está planejado, ver
[`ROADMAP.md`](ROADMAP.md) e [`plans/`](plans/README.md).

## Editor

- Markdown com live preview, sem números de linha.
- Texto ocupa a largura disponível do papel, começando à esquerda; sem coluna
  fixa de leitura.
- Fórmulas `$...$` e `$$...$$` com KaTeX.
- Tabelas GFM por célula: clique abre input, Tab/Shift-Tab andam, Enter desce,
  Esc cancela, clicar fora confirma. Pipe vira `\|`.
- Blocos de código com a linguagem respeitada; fonte mono local, com fallback do
  sistema.
- Task lists clicáveis.
- Frontmatter no topo é metadado, não título; no preview vira cartão de
  propriedades com as fences escondidas, e o cursor revela o YAML cru.
- Edição externa é detectada; com texto não salvo, o save é bloqueado e o banner
  oferece recarregar do disco, manter meu texto ou ver diferenças.
- Autofechamento de fences, `**`, `~~`, `==` e `[[`.

### O olho: renderizado ↔ marcação

O botão alterna a nota entre preview limpo e markdown cru. O editor continua
editável nos dois estados.

### Atalhos

| Atalho | Ação |
|---|---|
| `Ctrl S` | Salvar agora |
| `Ctrl K` | Busca por nome/caminho |
| `Ctrl P` | Alternar preview/marcação |
| `Ctrl Shift F` | Entrar/sair do modo foco |
| `Ctrl Tab` / `Ctrl Shift Tab` | Próxima/anterior aba |
| `Ctrl W` | Fechar aba |
| `Ctrl 1..9` | Ir para aba |
| `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom |

## Focus mode

- Esconde sidebar, painel de contexto e tab bar sem desmontar o editor; sai com
  Esc ou `Ctrl Shift F`, restaurando o layout anterior.
- Typewriter mantém a linha do cursor centralizada.
- Meta de palavras padrão de 500, editável no menu da Toolbar; no foco o
  StatusBar mostra palavras/caracteres da nota, meta e tempo de sessão.
- Foco, meta e preferência de layout persistem entre sessões.

## Autosave e abas

- Grava 2s após a última tecla; escritas serializadas.
- Trocar de nota preserva o estado por aba e o autosave continua; renomear,
  mover, fechar aba e trocar cofre aguardam o save pendente.
- Falha de save mantém o buffer, mostra banner e erro na aba.
- Uma `EditorView` e um estado por aba; trocar preserva texto, cursor e undo.
- Tab bar aparece com 2+ abas e some no grafo.
- Aba ativa tem sublinhado esmeralda; suja tem ponto âmbar; falha tem vermelho.
- `×` salva antes; se falhar, a aba continua aberta.
- Renomear/mover atualiza path; excluir fecha abas do path; trocar cofre e fechar
  salvam todas.
- Restaurar abas ao reiniciar e reorder por drag ainda não existem.

## Wikilinks

`[[Nota]]`, `[[Nota|apelido]]` e `[[Nota#Seção]]` resolvem no cofre.

- Clique abre a nota; se não existir, oferece criar.
- Código inline/bloco não é link.
- Renomear atualiza só o alvo dos links; âncora, alias, `.md` e caminho são
  preservados. Código e frontmatter não são reescritos.

## Grafo

Física d3-force com mola, repulsão, colisão e gravidade.

- Setas `A → B`; links recíprocos viram curvas.
- No SVG, hover mostra entradas/saídas e contagem por aresta; no canvas acima de
  800 nós há hover simples de nó.
- Nós arrastáveis; posições mantidas entre atualizações.
- Círculos por pasta no SVG; filtro por pasta de topo quando há 2+.
- Zoom, pan e ajustar à tela.
- Clique abre a nota.
- Canvas acima de 800 nós: clique/pan, sem arraste.
- Teto de 5k nós/20k arestas, com aviso. Overview/LOD é D4.

## Busca

`Ctrl K` busca por nome e caminho, com ↑↓, Enter e Esc. Busca no conteúdo é D3.

## Sidebar

- 16.25rem expandida ↔ 3.5rem minimizada; minimizada mostra só o toggle.
- Clique seleciona; segundo clique desmarca; caret expande sem trocar seleção.
- Menu de contexto: Abrir, Duplicar, Histórico, Renomear, Excluir; copiar link e mover
  entram em D5.
- Rodapé: Nova nota e Nova pasta; destino é a pasta selecionada ou a raiz.
- Drag/drop move arquivos/pastas e recusa destino existente.
- Abrir cofre pelo menu; recentes/criar cofre em D6.

## Recuperação

- Excluir move a nota ou pasta para a lixeira local, com data e caminho de
  origem; o primeiro clique não apaga definitivamente.
- Menu da sidebar → Lixeira (ou rodapé): listar, restaurar e resolver conflito
  de nome sem sobrescrever. Nota cuja pasta sumiu volta recriando a pasta
  original.
- Menu da nota → Histórico: listar versões, pré-visualizar e restaurar. A versão
  restaurada entra no buffer e é gravada pelo autosave normal.
- Retenção: lixeira 30 dias/1 GB (teto suave no item mais novo); histórico 50
  versões e 5 MB por nota.

## Painel direito

Colapsável; mostra outline da nota, backlinks e contagem de conexões. Backlinks
com contexto e saúde do cofre entram em D3.

## Layout e tema

- Sidebar, editor e painel direito; tab bar acima do editor.
- Editor fluido; painel oculto devolve a largura.
- Tema claro/escuro por tokens.
- Zoom pela fonte raiz, 50–200%, persistido.
- Log local em `~/.carmem/carmem.log`, com rotação de 1 MB.
- Falhas de fundo em banner; ações do usuário em modal; `ErrorBoundary` evita
  tela branca.
- Modal prende o foco, Esc restaura o gatilho e Enter não reaciona o fundo;
  `UpdateAlert` segue o mesmo padrão.
- Grafo com retry em falha de leitura.

## Configuração

`~/.carmem/config.json`:

```json
{
  "theme": "dark",
  "documents": "/home/user/.carmem/documents"
}
```

A pasta de documentos é criada na primeira execução e pode ser symlink.

## Limitações

- Sem imagens, busca full-text, tags ou daily notes ainda.
- Canvas acima de 800 nós sem arraste.
- Grafo truncado em 5k/20k até D4.
- Ícones em px fixo não acompanham o zoom.
- Abas não restauram/reordenam.
- WebKit local bloqueado por libs do sistema; CI cobre.

Problemas abertos: [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md).
Próximas entregas: [`plans/README.md`](plans/README.md).
