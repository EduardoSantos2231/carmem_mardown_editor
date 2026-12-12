# Carmem — instruções para agentes

Leia este arquivo antes de trabalhar. Ele é o contrato curto; os detalhes estão em
`docs/`.

## O projeto

Carmem é um editor Markdown desktop local-first em Go/Wails + React/CodeMirror.
As notas são arquivos `.md` em uma pasta escolhida pelo usuário. O app tem abas,
autosave, escrita atômica, wikilinks, índice do cofre, grafo direcionado e
observabilidade local.

Estado atual:

- `main` local contém abas, layout fluido, cartão de frontmatter, README e o log/banner/ErrorBoundary.
- Sem push até autorização explícita do Eduardo.
- WebKit local não roda por dependências do sistema; CI cobre Chromium + WebKit.
- Testes atuais: 103 unitários frontend e 59 E2E Chromium; suíte Go verde; lint limpo.

## Leia primeiro

1. `docs/plans/README.md` — índice das entregas, hotspots e gate de aceite.
2. O plano da sua entrega em `docs/plans/`.
3. `docs/ARQUITETURA.md` — invariantes e fluxos.
4. `docs/TESTING.md` — como testar e o checklist de review.
5. `docs/KNOWN_ISSUES.md` — dívidas abertas.

## Comandos

```bash
gofmt -l .
golangci-lint run
go vet ./...
go test -race ./...

cd frontend
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build

cd ..
wails build -tags webkit2_41
```

## Regras de trabalho

- Uma sessão = uma entrega = uma branch.
- Uma entrega contém todas as tasks sequenciais daquele objetivo; não abra duas
  sessões para partes que precisam uma da outra.
- Branch a partir da `main` local: `feat/<id>-<nome>`, `fix/<id>-<nome>`,
  `chore/<id>-<nome>` ou `docs/<id>-<nome>`.
- Sem push, sem tag, sem release sem autorização.
- Não editar arquivos owned por outra entrega. Veja hotspots no índice.
- Não adicionar dependência nova sem aprovação.
- Sem refactor, formatação ou feature extra fora do plano.
- Atualizar o plano e o índice de entregas ao começar, bloquear e concluir.
- Fora do repositório, só leia/escreva com autorização explícita do usuário.
  `/tmp/opencode` só pode ser usado se o usuário autorizar.
- Nunca logar conteúdo de notas; logs locais são para erro e contexto.

## Gate obrigatório

Nenhum merge sem **validação por subagente em contexto limpo**.

O revisor:

- não conhece a implementação anterior;
- é read-only: não altera, não commita, não mergeia;
- lê o plano, o diff e os call sites;
- roda os testes e builds relevantes;
- aceita ou rejeita com base em:
  - requisitos da entrega;
  - boas práticas;
  - não quebrar o app;
  - testes que realmente falham se o comportamento quebrar;
  - lint Go e frontend sem achados;
  - ausência de slop e de dependência desnecessária;
  - acessibilidade e segurança quando aplicável;
- retorna `APPROVED` ou `CHANGES_REQUESTED` com `arquivo:linha`, caso concreto e
  correção mínima.

Se vier `CHANGES_REQUESTED`, corrija e peça nova revisão limpa. Só então faça
merge local na `main`. O gate detalhado e o prompt de review estão em
`docs/plans/README.md`.

## Definition of Done

- [ ] requisitos do plano atendidos;
- [ ] testes no nível certo, incluindo erro;
- [ ] suíte Go, unit, E2E, build e lint verdes;
- [ ] Wails build verde;
- [ ] sem perda de dados, sem erro silencioso, sem regressão;
- [ ] acessibilidade e foco quando houver UI;
- [ ] docs e status atualizados;
- [ ] review limpo `APPROVED`.
