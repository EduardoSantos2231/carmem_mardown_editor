# D9 — Modo leitura

Status: planned
Owner/sessão: —
Branch: `feat/d9-reading-mode`
Base: `main`
Depende de: D8, D18
Grupo: Wave 7
Arquivos owned: `frontend/src/components/EditorContainer.tsx`,
`frontend/src/components/CodeMirrorEditor.tsx`, `frontend/src/index.css`,
`frontend/src/components/Toolbar.tsx`, `frontend/src/store/useAppStore.ts`,
`frontend/e2e/d9-reading.spec.ts` (novo),
`frontend/src/components/EditorContainer.reading.test.tsx` (novo). Não editar
`cm-live-preview.ts`/`live-preview.css` (D18).

## Objetivo

Ler e revisar sem o ruído de edição, com tipografia confortável.

## Escopo

- W3-05:
  - modo leitura read-only ou editor sem chrome de edição;
  - largura/entrelinha/tamanho de leitura configuráveis dentro de limites;
  - esconder cursor, seleção e marcas de edição;
  - sair com Esc/botão e restaurar estado;
  - frontmatter/metadata no modo leitura usa o visual de D18.

## Fora de escopo

- WYSIWYG por blocos;
- export;
- temas novos;
- edição de metadados.

## Sequência interna

1. Estado read-only e entrada/saída.
2. Tipografia e layout.
3. Frontmatter/metadata de D18 no modo leitura.
4. Testes e regressão.

## Testes

- Componente/E2E: entrar/sair, read-only, atalhos, seleção não altera doc.
- Visual: light/dark, zoom 130/200, janela pequena.
- Regressão: autosave, abas, links.

## Aceite

- [ ] modo leitura não altera o documento;
- [ ] sair restaura editor/aba;
- [ ] tipografia legível e sem overflow;
- [ ] links e frontmatter continuam visíveis;
- [ ] teclado acessível;
- [ ] suíte e Wails verdes.

## Riscos

- esconder cursor pode confundir; indicar modo;
- CodeMirror read-only + plugins; testar undo/selection;
- CSS global; limitar a editor.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
