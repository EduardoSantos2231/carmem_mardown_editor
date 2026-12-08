# D18 — Frontmatter visual

Status: planned
Owner/sessão: —
Branch: `feat/d18-frontmatter-view`
Base: `main`
Depende de: D0
Paralelo com: D1, D5, D6, D7, D8, D10, D11, D12
Arquivos owned: `frontend/src/lib/cm-live-preview.ts`,
`frontend/src/lib/live-preview.css`, teste de preview/E2E. Não editar
`index.css` de layout (D9).

## Objetivo

Trocar o bloco de código do frontmatter por um cartão de propriedades legível,
sem perder edição/undo.

## Escopo

- esconder `---` de abertura/fechamento no preview;
- linhas `chave: valor` como cartão, com key/value alinhados;
- hairline e superfície dos tokens; sem aparência de code block;
- valores simples; arrays/tags como texto/chips numa segunda etapa;
- cursor/seleção dentro ou modo marcação revela YAML cru;
- frontmatter inválido, sem chave ou sem fechamento continua texto normal;
- HRs e conteúdo depois não mudam.

## Fora de escopo

- editar YAML por formulário/widget;
- tags/properties/filtros (D13);
- modo leitura (D9).

## Sequência interna

1. Decorations de linha/key/value.
2. CSS light/dark.
3. Revelar fonte no cursor/seleção.
4. Testes E2E/visual e casos inválidos.

## Testes

- E2E: nota com frontmatter mostra cartão, não code block; `---` escondido;
  cursor revela YAML; source mode mostra tudo; HR depois intacta.
- Unit: `frontmatterRange`/parsing de chave.
- Visual: light/dark, zoom 130/200, janela pequena.
- Regressão: undo, cópia, save não alteram conteúdo.

## Aceite

- [ ] frontmatter legível como metadados;
- [ ] edição/undo preservados;
- [ ] YAML inválido não quebra;
- [ ] sem alteração no documento;
- [ ] HRs e layout intactos;
- [ ] suíte e Wails verdes.

## Riscos

- widget esconder edição; preferir decoration-only;
- parser Markdown tratar `---` como HR/Setext; manter `frontmatterRange`;
- CSS global; escopo no frontmatter.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
