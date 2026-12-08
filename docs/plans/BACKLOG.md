# Backlog de entregas

Entregas definidas, mas sem plano detalhado até serem priorizadas. Ao iniciar
qualquer uma, criar o arquivo `D<id>-<nome>.md` e mover o status no índice.

## D13 — Tags e properties

Depende: D1, D3, D18.

- Parse de tags, aliases e properties no frontmatter.
- Chips/filtro por tag no painel e/ou sidebar.
- Busca por tag.
- Edição preservando YAML; não reescrever propriedades desconhecidas.
- Testes: frontmatter inválido, tags com espaço/unicode, duplicadas, filtro,
  save/undo, cofre Obsidian.

## D14 — Imagens

Depende: D1, D2.

- Colar/arrastar imagem para a nota.
- Pasta de anexos configurável; nome seguro e colisão.
- Markdown `![alt](path)` e render no live preview.
- Limite de tamanho/tipo; placeholder em falha.
- Testes: path traversal, imagem grande, colar/arrastar, render offline.

## D15 — Daily, templates e captura

Depende: D6.

- Daily note configurável (pasta, formato, abrir hoje/ontem/amanhã).
- Templates Markdown com variáveis de data/título.
- Quick capture in-app para daily/inbox.
- Testes: nome/data, timezone, template inválido, anexar vs criar, conflito.
- Hotkey global/tray fica em D16.

## D16 — Plataforma

Depende: D6.

- W5-01: abrir com Carmem + single instance.
- W5-02: tray/hotkey global para captura rápida.
- Testes manuais por SO; CI Linux/Windows.
- Sem prometer macOS nesta entrega.

## D17 — IA

Depende: D3.

- Índice semântico local ou BYO key, com consentimento.
- Ask my vault com citação e link para a nota.
- Sugestões, duplicados, auto-tag.
- Nunca logar/enviar conteúdo sem opt-in explícito.
- Só começar depois de busca e índice estáveis.
