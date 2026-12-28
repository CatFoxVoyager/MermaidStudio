<!-- site-pointer -->
> This guide is also published at [www.mermaidstudio.net/docs](https://www.mermaidstudio.net/docs/).
<!-- /site-pointer -->

# MermaidStudio User Guide

Welcome to MermaidStudio! This guide will help you get started with creating, editing, and managing Mermaid diagrams using our modern web-based editor.

## Table of Contents

1. [Getting Started](#getting-started)
2. [Creating Your First Diagram](#creating-your-first-diagram)
3. [Working with the Editor](#working-with-the-editor)
4. [Interface Scale](#interface-scale)
5. [Using the Visual Editor](#using-the-visual-editor)
6. [AI Assistance](#ai-assistance)
7. [Managing Your Diagrams](#managing-your-diagrams)
8. [Templates and Libraries](#templates-and-libraries)
9. [Exporting and Sharing](#exporting-and-sharing)
10. [Keyboard Shortcuts](#keyboard-shortcuts)
11. [Troubleshooting](#troubleshooting)

## Getting Started

### What is MermaidStudio?

MermaidStudio is a modern web-based editor for creating and editing Mermaid diagrams. It provides:

- **Code Editor**: Syntax-highlighted code editor with live preview
- **Visual Editor**: Drag-and-drop interface for visual diagram creation
- **AI Integration**: AI-powered diagram generation and assistance
- **Multi-tab Support**: Work on multiple diagrams simultaneously
- **Version History**: Track changes and revert to previous versions
- **Template Library**: Pre-built templates for common diagrams
- **Export Options**: SVG, PNG, ASCII text, Markdown, CDN embed code, or share via link

### System Requirements

- Modern web browser (Chrome, Firefox, Safari, Edge)
- Internet connection for AI features (optional for offline use)
- No installation required - works directly in your browser

### Accessing MermaidStudio

1. Navigate to [www.mermaidstudio.net](https://www.mermaidstudio.net/)
2. The application will load directly in your browser
3. No sign-up required - start creating immediately!

## Creating Your First Diagram

### Starting a New Diagram

1. Click the **"New Diagram"** button in the top toolbar
2. A dialog asks for the diagram name (a default is pre-filled) — confirm to
   create it, cancel to abort (added in v3.2)
3. A new tab will open with an empty diagram
4. You can now start typing your Mermaid syntax

### Choosing a Diagram Type

Mermaid supports various diagram types. Here are the most common:

```mermaid
flowchart TD
    A[Start] --> B{Choose Type}
    B --> C[Flowchart]
    B --> D[Sequence Diagram]
    B --> E[Class Diagram]
    B --> F[State Diagram]
    C --> G[Process Flow]
    D --> H[Interactions]
    E --> I[Objects/Classes]
    F --> J[State Changes]
```

### Basic Mermaid Syntax

#### Flowchart
```mermaid
flowchart LR
    Start --> Process --> Decision --> End
    Decision -->|Yes| Process
    Decision -->|No| End
```

#### Sequence Diagram
```mermaid
sequenceDiagram
    participant User
    participant System
    participant Database

    User->>System: Login Request
    System->>Database: Check Credentials
    Database-->>System: Return Result
    System-->>User: Login Response
```

#### Class Diagram
```mermaid
classDiagram
    class User {
        +string name
        +string email
        +login()
        +logout()
    }
    class Order {
        +string orderId
        +Date date
        +addItem()
        +removeItem()
    }
    User "1" -- "0..*" Order : places
```

### Data Documents and Embedded Diagrams (Mermaid 13, beta)

Two families beyond the classic diagrams:

- **JSON and YAML documents** — start the body with `json` or `yaml`, then paste the document. The **JSON Diagram** and **YAML Diagram** templates in the template library are working examples. The visual editor is read-only for these families: their bodies hold arbitrary strings that the visual editor's line-based parser cannot safely rewrite, so the canvas shows a **Read-only** banner instead. The code editor and preview behave normally.
- **Embedded diagrams** — a flowchart or state diagram can host another diagram inside a `mermaid <id> { … }` block, as the **Flowchart with Embedded Diagram** and **State Diagram with Embedded Chart** templates show. Host diagrams are also read-only in the visual editor, and nesting is limited to four levels deep — a deeper block fails the render with an error card naming the nesting limit and the line.

## Working with the Editor

### The Main Interface

![MermaidStudio Interface](./images/interface.png)

The interface consists of:

1. **Top Toolbar**: Main actions and tools
2. **Sidebar**: File/folder navigation and quick access
3. **Workspace**: Editor and preview panels
4. **Status Bar**: Current status and information

### Code Editor Features

1. **Syntax Highlighting**: Mermaid syntax is highlighted for better readability
2. **Live Preview**: Updates as you type with a 300ms debounce
3. **Error Display**: Shows syntax errors in real-time
4. **Auto-completion**: Provides suggestions for Mermaid keywords

#### Using the Editor

```typescript
// Start typing your diagram code
const diagramCode = `flowchart TD
    A[Start] --> B{Condition}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
`;

// The preview updates automatically
renderDiagram(diagramCode, 'my-diagram');
```

### Click-to-Source

Click a node or edge in the preview and the editor selects the matching source range and scrolls it into view. The range flashes a temporary highlight for about two seconds, then the highlight clears and leaves the selection in place so you can edit right away. Clicking empty canvas clears the preview selection instead.

Click-to-source uses Mermaid's AST ranges for the current render. When the diagram has a syntax error there is no AST map, so a click falls back to the line-based node lookup or does nothing.

### Split View

Use the split view to see both code and preview:

- **Drag the divider** to resize panels
- **Click the fullscreen icon** for full preview
- **Toggle AI panel** on the right for assistance

### HTML Labels and Image Labels

Mermaid 13 label behavior depends on whether the html-labels plugin is active:

- **In the browser:** the html-labels plugin renders label HTML (`<b>`, `<span>`, `<br>`, …) as sanitized HTML inside the mounted label, and Mermaid emits no `HTML_NOT_RENDERED` warning. MermaidStudio runs its own SVG sanitizer again after mounting, before the diagram reaches the preview, visual editor, or export. When the plugin is not active (jsdom tests, or a CDN core-only embed), tags such as `<span>` are not rendered as HTML: they appear as escaped text in the label and Mermaid emits an `HTML_NOT_RENDERED` warning. A `<br>` tag splits the label into separate lines in both cases.
- **Image labels (`imageLabels`):** image labels are off by default. Markdown images such as `![alt](https://...)` inside a label do not load and create no image element; the text stays literal. HTML `<img>` labels are declined by the html-labels image policy, never preloaded, and fall back to escaped SVG text instead of an HTML image. An `img` shape node (`A@{ img: "data:image/png;..." }`) is unaffected and still renders its own image from the explicit data URI. Only `https` image URLs and raster `data:image/...` URIs are kept; `data:image/svg+xml` and relative image sources are stripped by the sanitizer.

## Interface Scale

The interface scale controls how large the whole app renders — editor,
preview, menus and dialogs together (added in v3.2, refined in v3.3). Open
**Interface scale…** from the top bar, or search for "scale" in the command
palette (`Ctrl/Cmd + K`).

- **Auto (default)**: before you pick a value, the app chooses a scale for
  your screen — displays between 768 and 1440 px wide get a fitted scale
  (down to 67%); anything wider or narrower stays at 100%. A one-time notice
  announces the applied scale, with a **Change** action to adjust it.
- **Presets**: a grid of 12 presets from 10% to 200% (10, 25, 50, 67, 75,
  80, 90, 100, 110, 125, 150, 200).
- **Shortcuts** (`Alt` on Windows/Linux, `Ctrl` on macOS): `+` to scale up,
  `−` to scale down, `0` to return to 100%. They stay active while typing in
  the editor and take over the browser's own zoom keys.
- Your choice persists per browser (localStorage); it is not synced between
  devices.

## Using the Visual Editor

### Accessing Visual Mode

1. Click the **"Visual Editor"** button in the toolbar
2. Switch from code view to drag-and-drop interface

### Read-Only Diagrams

Some content opens in the visual editor read-only: a banner on the canvas explains why, and nodes cannot be dragged, added or restyled.

- **JSON/YAML diagrams** — “Read-only — JSON/YAML diagrams cannot be edited visually”
- **Embedded diagrams** — “Read-only — diagrams with embedded blocks cannot be edited visually”; the whole host is locked, not just the embedded block. The preview toolbar also shows a **Read-only** pill for these diagrams.
- **Body metadata** — content using `@{…}` directives the line parser cannot fully consume

Switch to the code editor for these diagrams; the preview and every export still work.

### Creating Diagram Visually

1. **Drag Shapes** from the toolbar
2. **Connect Nodes** by dragging from connection points
3. **Edit Text** by double-clicking shapes
4. **Style Elements** using the properties panel

### Shape Toolbar

Available shapes:

- Rectangle (process)
- Circle (start/end)
- Diamond (decision)
- Parallelogram (input/output)
- Cylinder (database)

### Styling Options

- **Themes**: 23 built-in themes — the 13 official Mermaid 13 variants (Default, Dark, Redux, Redux Color, Redux Dark, Redux Dark Color, Classic, Classic Dark, Forest, Neutral, Base, Neo, Neo Dark) and 10 custom palettes. **Classic** / **Classic Dark** keep the older lavender look, so saved v12 default/dark choices migrate to that pair.
- **Hand-Drawn**: switches the v13 hand-drawn (rough) renderer on or off; a numeric **seed** keeps the sketch strokes stable between renders.
- **Colors**: Fill and stroke colors
- **Fonts**: Size, weight, and family
- **Layout**: Dagre (default), seven ELK algorithms, Tidy Tree (mindmaps) and Grid
- **Grid options** (shown while Grid is active): columns (auto or a number), row gap, column gap, cell gap, horizontal alignment (left/center/right) and vertical alignment (top/center/bottom)
- **Grid**: Snap to grid for precise alignment

## AI Assistance

### Generating Diagrams with AI

1. Click the **"AI Generate"** button (lightning icon)
2. Type a description of what you want
3. Click **"Generate"**

#### Example Prompts

```
"Create a flowchart for user registration process"
"Design a sequence diagram for e-commerce checkout"
"Generate a class diagram for a blog system"
```

### Fixing Diagrams with AI

When you encounter errors:

1. Select the error in the editor
2. Click **"Fix with AI"**
3. AI will suggest corrections
4. Accept or modify the suggestion

### Improving Diagrams

Use AI to enhance existing diagrams:

1. Select text or entire diagram
2. Click **"Improve with AI"**
3. Add instructions like:
   - "Make it more detailed"
   - "Add error handling"
   - "Include additional nodes"

## Managing Your Diagrams

### Saving and Loading

- **Auto-save**: Diagrams save automatically as you type
- **Manual Save**: Press `Ctrl+S` (Cmd+S on Mac)
- **Save As**: Click "Save As" to create a copy

### Folders and Organization

1. Use the sidebar to create folders
2. Drag diagrams between folders
3. Organize by project or diagram type

### Version History

Track changes to your diagrams:

1. Click **"Show History"**
2. View previous versions
3. Restore any version with one click

#### Features

- **50 versions retained** per diagram
- **Compare versions** side by side
- **Restore with one click**
- **Timestamps** for each version

### Tags and Search

Add tags to organize your diagrams:

```typescript
// Add tags when saving
const diagram = {
  id: 'diagram-123',
  title: 'User Registration',
  tags: ['authentication', 'flowchart', 'web']
};

// Search by tag or content
const results = searchDiagrams('registration');
```

## Templates and Libraries

### Using Templates

1. Click **"Templates"** in the toolbar
2. Browse categories:
   - Flowcharts (including hosts with embedded diagrams)
   - Sequence Diagrams
   - Class Diagrams
   - UI Mockups
   - Architecture Diagrams
   - JSON Diagram / YAML Diagram (beta)
3. Click "Use Template" to start

### Custom Templates

Save your own diagrams as templates:

1. Create a diagram you want to reuse
2. Click **"Save as Template"**
3. Add name and description
4. Access from template library

### Template Library Categories

| Category | Description | Examples |
|----------|-------------|----------|
| Flowcharts | Process flows and workflows | Registration, checkout, approval |
| Sequence | Object interactions | API calls, user journeys |
| Class | Object-oriented design | Entity models, domain models |
| UI/UX | Interface designs | Wireframes, mockups |
| Architecture | System designs | Microservices, infrastructure |
| JSON Diagram | JSON documents drawn as boxes (beta, read-only visual editor) | API response, config tree |
| YAML Diagram | YAML documents drawn as boxes (beta, read-only visual editor) | Service configuration |

## Exporting and Sharing

### Export Options

1. Click **"Export"** button
2. Choose an action:
   - **SVG**: Scalable vector graphics
   - **PNG**: Best for documents and slides (the PNG options expose the resolution scale)
   - **Export ASCII**: Downloads the diagram as plain text (`diagram_title.txt`)
   - **Copy ASCII**: Copies the same plain text for terminals or docs
   - **Copy Markdown**: A Mermaid code block for docs
   - **Copy Embed Code**: Paste-ready HTML with the pinned CDN script
   - **Copy Share Link**: A URL-encoded link to the diagram
3. Download or copy to clipboard

**Export ASCII / Copy ASCII** are offered only for the diagram families the Mermaid engine can render as text; for the other families both actions are hidden. ASCII output is a text approximation — nodes and edges are drawn with characters, so labels are abbreviated and some styling is lost. When the engine reports omissions, the dialog shows a notice; SVG and PNG keep every detail.

### Sharing Links

1. Open **Export** and choose **Copy Share Link**
2. The diagram is encoded into a URL — nothing is uploaded to a server, so there is no account, permission or password layer
3. Copy the link and share it; whoever opens it sees the same diagram source

### Embedding Diagrams

Embed diagrams in other websites:

```html
<!-- HTML Embed -->
<div class="mermaid-diagram">
  flowchart TD
    A[Start] --> B[Process] --> C[End]
</div>

<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js" integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>
<script>
  mermaid.initialize({ startOnLoad: true });
</script>
```

> **Note:** The CDN build is core-only and does not include Mermaid plugins or optional layouts (HTML labels, math, icons, hand-drawn look, interactions, ELK, grid, tidy-tree). Pasted embeds render with SVG text labels and default layouts.

## Keyboard Shortcuts

### Editor Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + S` | Save diagram |
| `Ctrl/Cmd + N` | New diagram |
| `Ctrl/Cmd + O` | Open diagram |
| `Ctrl/Cmd + F` | Find in editor |
| `Ctrl/Cmd + /` | Toggle comment |
| `Ctrl/Cmd + D` | Duplicate line |
| `Alt + ↑/↓` | Move line up/down |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Y` | Redo |

### Navigation Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + T` | New tab |
| `Ctrl/Cmd + W` | Close tab |
| `Ctrl/Cmd + 1-9` | Switch to tab |
| `Ctrl/Cmd + Tab` | Next tab |
| `Ctrl/Cmd + Shift + Tab` | Previous tab |

### AI Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + Shift + G` | Generate with AI |
| `Ctrl/Cmd + Shift + F` | Fix with AI |
| `Ctrl/Cmd + Shift + I` | Improve with AI |

### Preview Zoom Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + Scroll` | Zoom the preview panel in/out |
| `Ctrl/Cmd + +` / `Ctrl/Cmd + -` | Zoom the preview (and fullscreen preview) in/out |
| `Ctrl/Cmd + 0` | Reset zoom level (resets pan in fullscreen) |

In the fullscreen preview, plain `+` / `-` / `0` also work, drag pans the
diagram, and scroll zooms without modifiers.

### Interface Scale Shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt + +` / `Alt + −` (Ctrl on macOS) | Increase / decrease interface scale |
| `Alt + 0` (Ctrl on macOS) | Reset interface scale (100%) |

These stay active while you type in the editor.

### UI Shortcuts

| Shortcut | Action |
|----------|--------|
| `F11` | Toggle fullscreen |
| `Ctrl/Cmd + B` | Toggle sidebar |
| `Ctrl/Cmd + K` | Command palette |
| `Ctrl/Cmd + ,` | Settings |
| `Ctrl/Cmd + H` | Help |

## Troubleshooting

### Common Issues

#### Diagram Not Rendering

**Problem**: Preview shows "Syntax error" or nothing

**Solutions**:
1. Check for missing keywords (`graph`, `sequenceDiagram`, etc.)
2. Ensure proper indentation
3. Close all brackets and quotes

#### AI Not Working

**Problem**: AI features not responding

**Solutions**:
1. Check that your browser supports WebGPU (recent Chrome or Edge)
2. Wait for the first-use model download (about 2.8 GB) to finish
3. Make sure about 3.4 GB of GPU memory and enough storage are free
4. Reload the page and try again

#### Slow Performance

**Problem**: Editor is laggy

**Solutions**:
1. Close unused tabs
2. Clear browser cache
5. Disable other extensions
6. Use incognito mode

### Error Messages

#### "Invalid diagram content"

- Cause: Malformed Mermaid syntax
- Solution: The editor reports the error position — fix the syntax or the indentation

#### "Storage quota exceeded"

- Cause: Browser storage full
- Solution: Delete old diagrams (export a backup first) to free space

#### "AI model failed to load"

- Cause: WebGPU is unavailable or there is not enough free GPU memory
- Solution: Use a recent Chrome or Edge, close other GPU-heavy tabs, then reload

### Getting Help

1. **Help Menu**: Access help documentation
2. **GitHub**: Report issues on GitHub
3. **Release Notes**: See what changed in each version

### Best Practices

1. **Start Simple**: Begin with basic diagrams before complex ones
2. **Use Comments**: Add `%% comments` to explain complex parts
3. **Version Control**: Save frequently to avoid data loss
4. **Organize**: Use folders and tags to keep diagrams organized
5. **Backup**: Export important diagrams regularly

### Tips and Tricks

1. **Copy-Paste**: Diagram code is plain text, easy to copy
2. **Preview First**: Use split view to see live changes
3. **Keyboard Shortcuts**: Learn shortcuts for faster editing
4. **Template Library**: Save time with pre-built templates
5. **AI Prompts**: Be specific with AI for better results

## Next Steps

- Explore advanced Mermaid features
- Contribute to the project on GitHub
- Read the release notes to follow what is new

Happy diagramming!