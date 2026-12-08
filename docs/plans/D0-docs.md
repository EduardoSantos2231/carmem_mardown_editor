# D0 — Documentação e planos

Status: review
Owner/sessão: docs/rework
Branch: `docs/d0-rework`
Base: `main`
Depende de: —
Grupo: Wave 1 (antes das features)
Arquivos owned: `AGENTS.md`, `README.md`, `docs/**`, remoção de
`frontend/TESTING.md`.

## Objetivo

Uma fonte de verdade enxuta dentro do repo, com planos por entrega e regras
seguras para sessões paralelas.

## Escopo

- consolidar `ROADMAP.md`, `TESTING.md` e planos em `docs/`;
- remover `frontend/TESTING.md` duplicado;
- enxugar `FUNCIONALIDADES.md`, `ARQUITETURA.md`, `KNOWN_ISSUES.md`;
- criar `AGENTS.md` e `docs/plans/` com dependências, hotspots e gate;
- corrigir links, remover referências obsoletas e fontes externas.

## Fora de escopo

- alterar código, testes ou workflows funcionais;
- apagar arquivos fora do repositório;
- detalhar as entregas do backlog antes de priorizá-las.

## Sequência interna

1. Estrutura e AGENTS.
2. Roadmap e testing.
3. Planos ativos e índice.
4. Enxugar docs atuais.
5. Links, fences e revisão limpa.

## Testes

- checador de links/âncoras;
- fences balanceadas;
- `git diff` só em Markdown;
- nenhuma alteração de fonte Go/TS/CSS.

## Aceite

- [ ] docs atuais refletem o app;
- [ ] toda entrega tem plano, dependência, arquivos owned e gate;
- [ ] grupos paralelos não compartilham hotspot;
- [ ] links e âncoras resolvem;
- [ ] sem referência a planos externos como fonte de verdade;
- [ ] review limpo `APPROVED`.

## Riscos

- duplicar conteúdo e criar outra fonte de verdade; o índice é a fonte;
- prometer paralelismo em arquivos compartilhados; grupos fechados e hotspots;
- docs desatualizadas; status e links são parte do aceite.

Revisão: subagente limpo, read-only; gate em [`README.md`](README.md).
