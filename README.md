# Carmem

Um editor de Markdown desktop multiplataforma construído com Wails v2, React,
TypeScript e Tailwind CSS. Identidade esmeralda sóbria — Obsidian para as
conexões, Notion para o silêncio da interface.

## Destaques

- **Live preview inline** — markdown renderizado dentro do editor, linha a linha
- **Abas de notas** — várias notas abertas, com cursor/undo próprios e autosave por aba
- **`[[wikilinks]]`** — conecte notas entre si, navegue com um clique
- **Canvas / Grafo** — visualize conexões entre suas notas em um grafo interativo
- **Painel de contexto** — outline da nota, backlinks e conexões, colapsável
- **Busca** (`Ctrl K`) — por nome e caminho, com navegação por teclado
- **Sidebar em trilho** — 260px ↔ 56px, menus de contexto por clique direito
- **Identidade esmeralda** — hairline de 1px, verde como acento, Bricolage Grotesque
- **Update checker** — notificação in-app de novas versões via GitHub Releases
- **Offline-first** — o editor não depende de rede; a Bricolage vem empacotada

## Instalação

### Windows

1. Baixe `carmem-vX.X.X-windows-amd64.zip` da página de [releases](https://github.com/EduardoSantos2231/carmem_mardown_editor/releases)
2. Extraia o arquivo ZIP
3. Execute `carmem.exe`

### Linux

1. Baixe `carmem-vX.X.X-linux-amd64.tar.gz` da página de [releases](https://github.com/EduardoSantos2231/carmem_mardown_editor/releases)
2. Extraia o arquivo:
   ```bash
   tar -xzf carmem-vX.X.X-linux-amd64.tar.gz
   ```
3. Execute:
   ```bash
   ./carmem
   ```
4. (Opcional) Para ícone no lançador, copie `carmem.desktop` para `~/.local/share/applications/`.

## Requisitos

### Linux

| Distro | Dependências |
|--------|-------------|
| Ubuntu 24.04+ / Debian | `libwebkit2gtk-4.1-dev libgtk-3-dev` |
| Fedora 40+ | `webkit2gtk4.1-devel gtk3-devel` |
| Arch | `webkit2gtk-4.1 gtk3` |

### Windows
- Windows 10/11
- WebView2 Runtime (geralmente já instalado no Windows 10/11)

## Desenvolvimento

```bash
# Requisitos: Go 1.26+, Node.js 20+, Wails CLI v2.17.1

# Instalar Wails CLI
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.1

# Clonar
git clone https://github.com/EduardoSantos2231/carmem_mardown_editor
cd carmem_mardown_editor

# Desenvolvimento (hot reload)
wails dev -tags webkit2_41

# Build
wails build -tags webkit2_41
```

### Testes

```bash
# Backend
go test ./...

# Frontend
cd frontend
npm test
npm run test:e2e   # Chromium; CI cobre Chromium + WebKit
```

Detalhes, cofre falso e como escrever testes: [frontend/TESTING.md](frontend/TESTING.md).
