# Known Issues

O que está **aberto** hoje. O histórico de bugs resolvidos fica no git
(`git log -- docs/KNOWN_ISSUES.md`), não aqui.

## Aberto

### 1. Modal sem focus trap

`Modal` fecha com Esc e tem `role="dialog"`, mas o foco continua no botão que
abriu; Tab sai do modal e Enter pode reacionar o fundo. `UpdateAlert` reusa o
estilo e não tem `role` nem Esc.

### 2. Canvas do grafo sem arraste

Acima de 800 nós o grafo troca para canvas: clique e pan funcionam, arrastar
nó não. Rótulos também não são desenhados nesse modo.

### 3. Hulls recalculados a cada frame

Os grupos de pasta são indexados uma vez, mas centroide e raio ainda são
recalculados a cada repaint e a cada tick da força de separação
(O(nós) + O(pastas²) por tick). Em cofres muito grandes, vale memoizar por
posição/frame.

### 4. Filtro só de primeiro nível

Os chips filtram pela pasta de topo; subpasta não é filtrável. Os círculos já
são aninhados.

### 5. Grafo grande é truncado, não agregado

O índice limita o canvas a 5.000 nós e 20.000 arestas para não estourar o
WebView; acima disso o grafo mostra um aviso e uma amostra truncada. O overview
agregado por pasta/comunidade (G1b) ainda não existe, então um cofre com 100k+
notas não tem uma visão global útil.

### 6. CodeMirror após mudança de zoom

O zoom agora muda a fonte raiz. Os gutters estão ocultos, então o sintoma antigo
(números desalinhados) não existe mais, mas cursor/clique após 50%↔200% pedem
teste manual; se aparecer medição velha, é `requestMeasure()` no frame seguinte.

### 7. Ícones em px fixo

Ícone da marca (18px), o `⋯` da linha (16px) e o spinner do status (11px) não
acompanham o zoom da fonte raiz.

### 8. Erro de leitura do vault não tem retry próprio

`GetGraphData` não cacheia erro, mas a UI mostra “Crie sua primeira nota” até o
próximo `graphVersion` (save ou mudança de árvore).

### 9. Menores conhecidos do editor

- Auto-pareamento de runs de 3+ (`***`, `~~~`, `===`) adiciona um caractere
  extra; a semântica de HR/fence/setext costuma continuar válida.
- Fence logo depois de um checkbox de task (`- [ ] ```) não usa o atalho de
  fechamento automático.
- No widget de tabela, imagem dentro de link (`[![alt](img)](url)`) não mostra
  o texto alternativo.
- Célula de tabela em edição mostra o markdown cru; a formatação interna volta
  ao confirmar. Editar separador/alinhamento/colunas ainda exige o modo cru.
- A célula em edição só entra no documento ao confirmar (Enter, Tab, blur ou
  clique fora). Fechar a janela com o input ativo pode perder o texto ainda não
  confirmado.

## Fora do escopo por ora

- Imagens em Markdown
- Abas / múltiplos arquivos
- Sync em nuvem
- Plugins
