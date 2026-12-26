# MermaidStudio ⚜️

[![Version](https://img.shields.io/github/package-json/v/CatFoxVoyager/MermaidStudio?label=version&color=blue)](https://github.com/CatFoxVoyager/MermaidStudio/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/license/MIT)
[![TypeScript](https://img.shields.io/badge/typescript-7.1.2-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/vite-8.4.6-green.svg)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/tailwind-4.3.5-cyan.svg)](https://tailwindcss.com/)
[![Node](https://img.shields.io/badge/node-24.24%2B-brightgreen.svg)](https://nodejs.org/)
[![Liberapay](https://img.shields.io/badge/Liberapay-Donate-F6C915?logo=liberapay&logoColor=white)](https://liberapay.com/Jeremie/)

**🚀 Try the demo: [https://www.mermaidstudio.net/](https://www.mermaidstudio.net/)**

## 🎯 Open-Source Alternative to Mermaid Live Editor

Created by [Jérémie Dufault](https://jeremiedufault.ca)

MermaidStudio is an open-source, self-hosted Mermaid diagram editor that runs entirely locally. Create, edit, and visualize Mermaid diagrams with a modern interface featuring a code editor, drag-and-drop visual editor, and AI assistant to generate, fix, and refine your diagrams.

**Recommended as a free, self-contained alternative to the official Mermaid Live Editor.**

---

[![MermaidStudio Screenshot](./docs/images/screenshot.png)](./docs/images/screenshot.png)

## 📱 Android App

MermaidStudio is available **on Google Play** — the full Mermaid diagram editor for Android, no account required:

[![Get it on Google Play](./docs/images/google-play-badge-en.png)](https://play.google.com/store/apps/details?id=com.mermaidstudio.net)

<p float="left">
  <img src="./docs/images/app-1.png" alt="MermaidStudio Android app — code and visual editing" width="220" />
  <img src="./docs/images/app-2.png" alt="MermaidStudio Android app — live preview with the visual flowchart editor" width="220" />
  <img src="./docs/images/app-3.png" alt="MermaidStudio Android app — dark and light, local-first" width="220" />
</p>

| Capability                                                        | Android app                               | Web                       |
| ----------------------------------------------------------------- | ----------------------------------------- | ------------------------- |
| Code editor + live preview                                        | ✅ Same editor, touch-optimized           | ✅                        |
| Visual flowchart editor                                           | ✅                                        | ✅                        |
| Local library — folders, tags, templates, version history, backup | ✅ On-device, no account                  | ✅ In-browser (IndexedDB) |
| Export — SVG, PNG, Markdown, share link                           | ✅                                        | ✅                        |
| AI assistant (WebGPU, in-browser)                                 | ❌ Web-only — not in the Android v1 build | ✅                        |

_Google Play and the Google Play logo are trademarks of Google LLC._

## ✨ Features

### 🎨 Main Editor & Mermaid 13 Parity

- 📝 **CodeMirror 6 Editor** — Mermaid syntax highlighting, autocomplete, `agentflow` semantic diagnostics, diff view, and real-time preview
- 🖱️ **Visual Flowchart Editor** — Drag-and-drop canvas for creating and styling nodes, edges, and collapsible subgraphs
- 🔷 **53 Node Shapes + Icons & Images** — Full Mermaid 13 shape palette plus bundled offline Iconify packs (FontAwesome 6, Logos, MDI) and local image upload/paste nodes
- 🔗 **Edge Styling** — Arrow types, labels, edge ids, link length, six curves (Smooth, Linear, Rounded, Step, Step Before, Step After), stroke color/width/dash, label colors, native animation (fast/slow) and step playback
- 🎭 **Themes, Looks & Layout Engines** — 23 built-in themes (13 official Mermaid 13 variants, including Default/Dark and Classic/Classic Dark, plus 10 custom palettes), Hand-Drawn toggle with seed, KaTeX math, step numbers, and 10 layout options (Dagre, seven ELK algorithms, Tidy Tree, Grid)
- 🅰️ **Export ASCII / Copy ASCII** — Render supported diagram families to plain text (`.txt`) or copy the text for terminals and docs
- 🧩 **JSON/YAML Diagrams (beta)** — Draw JSON and YAML documents as diagrams; the visual editor is read-only for these families
- 🪆 **Embedded Diagrams** — Host a sub-diagram (up to four levels deep) inside a flowchart or state diagram; the visual editor is read-only for hosts
- 🎯 **Click-to-Source** — Click a node or edge in the preview to select its source range in the editor, with a temporary highlight
- 🔄 **Live & Fullscreen Preview** — Instant rendering while typing, auto-fit zoom, pan/zoom controls, and fullscreen mode
- 🔍 **UI Scale (10%–200% + Auto)** — Scale the entire interface from the top bar, command palette, or `Alt`/`Ctrl` shortcuts
- 📊 **Multi-tab Workspace** — Work on multiple diagrams simultaneously in dark or light mode
- 📱 **Mobile-First Shell** — Dedicated smartphone layout with Files/Code/Visual tabs, touch-optimized toolbars, and device-language detection

### 🤖 AI Integration

> **⚠️ Experimental** - AI features are under development. May not work as expected.

#### WebGPU In-Browser AI (Private, Free, No Server)

Run AI models directly in your browser via WebGPU — no API keys, no server, complete privacy.

- 🧠 **Gemma 4 E2B** (~2.7GB download) — One instruction-tuned model for diagram generation, modification, explanation and syntax fixing, in English and French.

The model is downloaded once and cached. Works offline after initial load.

#### Requirements

- 🖥️ **A WebGPU-capable browser** — Chrome or Edge 113+ recommended (Firefox/Safari support still experimental)
- 🎮 **A GPU with ~3.4GB of available memory** — the model runs entirely on your GPU
- 🎛️ **No API keys, no server** — inference runs entirely on your GPU; nothing ever leaves your machine

#### AI Features

- ✨ **Diagram Generation** - Create diagrams from natural language prompts
- 🔧 **AI Fix Diagram** - Automatically detect and repair syntax errors, semantic issues, and style problems with a single click
- 💡 **Diagram Enhancement** - Refine your diagrams with suggestions and improvements
- 🧠 **Reasoning Model Support** - Compatible with thinking/reasoning models (filters `<thinking>` blocks automatically)
- 📊 **Download Progress** - Real-time model download percentage for WebGPU models

### 📄 Data Management

- 💾 **Local Storage** — Persistent in-browser IndexedDB storage with zero backend (legacy localStorage data migrates automatically)
- 🗂️ **Folders & Drag-and-Drop** — Organize diagrams into folders and subfolders; drag and drop single or multi-selected diagrams into folders or back to root on desktop
- 🏷️ **Tag System & Search** — Categorize with color tags and search across both diagram titles and Mermaid source
- 📜 **Version History** — Track up to 50 snapshots per diagram with optional auto-checkpoints and diff comparison
- 📤 **Backup & Export** — Full JSON backup/import; export SVG, PNG or ASCII text (transparent background & step-number options), or copy Markdown, CDN embed code, and share links

### 🚀 Productivity Features

- 🎯 **Template Library & Official Examples** — Built-in templates, official Mermaid examples (`@mermaid-js/examples`), and user-saved custom templates
- ⌨️ **Command Palette & Focus Mode** — Fast keyboard navigation (`Ctrl+K`), keyboard shortcuts, and distraction-free focus mode
- 📝 **Explicit Naming Dialog** — Name new diagrams at creation time with a one-click default title
- 🌐 **Internationalization** — Full English and French (`en` / `fr`) interface

## 🚀 Quick Start

### Option 1: pnpm / npm (Recommended for Development)

```bash
# Clone the repository
git clone https://github.com/CatFoxVoyager/MermaidStudio.git
cd MermaidStudio

# Install dependencies (pnpm 10 is the canonical package manager; npm >= 10 also works)
pnpm install

# Start development server (port 5173)
pnpm run dev
```

Application will be available at **http://localhost:5173**

### Option 2: Docker (Recommended for Production)

```bash
# Build and start container (maps host port 3000 to nginx port 80)
docker build -f docker/Dockerfile -t mermaid-studio .
docker run -p 3000:80 mermaid-studio
```

Application will be available at **http://localhost:3000**

### Option 3: Docker Compose (Simplest)

```bash
# Start with Docker Compose
docker compose -f docker/docker-compose.yml up -d
```

Application will be available at **http://localhost:3000**

---

## 📦 Installation

### Prerequisites

- **Node.js**: 24.24 or higher on the 24.x line (`engines`: `^24.24.0`)
- **Package manager**: pnpm 10 (canonical, `pnpm-lock.yaml` committed) or npm 10.9.11+
- **Docker** (optional): Docker Desktop or Docker Engine

### pnpm / npm Method

```bash
# Clone the repository
git clone https://github.com/CatFoxVoyager/MermaidStudio.git
cd MermaidStudio

# Install dependencies
pnpm install

# No environment variables are required (fully client-side)

# Start development server
pnpm run dev
```

### Docker Method

```bash
# Clone the repository
git clone https://github.com/CatFoxVoyager/MermaidStudio.git
cd MermaidStudio

# Build image
docker build -f docker/Dockerfile -t mermaid-studio .

# Run container
docker run -d -p 3000:80 --name mermaid-studio mermaid-studio
```

### Production Build

```bash
# pnpm
pnpm run build
pnpm run preview

# Docker
docker build -f docker/Dockerfile -t mermaid-studio:prod .
```

---

## 🌐 Browser support

MermaidStudio targets **evergreen browsers that ship ES2024** — the practical floor for the Mermaid 13 bundle:

| Browser        | Minimum version |
| -------------- | --------------- |
| Chrome / Edge  | 115+            |
| Firefox        | 118+            |
| Safari (macOS) | 17.4+           |
| iOS Safari     | 17.4+           |

**Below the floor:** the application bundle — and Mermaid 13 itself — uses ES2024+ syntax with **no transpilation or polyfill fallback**. On older browsers (including iOS ≤ 17.3) the bundle **fails to parse** rather than degrading gracefully: the app does not load, with no partial functionality. This is a deliberate trade-off — a lower build target could not fix Mermaid 13's own modern syntax.

**E2E coverage:** the Playwright suite is green on **Chromium + Firefox** (desktop Chromium, desktop Firefox and mobile Chromium). WebKit stays in the declared chromium/firefox/webkit matrix and in the minimum-version table above, but its E2E suite has known debt that is not fixed yet.

Developers: see [docs/developer-guide/browser-support.md](./docs/developer-guide/browser-support.md) for the technical detail (build target, the E2E ×3 browser matrix, the WebKit known debt, and the planned dynamic-import fallback, FR-03).

---

## 🤖 AI Configuration

AI runs entirely in your browser via WebGPU — there is no server and no API key to configure.

1. Open the AI panel (⚡ button in the toolbar)
2. Send a message — the first request downloads the model (`gemma-4-E2B-it-q4f16_1-MLC`, ~2.7GB, once)
3. Generate, fix, and refine diagrams — works offline afterwards

> **Requirements**: a WebGPU-capable browser (Chrome/Edge 113+ recommended). The Vite dev/preview server and the Vercel deployment (`vercel.json`) send the `COOP`/`COEP` cross-origin-isolation headers. The Docker image's `docker/nginx.conf` does **not** send them yet — add them there if you self-host and use the AI.

---

## 🎯 Usage Examples

### Creating a Flowchart

```mermaid
flowchart TD
    A[Start] --> B{Is user logged in?}
    B -->|Yes| C[Show Dashboard]
    B -->|No| D[Show Login Screen]
    C --> E[End]
    D --> E
```

### AI Generation

Click the AI (⚡) button in the toolbar and type:

```
Create a flowchart for a user registration process with email verification
```

The AI will automatically generate the corresponding Mermaid diagram.

---

## 🐳 Docker

### Ports

- **Development (`pnpm run dev`)**: `5173` (Vite dev server)
- **Docker Production**: `3000` on host → `80` inside the nginx container

### Multi-stage Dockerfile (`docker/Dockerfile`)

The project uses an optimized multi-stage build:

1. **Build stage**: Installs dependencies with `pnpm@10` and compiles the application with Vite
2. **Production stage**: Serves static files with nginx (`docker/nginx.conf`) on port `80`

### Useful Commands

```bash
# Build image
docker build -f docker/Dockerfile -t mermaid-studio .

# Run container
docker run -d -p 3000:80 --name mermaid-studio mermaid-studio

# View logs
docker logs -f mermaid-studio

# Stop and remove
docker stop mermaid-studio
docker rm mermaid-studio
```

---

## 🛠️ Development

### Project Structure

```
src/
├── components/          # React components organized by feature
│   ├── ai/              # In-browser AI assistant panel
│   ├── editor/          # CodeMirror 6 editor, tabs, workspace, diff view
│   ├── layout/          # Desktop & mobile shell layouts, modal provider
│   ├── mobile/          # Mobile top bar and menu sheet
│   ├── modals/          # Modals (diagram, settings/themes, tools)
│   ├── preview/         # Live preview, fullscreen, node/edge/subgraph style panels
│   ├── shared/          # Reusable UI (Modal, Toast, ContextMenu, Shape/Icon pickers, UI Scale)
│   ├── sidebar/         # File browser sidebar with desktop drag-and-drop
│   └── visual/          # Drag-and-drop visual flowchart editor
├── constants/           # Themes, templates, official examples, fonts
├── hooks/               # Custom React hooks (app state, AI, tabs, scale, mobile shell)
├── i18n/                # i18next translations (en, fr)
├── lib/
│   ├── editor/          # CodeMirror view registry & history actions
│   └── mermaid/         # Mermaid 13 rendering, plugins, shapes, layouts, icon packs, diagnostics
├── services/
│   ├── ai/              # AI provider (in-browser WebGPU/MLC)
│   └── storage/         # IndexedDB persistence
├── types/               # TypeScript types
└── utils/               # Sanitization, export media, UI scale, encryption, helpers
```

### Available Scripts

```bash
# Development (port 5173)
pnpm run dev

# Production build (sitemap + type-check + vite build)
pnpm run build

# Preview production build
pnpm run preview

# Quality
pnpm run lint           # OxLint (oxlint src)
pnpm run lint:fix       # OxLint auto-fix
pnpm run type-check     # TypeScript check
pnpm run format         # Prettier write
pnpm run format:check   # Prettier check

# Tests
pnpm test               # Unit tests (Vitest)
pnpm run test:coverage  # Code coverage
pnpm run test:e2e       # Playwright E2E tests
```

### Tech Stack

| Dependency                    | Version           | Description                                                  |
| ----------------------------- | ----------------- | ------------------------------------------------------------ |
| **React**                     | 19.3.1            | UI framework                                                 |
| **TypeScript**                | 7.1.2             | Static typing                                                |
| **Vite**                      | 8.4.6             | Build and dev server                                         |
| **Tailwind CSS**              | 4.3.5             | Utility-first CSS framework                                  |
| **Mermaid**                   | 13.0.0            | Diagram rendering (+ plugins & ELK, Tidy Tree, Grid layouts) |
| **CodeMirror**                | 6                 | Code editor                                                  |
| **@mlc-ai/web-llm**           | 0.2.86 (vendored) | In-browser WebGPU inference                                  |
| **@huggingface/transformers** | 4.3.2             | ONNX/Transformer models in browser                           |
| **OxLint**                    | 1.99.0            | Fast JS/TS linter                                            |
| **Node.js / pnpm**            | ^24.24.0 / 10     | Required runtime and package manager                         |

---

## 🔌 Configuration

No environment variables are required: the app is fully client-side, and the only AI provider is in-browser WebGPU/MLC, so there are no API keys to set.

> `.env.example` still lists `VITE_*` keys for cloud and local AI providers (OpenAI, Anthropic, Ollama, LM Studio, …). Those providers are **not wired into the current code**; the keys are ignored.

### Ports

| Context                          | Port      | Description                            |
| -------------------------------- | --------- | -------------------------------------- |
| **Development (`pnpm run dev`)** | 5173      | Vite dev server                        |
| **Docker Production**            | 3000 → 80 | Host port 3000 mapped to nginx port 80 |

---

## 📚 Documentation

- [Tech Stack](./docs/TECH_STACK.md) - Dependency details
- [User Guide](./docs/user-guide/README.md) - Complete documentation
- [Architecture](./docs/architecture/README.md) - System architecture
- [Tutorials](./docs/user-guide/tutorials.md) - Step-by-step guides
- [Contribution](./CONTRIBUTING.md) - How to contribute

---

## 🤝 Contributing

**🙌 We warmly welcome your contributions!**

MermaidStudio is an active open-source project. Whether you're a developer, designer, or just passionate, your help is valuable!

### How to contribute?

1. **Fork the project**

   ```bash
   git clone https://github.com/CatFoxVoyager/mermaidstudio.git
   ```

2. **Create a branch**

   ```bash
   git checkout -b feature/your-feature
   ```

3. **Make your changes**

   ```bash
   # Commit with a clear message
   git commit -m 'feat: add amazing feature'
   ```

4. **Push and create a Pull Request**
   ```bash
   git push origin feature/your-feature
   # Open a PR on GitHub
   ```

### 🌟 Areas where we need help

- 🐛 **Bug reports** - Report issues you encounter
- 💡 **New features** - Propose ideas or implement them
- 📝 **Documentation** - Improve guides and tutorials
- 🎨 **Design/UI** - Contribute to a better interface
- 🧪 **Tests** - Add tests to improve stability
- 🌍 **Translations** - Help internationalize the application

### ⚡ Quick Wins (Simple PR ideas)

- Fix typos in documentation
- Improve error messages
- Add diagram examples
- Optimize performance
- Add unit tests

**See [CONTRIBUTING.md](./CONTRIBUTING.md) for more details.**

---

## 🧪 Tests

```bash
# Unit tests (Vitest)
pnpm test

# E2E tests (Playwright)
pnpm run test:e2e

# Coverage
pnpm run test:coverage
```

---

## 🚀 Deployment

### Vercel (Recommended)

1. Connect your GitHub repository to Vercel
2. Deploy — no environment variables needed (fully client-side)
3. Automatically deploy on `main` push

### Other Platforms

- **Netlify / other static hosts**: serve the Vite `dist/` build. For the in-browser AI, also send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (as `vercel.json` does).
- **Docker**: Multi-stage image provided

---

## 📊 Performance

- **Initial load**: ~215 kB gzipped (the JS and CSS referenced by `index.html`)
- **On demand**: the Mermaid engine, ELK and other layouts, plugins, icon packs, editor features and the AI runtime are separate chunks, loaded only when first needed

---

## 🔒 Security

- **XSS protection**: Mermaid runs at `securityLevel: 'strict'`, and all SVG output is sanitized with DOMPurify (Mermaid 13's SMIL edge animation is allowlisted attribute by attribute)
- **Validation**: Content validated before processing
- **No API keys**: AI runs in-browser via WebGPU — nothing sensitive to store or leak
- **Headers**: `COOP`/`COEP` cross-origin isolation and a report-only Content-Security-Policy on Vercel; the Docker nginx config sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`

---

## 🐛 Troubleshooting

### Port already in use

```bash
# Development (port 5173)
pnpm run dev

# If 5173 is busy, Vite will automatically use an available port

# Docker (port 3000)
# Check what's using the port
netstat -ano | findstr :3000  # Windows
lsof -i :3000                 # macOS/Linux
```

### AI features not working

- ⚠️ **AI is experimental** - May not work as expected
- Check that your browser supports WebGPU (see `chrome://gpu` in Chrome/Edge)
- The first model download is large (~2.7GB) — check your connection and free disk space
- Serve the app over HTTPS or localhost — WebGPU and SharedArrayBuffer require a secure context

### Build errors

- **Node.js version**: Ensure you have Node.js 24.24+ (24.x) and pnpm 10
- **Clean**: `rm -rf node_modules && pnpm install`
- **Check**: `pnpm run type-check`

---

## 📝 License

This project is licensed under MIT - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [Mermaid](https://mermaid.js.org/) - Diagram library
- [CodeMirror](https://codemirror.net/) - Code editor
- [Radix UI](https://www.radix-ui.com/) - Headless UI components
- [Tailwind CSS](https://tailwindcss.com/) - CSS framework
- [MLC Web-LLM](https://github.com/mlc-ai/mlc-llm) - In-browser WebGPU inference
- [Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it) - In-browser AI model (instruction-tuned)
- [Mermaid Text-to-Diagram Dataset](https://huggingface.co/datasets/SpongeBOB9684/mermaid-text-to-diagram)

---

Created with ❤️ by [Jérémie Dufault](https://jeremiedufault.ca)

📧 [Email](mailto:rlc9rl0ut@mozmail.com)
🌐 [Website](https://jeremiedufault.ca)
💜 [Donate on Liberapay](https://liberapay.com/Jeremie/)
