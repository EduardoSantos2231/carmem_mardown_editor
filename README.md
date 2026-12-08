<h1><img src="assets/icons/appicon.svg" width="44" height="44" alt="Logo do Carmem"> Carmem</h1>

Um editor de Markdown para desktop que mantém suas notas em arquivos comuns.
Escreva em abas, conecte notas com `[[Nota]]` e veja seu cofre como um mapa.
Tudo fica no seu computador.

![Editor do Carmem no tema claro, com abas, uma nota aberta e o painel de contexto](docs/images/readme/editor-light.png)

## O que você pode fazer

- Escrever com o Markdown renderizado enquanto digita, incluindo tabelas,
  tarefas e fórmulas.
- Manter várias notas abertas em abas, cada uma com seu histórico de desfazer
  e salvamento automático.
- Ligar notas com `[[wikilinks]]` e navegar de uma para outra.
- Ver o cofre como um mapa de conexões entre as notas.
- Encontrar uma nota pelo nome ou caminho com `Ctrl K`.
- Alternar entre tema claro e escuro, ajustar o zoom e recolher a barra lateral
  para ganhar espaço.
- Trabalhar offline. Suas notas são arquivos `.md` na pasta que você escolher.

Sem conta, sem nuvem e sem telemetria.

## Um olhar

### Escrever sem ruído

![Editor no tema escuro, com a barra lateral recolhida e o conteúdo usando a largura da tela](docs/images/readme/editor-dark.png)

### Um cofre que mostra suas conexões

![Mapa de conexões do cofre de exemplo, com as notas agrupadas por pasta](docs/images/readme/graph-dark.png)

## Documentação

- [Roadmap](docs/ROADMAP.md)
- [Entregas](docs/plans/README.md)
- [Funcionalidades](docs/FUNCIONALIDADES.md)
- [Arquitetura](docs/ARQUITETURA.md)
- [Problemas conhecidos](docs/KNOWN_ISSUES.md)
- [Testes](docs/TESTING.md)
- [Instruções para agentes](AGENTS.md)

## Instalação

### Windows

1. Baixe `carmem-vX.X.X-windows-amd64.zip` da página de [releases](https://github.com/EduardoSantos2231/carmem_mardown_editor/releases).
2. Extraia o arquivo ZIP.
3. Execute `carmem.exe`.

### Linux

1. Baixe `carmem-vX.X.X-linux-amd64.tar.gz` da página de [releases](https://github.com/EduardoSantos2231/carmem_mardown_editor/releases).
2. Extraia o arquivo:
   ```bash
   tar -xzf carmem-vX.X.X-linux-amd64.tar.gz
   ```
3. Execute:
   ```bash
   ./carmem
   ```
4. (Opcional) Para o ícone no launcher, copie `assets/icons/carmem.desktop` para
   `~/.local/share/applications/` e `assets/icons/icon.png` para
   `~/.local/share/icons/hicolor/256x256/apps/carmem.png`.

## Requisitos

### Linux

| Distro | Dependências |
|--------|-------------|
| Ubuntu 24.04+ / Debian | `libwebkit2gtk-4.1-dev libgtk-3-dev` |
| Fedora 40+ | `webkit2gtk4.1-devel gtk3-devel` |
| Arch | `webkit2gtk-4.1 gtk3` |

### Windows

- Windows 10/11
- WebView2 Runtime (normalmente já vem no Windows 10/11)

## Desenvolvimento

Requisitos: Go 1.26+, Node.js 20+ e Wails CLI v2.17.1.

```bash
# Instalar Wails CLI
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.1

# Clonar e entrar no projeto
git clone https://github.com/EduardoSantos2231/carmem_mardown_editor
cd carmem_mardown_editor

# Desenvolvimento com hot reload
wails dev -tags webkit2_41

# Build
wails build -tags webkit2_41
```

O app é feito com Wails, React, TypeScript, CodeMirror e Tailwind CSS.

### Testes

```bash
# Backend
go test ./...

# Frontend
cd frontend
npm test
npm run test:e2e   # Chromium; CI roda Chromium + WebKit
```

Detalhes sobre o cofre falso e como escrever testes:
[docs/TESTING.md](docs/TESTING.md).
