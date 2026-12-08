# Known Issues

Problemas abertos hoje. O histórico de bugs resolvidos fica no git.
Entregas planejadas: [`plans/README.md`](plans/README.md).

## Aberto

### 1. Modal sem focus trap — D10

`Modal` fecha com Esc e tem `role="dialog"`, mas o foco pode sair e Enter pode
reacionar o fundo. `UpdateAlert` também não tem foco/Esc completo.

### 2. Canvas do grafo sem arraste — D4

Acima de 800 nós o grafo usa canvas: clique e pan funcionam, arrastar nó não.
Rótulos também não são desenhados no canvas.

### 3. Hulls recalculados a cada frame — D4

Centroide/raio de pastas são recalculados a cada repaint e tick de separação.
Em cofres grandes, memoizar por posição/frame.

### 4. Filtro só de primeiro nível — D4

Os chips filtram pela pasta de topo; subpasta não é filtrável. Os círculos já
são aninhados.

### 5. Grafo grande é truncado, não agregado — D4

O grafo limita a 5k nós/20k arestas para não estourar o WebView. Acima disso,
mostra aviso e amostra. Overview/LOD/worker é D4.

### 6. CodeMirror após mudança de zoom

O zoom muda a fonte raiz. Gutters estão ocultos, mas cursor/clique após 50%↔200%
pedem teste manual; se houver medição velha, usar `requestMeasure()` no frame
seguinte.

### 7. Ícones em px fixo

Ícone da marca (18px), `⋯` da linha (16px) e spinner do status (11px) não
acompanham o zoom. Sem entrega definida ainda.

### 8. Menores do editor

- Auto-pareamento de runs de 3+ (`***`, `~~~`, `===`) adiciona caractere extra;
  semântica de HR/fence/setext costuma continuar válida.
- Fence após checkbox (`- [ ]` seguido de cerca) não usa fechamento automático.
- Imagem dentro de link em tabela (`[![alt](img)](url)`) não mostra alt.
- Célula de tabela em edição mostra markdown cru; editar separador/alinhamento
  ainda exige modo cru.
- Célula ativa entra no documento ao confirmar; fechar com input ativo pode
  perder texto ainda não confirmado.

## Fora do escopo por ora

- Imagens em Markdown (D14).
- Sync em nuvem, plugins, colaboração.
- Restaurar/reordenar abas.
- IA antes de busca e índice (D17).
