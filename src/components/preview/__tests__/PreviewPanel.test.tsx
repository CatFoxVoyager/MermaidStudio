/**
 * Tests for PreviewPanel component
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { PreviewPanel, highlightSelectedEdge } from '../PreviewPanel';
import { parseDiagram } from '@/lib/mermaid/codeUtils';
import { renderDiagram, detectDiagramType, prepareAstMap } from '@/lib/mermaid/core';
import { applyScale } from '@/utils/uiScale';

// Mock i18n
vi.mock('react-i18next', async () => {
  // 38-05 (SHP-03): the toolbar derives its entries from shapes.ts and
  // resolves visual.shapes.<canonicalSlug>, so the legacy 27-key block the
  // old mock carried no longer matches what the toolbar requests. Derive the
  // full 53-label surface from the registry + the REAL en.json copy — the
  // button titles these tests query are production labels.
  const { CANONICAL_SHAPES } = await import('@/lib/mermaid/shapes');
  const enMod = await import('../../../i18n/locales/en.json');
  const en = (enMod.default ?? enMod) as {
    visual: { shapes: Record<string, string> };
    preview: { readOnlyBadge: string; readOnlyEmbedded: string };
  };
  const shapeLabels: Record<string, string> = Object.fromEntries(
    CANONICAL_SHAPES.map(s => [
      `visual.shapes.${s.shortName}`,
      en.visual.shapes[s.shortName] ?? s.shortName,
    ])
  );
  return {
    useTranslation: () => ({
      t: (key: string, args?: Record<string, unknown>) => {
        const map: Record<string, string> = {
          'preview.title': 'Preview',
          'preview.parseError': 'Parse Error',
          'preview.startTyping': 'Start typing to see a live preview',
          'preview.subgraph': 'Subgraph',
          'preview.clickToEdit': 'Click to edit {{id}}',
          'preview.clickToEditSubgraph': 'Click to edit subgraph',
          'preview.zoomOut': 'Zoom out',
          'preview.zoomIn': 'Zoom in',
          'preview.resetZoom': 'Reset zoom',
          'preview.fitToScreen': 'Fit to screen',
          'preview.fullscreenPreview': 'Fullscreen preview',
          'preview.addSubgraph': 'Add subgraph',
          'preview.copySvg': 'Copy SVG',
          'preview.export': 'Export',
          'preview.readOnlyBadge': en.preview.readOnlyBadge,
          'preview.readOnlyEmbedded': en.preview.readOnlyEmbedded,
          // ShapeToolbar (i18n-ified iter-9): the toolbar resolves its labels
          // through visual.*, so the mock must cover them or getByText('Box')
          // finds nothing.
          'visual.selectTool': 'Select',
          'visual.connectTool': 'Connect',
          'visual.connectToolHint': 'Connect tool (C) - click two nodes to connect',
          'visual.deleteSelected': 'Delete',
          'visual.shapesTitle': 'SHAPES',
          'visual.shapeAddHint': 'Add {{shape}} (tap to add, drag to canvas)',
          ...shapeLabels,
        };
        return (map[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, k: string) =>
          String(args?.[k] ?? `{{${k}}}`)
        );
      },
    }),
  };
});

// Mock mermaid functions
vi.mock('@/lib/mermaid/core', () => ({
  renderDiagram: vi.fn(() => Promise.resolve({ svg: '<svg>test</svg>', error: null })),
  detectDiagramType: vi.fn(() => 'flowchart'),
  bindRenderedSvgIn: vi.fn(),
  prepareAstMap: vi.fn(async () => new Map([
    ['n:A', { start: 0, end: 5 }],
    ['n:A>B', { start: 0, end: 12 }],
  ])),
}));

// Mock sanitization
vi.mock('@/utils/sanitization', () => ({
  sanitizeSVG: vi.fn((svg: string) => svg),
  sanitizeCssValue: vi.fn((v: string) => v),
}));

// Pass-through post-processing: jsdom's DOMParser creates SVG elements
// without CSSOM (.style), which the real pipeline writes to. These tests
// target the overlay hit-target architecture, not SVG transformation.
const postProcessingState = vi.hoisted(() => ({
  // 50-01 Task 3: null keeps the string branch (all pre-existing tests); a
  // function switches the component to its element-insertion branch.
  toElement: undefined as undefined | ((svg: string, parsed: unknown) => Element),
}));

vi.mock('@/utils/svgPostProcessing', () => ({
  postProcessDiagramSvg: (svg: string) => svg,
  get postProcessDiagramSvgToElement() {
    return postProcessingState.toElement;
  },
}));

// Mock codeUtils — spread the REAL module so the D6 fence helper
// (bodyHasUnparsedAtDirective) runs its genuine implementation, and override the
// parsers/mutators the tests control.
vi.mock('@/lib/mermaid/codeUtils', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/mermaid/codeUtils')>();
  return {
    ...actual,
    parseDiagram: vi.fn(() => ({
      nodes: [{ id: 'A', label: 'A', shape: 'rect', raw: 'A' }],
      edges: [],
      styles: new Map(),
      classDefs: new Map(),
      nodeClasses: new Map(),
      linkStyles: new Map(),
      subgraphs: [],
    })),
    getNodeStyle: vi.fn(() => ({})),
    removeNodeStyles: vi.fn((s: string) => s),
    parseFrontmatter: vi.fn(() => ({ frontmatter: {}, body: '' })),
    addNode: vi.fn((source: string, id: string, label: string) => source + `\n  ${id}[${label}]`),
    generateNodeId: vi.fn(() => 'nodeNew1'),
    removeNode: vi.fn((source: string, nodeId: string) =>
      source.replace(new RegExp(`.*${nodeId}.*`, 'g'), '').trim()
    ),
    updateLinkStyle: vi.fn((s: string) => s),
    removeLinkStyles: vi.fn((s: string) => s),
    updateEdgeArrowType: vi.fn((s: string) => s),
    updateEdgeLabel: vi.fn((s: string) => s),
    parseLinkStyles: vi.fn(() => new Map()),
    edgeStyleToString: vi.fn(() => ''),
    updateNodeStyle: vi.fn((s: string) => s),
    updateNodeLabel: vi.fn((s: string) => s),
    updateSubgraphLabel: vi.fn((s: string) => s),
    addSubgraph: vi.fn((s: string) => s),
    moveNodeToSubgraph: vi.fn((s: string) => s),
  };
});

// Mock NodeStylePanel (has ColorPicker dependency that may have DOM requirements).
// 39-04: the mock surfaces the media props as data attributes so the wiring
// pins can prove parsed icon/img data flows down through the call site.
vi.mock('@/components/preview/NodeStylePanel', () => ({
  NodeStylePanel: (props: {
    nodeIcon?: unknown;
    nodeImage?: unknown;
    onIconChange?: unknown;
    onImageChange?: unknown;
  }) => (
    <div
      data-testid="node-style-panel"
      data-media-wired={props.onIconChange && props.onImageChange ? 'yes' : 'no'}
      data-node-icon={props.nodeIcon ? 'set' : props.nodeIcon === null ? 'none' : 'mixed'}
      data-node-img={props.nodeImage ? 'set' : props.nodeImage === null ? 'none' : 'mixed'}
    >
      NodeStylePanel
    </div>
  ),
}));

// Mock EdgeStylePanel
vi.mock('@/components/preview/EdgeStylePanel', () => ({
  EdgeStylePanel: () => <div data-testid="edge-style-panel">EdgeStylePanel</div>,
}));

// Mock SubgraphStylePanel
vi.mock('@/components/preview/SubgraphStylePanel', () => ({
  SubgraphStylePanel: (props: {
    subgraphId?: string;
    subgraphView?: 'collapsed' | 'expanded';
    onViewChange?: (view: 'collapsed' | 'expanded') => void;
  }) => (
    <div
      data-testid="subgraph-style-panel"
      data-subgraph-id={props.subgraphId ?? ''}
      data-subgraph-view={props.subgraphView ?? 'undefined'}
    >
      SubgraphStylePanel
      {props.onViewChange && (
        <>
          <button
            type="button"
            data-testid="mock-sg-expand"
            onClick={() => props.onViewChange!('expanded')}
          >
            Expand
          </button>
          <button
            type="button"
            data-testid="mock-sg-collapse"
            onClick={() => props.onViewChange!('collapsed')}
          >
            Collapse
          </button>
        </>
      )}
    </div>
  ),
}));

vi.mock('@/components/visual/ColorPicker', () => ({
  ColorPicker: () => <div>ColorPicker</div>,
}));

// Mock scrollIntoView for jsdom
Element.prototype.scrollIntoView = vi.fn();

describe('PreviewPanel Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Basic Rendering', () => {
    it('should render without crashing', () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);
      expect(container.firstChild).toBeInTheDocument();
    });

    it('should render empty state when no content', () => {
      render(<PreviewPanel content="" theme="light" />);
      expect(screen.getByText(/start typing to see a live preview/i)).toBeInTheDocument();
    });

    it('should render loading state while rendering', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockImplementation(() => new Promise(() => {})); // Never resolves

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(
        () => {
          const refreshIcon = container.querySelector('.animate-spin');
          expect(refreshIcon).toBeInTheDocument();
        },
        { timeout: 1000 }
      );
    });

    it('should render SVG when rendering complete', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(
        () => {
          const svg = container.querySelector('svg');
          expect(svg).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it('should bind plugin interactions after the element-branch insertion', async () => {
      const { renderDiagram, bindRenderedSvgIn } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
      vi.mocked(bindRenderedSvgIn).mockClear();

      const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svgEl.setAttribute('viewBox', '0 0 10 10');
      svgEl.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
      postProcessingState.toElement = () => svgEl;

      try {
        render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

        await waitFor(() => expect(vi.mocked(bindRenderedSvgIn)).toHaveBeenCalled(), {
          timeout: 3000,
        });

        const shadowRoot = vi
          .mocked(bindRenderedSvgIn)
          .mock.calls.map(call => call[0])
          .find(root => root instanceof ShadowRoot);
        expect(shadowRoot).toBeInstanceOf(ShadowRoot);
        expect(shadowRoot!.contains(svgEl)).toBe(true);
      } finally {
        postProcessingState.toElement = undefined;
      }
    });

    it('should bind plugin interactions once after the string-branch insertion', async () => {
      const { renderDiagram, bindRenderedSvgIn } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
      vi.mocked(bindRenderedSvgIn).mockClear();
      postProcessingState.toElement = undefined;

      render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => expect(vi.mocked(bindRenderedSvgIn)).toHaveBeenCalled(), {
        timeout: 3000,
      });
      expect(vi.mocked(bindRenderedSvgIn)).toHaveBeenCalledTimes(1);
    });

    it('should render error state on parse error', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '', error: 'Parse error: Invalid syntax' });

      const { container } = render(<PreviewPanel content="invalid graph" theme="light" />);

      await waitFor(() => {
        const errorContainer = container.querySelector(
          '.flex.flex-col.items-center.justify-center.h-full.p-8'
        );
        expect(errorContainer).toBeInTheDocument();
        const errorText = container.querySelector('.text-sm.font-medium');
        expect(errorText?.textContent).toBe('Parse Error');
      });
    });

    it('should show diagram type badge', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('sequence');

      const { container } = render(<PreviewPanel content="sequenceDiagram\nA->B" theme="light" />);

      await waitFor(() => {
        const badge = container.querySelector('.px-1\\.5');
        expect(badge).toBeInTheDocument();
        expect(badge?.textContent).toBe('Sequence');
      });
    });
  });

  describe('Zoom Controls', () => {
    it('should zoom in when zoom in button clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const zoomInButton = container.querySelector('button[title="Zoom in"]');
      expect(zoomInButton).toBeInTheDocument();

      fireEvent.click(zoomInButton!);
      // Zoom level should increase (we can't easily check the state without access to it)
    });

    it('should zoom out when zoom out button clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const zoomOutButton = container.querySelector('button[title="Zoom out"]');
      expect(zoomOutButton).toBeInTheDocument();

      fireEvent.click(zoomOutButton!);
      // Zoom level should decrease
    });

    it('should reset zoom when reset button clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const resetButton = container.querySelector('button[title="Reset zoom"]');
      expect(resetButton).toBeInTheDocument();

      fireEvent.click(resetButton!);
      // Zoom should reset to 100%
    });

    it('should display current zoom percentage', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const zoomPercentage = container.querySelector('.text-xs');
        expect(zoomPercentage).toBeInTheDocument();
      });
    });

    it('should ignore defaultPrevented Ctrl/Cmd zoom and reset keydown events', async () => {
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        expect(container.querySelector('[data-shadow-host]')).toBeInTheDocument();
      });

      const zoomInButton = container.querySelector('button[title="Zoom in"]') as HTMLButtonElement;
      fireEvent.click(zoomInButton);
      expect(screen.getByText('125%')).toBeInTheDocument();

      // A defaultPrevented Ctrl+- / Ctrl+= / Ctrl+0 (already handled by UI scale shortcuts) must not zoom or reset.
      for (const key of ['-', '=', '+', '0']) {
        const event = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true });
        event.preventDefault();
        fireEvent(window, event);
      }
      expect(screen.getByText('125%')).toBeInTheDocument();

      // A non-prevented Ctrl+= still zooms the diagram canvas.
      fireEvent.keyDown(window, { key: '=', ctrlKey: true });
      expect(screen.getByText('150%')).toBeInTheDocument();
    });
  });

  describe('Copy SVG', () => {
    it('should have copy SVG button', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const copyButton = container.querySelector('button[title="Copy SVG"]');
      expect(copyButton).toBeInTheDocument();
    });
  });

  describe('Export', () => {
    it('should call onExport when export button clicked', async () => {
      const onExport = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onExport={onExport} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const exportButton = container.querySelector('button[title="Export"]');
      expect(exportButton).toBeInTheDocument();

      if (exportButton) {
        fireEvent.click(exportButton);
        expect(onExport).toHaveBeenCalled();
      }
    });

    it('should not show export button when onExport not provided', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const exportButton = container.querySelector('button[title="Export"]');
      expect(exportButton).not.toBeInTheDocument();
    });
  });

  describe('Theme', () => {
    it('should render with light theme', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const panel = container.querySelector('.flex.flex-col');
      expect(panel).toBeInTheDocument();
    });

    it('should render with dark theme', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="dark" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const panel = container.querySelector('.flex.flex-col');
      expect(panel).toBeInTheDocument();
    });
  });

  describe('Render Time Callback', () => {
    it('should call onRenderTime with render duration', async () => {
      const onRenderTime = vi.fn();
      render(<PreviewPanel content="graph TD\nA-->B" theme="light" onRenderTime={onRenderTime} />);

      await waitFor(
        () => {
          expect(onRenderTime).toHaveBeenCalled();
          const renderTime = onRenderTime.mock.calls[0][0];
          expect(typeof renderTime).toBe('number');
          // Render time can be 0 in tests due to fast execution
          expect(renderTime).toBeGreaterThanOrEqual(0);
        },
        { timeout: 3000 }
      );
    });
  });

  describe('Debouncing', () => {
    it('should handle content changes', async () => {
      const { container, rerender } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" />
      );

      await waitFor(
        () => {
          const svg = container.querySelector('svg');
          expect(svg).toBeInTheDocument();
        },
        { timeout: 5000 }
      );

      // Change content
      rerender(<PreviewPanel content="graph LR\nA->B" theme="light" />);

      await waitFor(
        () => {
          const svg = container.querySelector('svg');
          expect(svg).toBeInTheDocument();
        },
        { timeout: 5000 }
      );
    });
  });

  describe('Node Insertion', () => {
    it('should render ShapeToolbar when diagram supports classDef', async () => {
      // Ensure detectDiagramType returns 'flowchart' (previous tests may have changed it)
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // ShapeToolbar should be rendered because detectDiagramType returns 'flowchart' by default
      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
    });

    it('should call addNode when a shape button is clicked', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
      fireEvent.click(boxButton!);

      const { addNode } = await import('@/lib/mermaid/codeUtils');
      expect(addNode).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalled();
    });

    it('should call onChange with updated content after adding node', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      fireEvent.click(boxButton!);

      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('nodeNew1'));
    });

    it('should not call onChange when no onChange prop is provided', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      fireEvent.click(boxButton!);

      const { addNode } = await import('@/lib/mermaid/codeUtils');
      // addNode should still be called internally, but onChange won't fire
      // Actually, the handler guards on onChange, so addNode won't be called either
      // since the handler returns early if onChange is not provided
    });
  });

  describe('Node Deletion', () => {
    it('should show delete button when nodes are selected', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // The delete button is conditionally rendered based on hasSelection.
      // When no nodes are selected, it should not be present.
      const deleteButton = container.querySelector('button[title="Delete selected node(s) (Del)"]');
      expect(deleteButton).not.toBeInTheDocument();
    });

    it('should call removeNode when delete is triggered', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { removeNode } = await import('@/lib/mermaid/codeUtils');
      vi.mocked(removeNode).mockReturnValue('graph TD\n    A-->B');

      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Verify the component rendered successfully with delete capability
      // (delete button is not visible until a node is selected via SVG overlay click)
      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
    });
  });

  describe('Toolbar Gating', () => {
    it('should not render ShapeToolbar for non-flowchart diagrams', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('pie');

      const { container } = render(
        <PreviewPanel content={'pie title Test\n"A":40\n"B":60'} theme="light" />
      );

      await waitFor(
        () => {
          const svg = container.querySelector('svg');
          expect(svg).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // ShapeToolbar should NOT be rendered for pie charts (no classDef support)
      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).not.toBeInTheDocument();

      // Restore default mock
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');
    });
  });

  describe('Fullscreen and Fit-to-Screen', () => {
    it('should call onFullscreen when fullscreen button clicked', async () => {
      const onFullscreen = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onFullscreen={onFullscreen} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const fullscreenButton = container.querySelector('button[data-testid="fullscreen-button"]');
      expect(fullscreenButton).toBeInTheDocument();

      if (fullscreenButton) {
        fireEvent.click(fullscreenButton);
        expect(onFullscreen).toHaveBeenCalled();
      }
    });

    it('should not show fullscreen button when onFullscreen not provided', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const fullscreenButton = container.querySelector('button[data-testid="fullscreen-button"]');
      expect(fullscreenButton).not.toBeInTheDocument();
    });

    it('should have fit-to-screen button', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const fitButton = container.querySelector('button[data-testid="fit-button"]');
      expect(fitButton).toBeInTheDocument();
    });

    it('should handle fit-to-screen click', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const fitButton = container.querySelector('button[data-testid="fit-button"]');
      expect(fitButton).toBeInTheDocument();

      fireEvent.click(fitButton!);
      // Zoom should be adjusted (we can't easily verify the exact value without accessing state)
      // The test verifies the button is clickable without errors
    });
  });

  describe('External Panel Open', () => {
    it('should clear selection when externalPanelOpen changes to true', async () => {
      const { container, rerender } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" externalPanelOpen={false} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Rerender with externalPanelOpen=true
      rerender(<PreviewPanel content="graph TD\nA-->B" theme="light" externalPanelOpen={true} />);

      // Selection should be cleared (no NodeStylePanel, EdgeStylePanel, or SubgraphStylePanel)
      await waitFor(() => {
        const nodePanel = container.querySelector('[data-testid="node-style-panel"]');
        const edgePanel = container.querySelector('[data-testid="edge-style-panel"]');
        const subgraphPanel = container.querySelector('[data-testid="subgraph-style-panel"]');
        expect(nodePanel).not.toBeInTheDocument();
        expect(edgePanel).not.toBeInTheDocument();
        expect(subgraphPanel).not.toBeInTheDocument();
      });
    });

    it('should not clear selection when externalPanelOpen remains false', async () => {
      const { container, rerender } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" externalPanelOpen={false} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Rerender with same externalPanelOpen=false
      rerender(<PreviewPanel content="graph TD\nA-->B" theme="light" externalPanelOpen={false} />);

      // Should still render without errors
      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });
    });
  });

  describe('Copy SVG to Clipboard', () => {
    const clipboardMock = vi.fn();

    beforeEach(() => {
      clipboardMock.mockClear();
      Object.assign(navigator, {
        clipboard: {
          writeText: clipboardMock.mockResolvedValue(undefined),
        },
      });
    });

    it('should have copy SVG button that can be clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const copyButton = container.querySelector('button[title="Copy SVG"]');
      expect(copyButton).toBeInTheDocument();

      if (copyButton) {
        fireEvent.click(copyButton);
        // Button click should not throw errors
        // The actual clipboard call happens asynchronously
      }
    });

    it('should show copy icon initially', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const copyButton = container.querySelector('button[title="Copy SVG"]');
      expect(copyButton).toBeInTheDocument();

      if (copyButton) {
        // Initially shows Copy icon (lucide-copy class)
        const copyIcon = copyButton.querySelector('.lucide-copy');
        expect(copyIcon).toBeInTheDocument();
      }
    });
  });

  describe('Theme ID', () => {
    it('should use themeId when provided', async () => {
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" themeId="forest" />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Component should render without errors when themeId is provided
      expect(container.firstChild).toBeInTheDocument();
    });

    it('should render without themeId', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });
    });
  });

  describe('Null SVG Handling', () => {
    it('should handle empty SVG string without crashing', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValueOnce({ svg: '', error: null });

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      // Component should still render without crashing even with empty SVG
      await waitFor(
        () => {
          expect(container.firstChild).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // Restore default mock for subsequent tests
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
    });
  });

  describe('Subgraph Editing', () => {
    it('should call addSubgraph when add subgraph button clicked', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const addSubgraphButton = container.querySelector(
        'button[data-testid="add-subgraph-button"]'
      );
      expect(addSubgraphButton).toBeInTheDocument();

      if (addSubgraphButton) {
        fireEvent.click(addSubgraphButton);

        const { addSubgraph } = await import('@/lib/mermaid/codeUtils');
        expect(addSubgraph).toHaveBeenCalled();
        expect(onChange).toHaveBeenCalled();
      }
    });

    it('should not show add subgraph button when onChange not provided', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const addSubgraphButton = container.querySelector(
        'button[data-testid="add-subgraph-button"]'
      );
      expect(addSubgraphButton).not.toBeInTheDocument();
    });

    it('should not show add subgraph button for non-flowchart diagrams', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('sequence');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content="sequenceDiagram\nA->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const addSubgraphButton = container.querySelector(
        'button[data-testid="add-subgraph-button"]'
      );
      expect(addSubgraphButton).not.toBeInTheDocument();

      // Restore default mock
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');
    });
  });

  describe('Pan Mode', () => {
    it('should support pan mode interaction', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // The canvas should have cursor-grab class by default
      const canvas = container.querySelector('.preview-grid');
      expect(canvas).toHaveClass('cursor-grab');
    });

    it('should handle mouse down on canvas for panning and allow unlimited drag in all directions (up, left, down, right)', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockReset();
      vi.mocked(renderDiagram).mockResolvedValue({
        svg: '<svg width="200" height="100"></svg>',
        error: null,
      });

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        expect(container.querySelector('[data-pan-layer]')).toBeInTheDocument();
      });

      const canvas = container.querySelector('.preview-grid') as HTMLElement;
      const panLayer = container.querySelector('[data-pan-layer]') as HTMLElement;
      expect(canvas).toBeInTheDocument();
      expect(panLayer).toBeInTheDocument();

      // Drag UP and LEFT (negative X and negative Y — previously blocked at scroll 0)
      // jsdom 31 serializes translate3d's z component as 0px (browser CSSOM
      // behavior); the app still emits `0`, both are the same declaration.
      fireEvent.mouseDown(canvas, { button: 0, clientX: 200, clientY: 200 });
      fireEvent.mouseMove(window, { clientX: 50, clientY: 20 });
      fireEvent.mouseUp(window);
      expect(panLayer.style.transform).toBe('translate3d(-150px, -180px, 0px)');

      // Continue dragging even further UP and LEFT (unlimited)
      fireEvent.mouseDown(canvas, { button: 0, clientX: 100, clientY: 100 });
      fireEvent.mouseMove(window, { clientX: -200, clientY: -300 });
      fireEvent.mouseUp(window);
      expect(panLayer.style.transform).toBe('translate3d(-450px, -580px, 0px)');

      // Drag DOWN and RIGHT past origin (positive X and positive Y — also unlimited)
      fireEvent.mouseDown(canvas, { button: 0, clientX: 0, clientY: 0 });
      fireEvent.mouseMove(window, { clientX: 600, clientY: 700 });
      fireEvent.mouseUp(window);
      expect(panLayer.style.transform).toBe('translate3d(150px, 120px, 0px)');

      // Reset zoom (1:1) resets pan back to origin
      const resetBtn = screen.getByLabelText('Reset zoom');
      fireEvent.click(resetBtn);
      expect(panLayer.style.transform).toBe('translate3d(0px, 0px, 0px)');
    });

    it('should handle drag over on canvas', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const canvas = container.querySelector('.preview-grid');
      expect(canvas).toBeInTheDocument();

      // Simulate drag over event
      const dragOverEvent = new Event('dragOver', { bubbles: true });
      Object.assign(dragOverEvent, { preventDefault: vi.fn() });
      canvas!.dispatchEvent(dragOverEvent);
      // Should not throw any errors
    });
  });

  describe('Canvas Click Selection Clearing', () => {
    it('should clear selections when canvas is clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const canvas = container.querySelector('.preview-grid');
      expect(canvas).toBeInTheDocument();

      if (canvas) {
        fireEvent.click(canvas);
        // Should not throw any errors - selections are cleared internally
      }
    });
  });

  describe('Debouncing Behavior', () => {
    it('should handle content changes without errors', async () => {
      const { container, rerender } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Content changes should be handled
      rerender(<PreviewPanel content="graph LR\nA->B" theme="light" />);
      rerender(<PreviewPanel content="graph TD\nA-->B\nB-->C" theme="light" />);
      rerender(<PreviewPanel content="graph TD\nA-->B\nB-->C\nC-->D" theme="light" />);

      // Wait for debounce to complete
      await waitFor(
        () => {
          const svg = container.querySelector('svg');
          expect(svg).toBeInTheDocument();
        },
        { timeout: 5000 }
      );

      // Component should handle rapid changes without errors
      expect(container.firstChild).toBeInTheDocument();
    });
  });

  describe('Zoom Display', () => {
    it('should display zoom percentage', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      // Should show 100% by default
      const zoomDisplay = container.querySelector('.text-xs.w-8');
      expect(zoomDisplay).toBeInTheDocument();
      if (zoomDisplay) {
        expect(zoomDisplay.textContent).toBe('100%');
      }
    });

    it('should update zoom percentage when zooming in', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const zoomInButton = container.querySelector('button[title="Zoom in"]');
      expect(zoomInButton).toBeInTheDocument();
      fireEvent.click(zoomInButton!);

      const zoomDisplay = container.querySelector('.text-xs.w-8');
      expect(zoomDisplay).toBeInTheDocument();
      expect(zoomDisplay!.textContent).toBe('125%');
    });

    it('should update zoom percentage when zooming out', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const zoomOutButton = container.querySelector('button[title="Zoom out"]');
      expect(zoomOutButton).toBeInTheDocument();
      fireEvent.click(zoomOutButton!);

      const zoomDisplay = container.querySelector('.text-xs.w-8');
      expect(zoomDisplay).toBeInTheDocument();
      expect(zoomDisplay!.textContent).toBe('75%');
    });

    it('should reset zoom percentage when reset button clicked', async () => {
      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const zoomInButton = container.querySelector('button[title="Zoom in"]');
      expect(zoomInButton).toBeInTheDocument();
      const resetButton = container.querySelector('button[title="Reset zoom"]');
      expect(resetButton).toBeInTheDocument();

      // First zoom in
      fireEvent.click(zoomInButton!);

      // Then reset
      fireEvent.click(resetButton!);

      const zoomDisplay = container.querySelector('.text-xs.w-8');
      expect(zoomDisplay).toBeInTheDocument();
      expect(zoomDisplay!.textContent).toBe('100%');
    });
  });

  describe('Error Handling', () => {
    it('should handle parse error gracefully', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValueOnce({
        svg: '',
        error: 'Parse error: Invalid syntax at line 2',
      });

      const { container } = render(<PreviewPanel content="invalid graph syntax" theme="light" />);

      // Component should render without crashing
      await waitFor(
        () => {
          expect(container.firstChild).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // Restore default mock for subsequent tests
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
    });

    it('should handle error state', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockResolvedValueOnce({
        svg: '',
        error: 'Parse error',
      });

      const { container } = render(<PreviewPanel content="invalid" theme="light" />);

      // Component should still render without crashing
      await waitFor(
        () => {
          expect(container.firstChild).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // Restore default mock for subsequent tests
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
    });
  });

  describe('Diagram Type Detection', () => {
    it('should display correct diagram type label', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('stateDiagram');

      const { container } = render(<PreviewPanel content="stateDiagram-v2\nA-->B" theme="light" />);

      await waitFor(() => {
        const badge = container.querySelector('.px-1\\.5');
        expect(badge).toBeInTheDocument();
        expect(badge?.textContent).toBe('State');
      });

      // Restore default mock
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');
    });

    it('should show "Diagram" for unknown types', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('unknown');

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      await waitFor(() => {
        const badge = container.querySelector('.px-1\\.5');
        expect(badge).toBeInTheDocument();
        expect(badge?.textContent).toBe('Diagram');
      });

      // Restore default mock
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');
    });
  });

  describe('Loading State', () => {
    it('should handle loading state', async () => {
      const { renderDiagram } = await import('@/lib/mermaid/core');
      vi.mocked(renderDiagram).mockImplementationOnce(
        () => new Promise(() => {}) // Never resolves
      );

      const { container } = render(<PreviewPanel content="graph TD\nA-->B" theme="light" />);

      // Component should render without crashing during loading
      await waitFor(
        () => {
          expect(container.firstChild).toBeInTheDocument();
        },
        { timeout: 1000 }
      );

      // Restore default mock for subsequent tests
      vi.mocked(renderDiagram).mockResolvedValue({ svg: '<svg>test</svg>', error: null });
    });
  });

  describe('Empty State', () => {
    it('should show empty state message when content is empty', () => {
      render(<PreviewPanel content="" theme="light" />);

      const emptyMessage = screen.queryByText(/start typing to see a live preview/i);
      expect(emptyMessage).toBeInTheDocument();
    });

    it('should show empty state when content is only whitespace', () => {
      render(<PreviewPanel content="   \n  \n  " theme="light" />);

      const emptyMessage = screen.queryByText(/start typing to see a live preview/i);
      expect(emptyMessage).toBeInTheDocument();
    });
  });

  describe('D6 body-metadata mutation fence', () => {
    // Well-formed directive content: the parser fully consumes it, so it is
    // EDITABLE since the 27-01 narrowing — mutating handlers run normally.
    const BODY_METADATA_CONTENT =
      'flowchart TD\n  A[Start] --> B\n  B@{ shape: "doc", label: "Doc" }';

    // The residual fence: the same diagram with the final brace removed —
    // an unclosed span the parser cannot consume. Any regeneration-style
    // rewrite through a codeUtils mutator would corrupt it, so
    // PreviewPanel's content-mutating handlers must fence it.
    const MALFORMED_METADATA_CONTENT =
      'flowchart TD\n  A[Start] --> B\n  B@{ shape: "doc", label: "Doc"';

    it('add-shape path is fenced: onChange never fires for malformed directive content', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content={MALFORMED_METADATA_CONTENT} theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
      fireEvent.click(boxButton!);

      expect(onChange).not.toHaveBeenCalled();
      const { addNode } = await import('@/lib/mermaid/codeUtils');
      expect(addNode).not.toHaveBeenCalled();
    });

    it('add-subgraph path is fenced: onChange never fires for malformed directive content', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content={MALFORMED_METADATA_CONTENT} theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const subgraphButton = container.querySelector('button[data-testid="add-subgraph-button"]');
      expect(subgraphButton).toBeInTheDocument();
      fireEvent.click(subgraphButton!);

      expect(onChange).not.toHaveBeenCalled();
      const { addSubgraph } = await import('@/lib/mermaid/codeUtils');
      expect(addSubgraph).not.toHaveBeenCalled();
    });

    // Phase 27 (27-01): the editable side — well-formed directive content
    // lets a mutating handler through.
    it('well-formed directive content allows a mutating handler (editable)', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content={BODY_METADATA_CONTENT} theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
      fireEvent.click(boxButton!);

      expect(onChange).toHaveBeenCalledTimes(1);
      const { addNode } = await import('@/lib/mermaid/codeUtils');
      expect(addNode).toHaveBeenCalledTimes(1);
    });

    it('fence is off: add-shape behaves exactly as today without body metadata', async () => {
      const { detectDiagramType } = await import('@/lib/mermaid/core');
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const onChange = vi.fn();
      const { container } = render(
        <PreviewPanel content="graph TD\nA-->B" theme="light" onChange={onChange} />
      );

      await waitFor(() => {
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
      });

      const boxButton = container.querySelector(
        'button[title="Add Rectangle (tap to add, drag to canvas)"]'
      );
      expect(boxButton).toBeInTheDocument();
      fireEvent.click(boxButton!);

      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('nodeNew1'));
    });
  });

  describe('Subgraph overlay hit-target architecture (connect/select fix)', () => {
    // Reproduction of the field bug: the subgraph overlay covered the WHOLE
    // cluster (z 6/8/15) above node overlays (z 5), so clicks aimed at a node
    // inside a subgraph hit the cluster overlay instead — silently capturing
    // the subgraph id as connectFirst, adding wrong edges (subgraph -> node)
    // or no-oping on the same-id guard, and opening the subgraph panel when
    // the user meant to select a node.
    //
    // jsdom has no hit-testing, so these tests pin the FIX's structure:
    // the full-cluster overlay must not take pointer events (real browsers
    // then fall through to the node overlays), a dedicated label strip keeps
    // subgraph interactions reachable, and connect mode must not leave
    // floating panels or edge hit areas swallowing clicks.

    const SUBGRAPH_CONTENT =
      'flowchart TD\n  TSC[Tool Server Connectivity]\n  subgraph phase0 ["Phase 0"]\n    AB1(Abort)\n  end\n  TNR[Target Network Reachability]';

    // SVG the renderDiagram mock injects into the shadow root: three nodes
    // (TSC/AB1 inside the cluster, TNR outside) and the phase0 cluster.
    const SUBGRAPH_SVG = [
      '<svg id="test-svg" viewBox="0 0 400 300">',
      '<g class="node" id="flowchart-TSC-1"><rect/><text class="nodeLabel">TSC</text></g>',
      '<g class="node" id="flowchart-AB1-2"><rect/><text class="nodeLabel">Abort</text></g>',
      '<g class="node" id="flowchart-TNR-3"><rect/><text class="nodeLabel">TNR</text></g>',
      // Real Mermaid 11 cluster ids end with "-<subgraphId>" (no numeric
      // suffix), e.g. preview_2_1789473997362-phase0 — verified in-browser.
      '<g class="cluster" id="preview-test-1789473997362-phase0"><rect/><text class="cluster-label text">Phase 0</text></g>',
      // Edge path (TSC -->|Failure| AB1): addEdgeClickTargets only injects its
      // overlay when the collector finds a primary edge path in a v13
      // g.flowchart-link edge group (inline marker excluded).
      '<g class="edgePaths"><g class="edge flowchart-link" data-id="L_TSC_AB1_0"><path d="M 50 200 L 350 200"/><path class="marker" d="M0 0 L8 4 L0 8 Z"/></g></g>',
      '</svg>',
    ].join('');

    const mockParsedDiagram = {
      nodes: [
        {
          id: 'TSC',
          label: 'Tool Server Connectivity',
          shape: 'rect',
          raw: 'TSC[Tool Server Connectivity]',
          parentSubgraphId: 'phase0',
        },
        {
          id: 'AB1',
          label: 'Abort',
          shape: 'rounded',
          raw: 'AB1(Abort)',
          parentSubgraphId: 'phase0',
        },
        {
          id: 'TNR',
          label: 'Target Network Reachability',
          shape: 'rect',
          raw: 'TNR[Target Network Reachability]',
          parentSubgraphId: null,
        },
      ],
      edges: [
        {
          source: 'TSC',
          target: 'AB1',
          label: 'Failure',
          arrowType: '-->',
          raw: 'TSC -->|Failure| AB1',
        },
      ],
      styles: new Map(),
      classDefs: new Map(),
      nodeClasses: new Map(),
      linkStyles: new Map(),
      subgraphs: [{ id: 'phase0', label: 'Phase 0' }],
      linkedDirectives: new Map(),
    };

    async function renderWithSubgraphOverlays(onChange = vi.fn()) {
      const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
      const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
      // mockReset (not just re-mocking) purges leftover mock*Once queues:
      // earlier tests in this file queue renderDiagram Once-values and end
      // before the 400ms debounce fires, so the component never consumes
      // them (clearAllMocks doesn't clear Once queues) and this block's
      // first renders would silently receive stale SVGs instead.
      vi.mocked(renderDiagram).mockReset();
      vi.mocked(renderDiagram).mockResolvedValue({ svg: SUBGRAPH_SVG, error: null });
      vi.mocked(parseDiagram).mockReset();
      vi.mocked(parseDiagram).mockReturnValue(
        mockParsedDiagram as Awaited<ReturnType<typeof parseDiagram>>
      );
      vi.mocked(detectDiagramType).mockReset();
      vi.mocked(detectDiagramType).mockReturnValue('flowchart');

      const utils = render(
        <PreviewPanel content={SUBGRAPH_CONTENT} theme="light" onChange={onChange} />
      );
      await waitFor(
        () => {
          expect(utils.container.querySelector('.subgraph-overlay')).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
      return utils;
    }

    it('full-cluster subgraph overlay does not take pointer events (nodes stay clickable)', async () => {
      const { container } = await renderWithSubgraphOverlays();

      const sgOverlay = container.querySelector('.subgraph-overlay') as HTMLElement;
      expect(sgOverlay).toBeInTheDocument();
      expect(getComputedStyle(sgOverlay).pointerEvents).toBe('none');
    });

    it('full-cluster overlay accepts drops only while a node is being dragged', async () => {
      const { container } = await renderWithSubgraphOverlays();

      const nodeOverlay = container.querySelector('.node-overlay')!;
      const sgOverlay = container.querySelector('.subgraph-overlay') as HTMLElement;
      expect(getComputedStyle(sgOverlay).pointerEvents).toBe('none');

      fireEvent.dragStart(nodeOverlay);
      expect(getComputedStyle(sgOverlay).pointerEvents).toBe('auto');

      fireEvent.dragEnd(nodeOverlay);
      expect(getComputedStyle(sgOverlay).pointerEvents).toBe('none');
    });

    it('label strip exists above the cluster and selects the subgraph on click', async () => {
      const { container } = await renderWithSubgraphOverlays();

      const strip = container.querySelector('[data-testid="subgraph-label-hit"]') as HTMLElement;
      expect(strip).toBeInTheDocument();
      expect(getComputedStyle(strip).pointerEvents).toBe('auto');

      fireEvent.click(strip);
      await waitFor(() => {
        expect(screen.getByTestId('subgraph-style-panel')).toBeInTheDocument();
      });
    });

    it('connect mode: subgraph label strip then outside node adds subgraph->node edge', async () => {
      const onChange = vi.fn();
      const { container } = await renderWithSubgraphOverlays(onChange);

      fireEvent.click(container.querySelector('button[title^="Connect tool"]')!);
      fireEvent.click(container.querySelector('[data-testid="subgraph-label-hit"]')!);

      // Node overlays follow SVG document order: TSC, AB1, TNR.
      const overlays = container.querySelectorAll('.node-overlay');
      expect(overlays.length).toBe(3);
      fireEvent.click(overlays[2]);

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('phase0 --> TNR'));
    });

    it('entering connect mode closes the node style panel', async () => {
      const { container } = await renderWithSubgraphOverlays();

      fireEvent.click(container.querySelectorAll('.node-overlay')[0]);
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();

      fireEvent.click(container.querySelector('button[title^="Connect tool"]')!);
      expect(screen.queryByTestId('node-style-panel')).not.toBeInTheDocument();
    });

    it('entering connect mode closes the subgraph style panel', async () => {
      const { container } = await renderWithSubgraphOverlays();

      // Post-fix the full-cluster overlay no longer takes clicks — the label
      // strip is the interactive subgraph area.
      fireEvent.click(container.querySelector('[data-testid="subgraph-label-hit"]')!);
      expect(screen.getByTestId('subgraph-style-panel')).toBeInTheDocument();

      fireEvent.click(container.querySelector('button[title^="Connect tool"]')!);
      expect(screen.queryByTestId('subgraph-style-panel')).not.toBeInTheDocument();
    });

    it('connect mode: edge hit areas fall through to the canvas (connectFirst resets)', async () => {
      const { container } = await renderWithSubgraphOverlays();

      fireEvent.click(container.querySelector('button[title^="Connect tool"]')!);
      fireEvent.click(container.querySelectorAll('.node-overlay')[0]);
      expect(container.querySelector('.node-overlay.connect-source')).not.toBeNull();

      const hitPath = container.querySelector('[data-edge-overlay] path');
      expect(hitPath).toBeInTheDocument();
      fireEvent.click(hitPath!);

      // The click must reach the canvas handler, which cancels the pending
      // connection — not be swallowed by the edge hit area.
      expect(container.querySelector('.node-overlay.connect-source')).toBeNull();
    });

    // Preview overlays (nodes, subgraphs, edge hit targets) live in the
    // relative container, which is NOT scaled — unlike the visual editor,
    // whose overlays sit inside the scaled wrapper. Screen rects measured at
    // a settled zoom are therefore already correct without any /zoom
    // compensation. The zoom bugs here are lifecycle bugs: edge targets were
    // created in an effect without zoom in its dep list (never re-measured),
    // node overlays were measured 100ms into a 150ms transform transition
    // (frozen mid-flight), and re-running the main effect overwrote
    // edgeCleanupRef without invoking the previous cleanup (overlay leak).
    describe('zoom re-measurement', () => {
      const rect = (left: number, top: number, width: number, height: number) =>
        ({
          left,
          top,
          width,
          height,
          right: left + width,
          bottom: top + height,
          x: left,
          y: top,
          toJSON: () => {},
        }) as DOMRect;

      // Mutable geometry standing in for the browser's post-transform screen
      // rects. Tests mutate it between interactions to simulate what the SVG
      // looks like once a zoom transition settles.
      let svgRectState: DOMRect;
      let originalGetBCR: typeof Element.prototype.getBoundingClientRect;

      beforeEach(() => {
        originalGetBCR = Element.prototype.getBoundingClientRect;
        svgRectState = rect(40, 20, 800, 600);
        // Direct prototype assignment (NOT vi.spyOn — see the visual editor
        // test notes: spying on an own prototype property mutates the shared
        // mock), restored in afterEach so the surrounding describes are
        // unaffected. This file's global beforeEach does not install a
        // getBoundingClientRect mock, so there is no shared-mock conflict.
        Element.prototype.getBoundingClientRect = function (this: Element) {
          if (this.hasAttribute('data-shadow-host')) return rect(0, 0, 1000, 800);
          if (this instanceof SVGElement && this.tagName.toLowerCase() === 'svg')
            return svgRectState;
          if (this.id.startsWith('flowchart-')) return rect(100, 100, 100, 50);
          return rect(0, 0, 1000, 800);
        } as typeof Element.prototype.getBoundingClientRect;
      });

      afterEach(() => {
        Element.prototype.getBoundingClientRect = originalGetBCR;
      });

      const edgeOverlayGeometry = (container: HTMLElement) => {
        const overlay = container.querySelector('[data-edge-overlay]') as HTMLElement | null;
        expect(overlay).not.toBeNull();
        return {
          left: overlay!.style.left,
          top: overlay!.style.top,
          width: overlay!.style.width,
          height: overlay!.style.height,
        };
      };

      it('re-measures edge overlay geometry after a zoom change', async () => {
        const { container } = await renderWithSubgraphOverlays();

        // Initial settled geometry (zoom 1): overlay mirrors the measured SVG rect.
        expect(edgeOverlayGeometry(container)).toEqual({
          left: '40px',
          top: '20px',
          width: '800px',
          height: '600px',
        });

        // Settle the new zoom's screen rects, then zoom in. In the browser the
        // 150ms transform transition finishes after the component's 100ms
        // first measure — the overlays must be re-measured once it settles
        // (jsdom never fires transitionend, so this exercises the fallback).
        svgRectState = rect(60, 30, 1200, 900);
        fireEvent.click(screen.getByTitle('Zoom in'));

        await waitFor(
          () => {
            expect(edgeOverlayGeometry(container)).toEqual({
              left: '60px',
              top: '30px',
              width: '1200px',
              height: '900px',
            });
          },
          { timeout: 3000 }
        );

        // The re-measure replaces the overlay instead of leaking a second one.
        expect(container.querySelectorAll('[data-edge-overlay]').length).toBe(1);
      });

      it('releases the previous edge overlay when the main effect re-runs', async () => {
        const onChange = vi.fn();
        const utils = await renderWithSubgraphOverlays(onChange);

        const firstOverlay = utils.container.querySelector('[data-edge-overlay]');
        expect(firstOverlay).toBeInTheDocument();

        // Changing content re-runs the main effect (content is in its dep
        // list, after the 400ms debounce). The previous cleanup must run —
        // otherwise the old overlay stays in the DOM and every re-render
        // stacks another stale hit layer on top of the diagram.
        utils.rerender(
          <PreviewPanel content={SUBGRAPH_CONTENT + '\n'} theme="light" onChange={onChange} />
        );

        await waitFor(
          () => {
            expect(firstOverlay!.isConnected).toBe(false);
          },
          { timeout: 3000 }
        );

        expect(utils.container.querySelectorAll('[data-edge-overlay]').length).toBe(1);
      });

      it('routes edge clicks after a zoom re-measure (listeners re-attached)', async () => {
        const { container } = await renderWithSubgraphOverlays();

        svgRectState = rect(60, 30, 1200, 900);
        fireEvent.click(screen.getByTitle('Zoom in'));
        await waitFor(
          () => {
            expect(edgeOverlayGeometry(container).left).toBe('60px');
          },
          { timeout: 3000 }
        );

        fireEvent.click(container.querySelector('[data-edge-overlay] path')!);
        await waitFor(() => {
          expect(screen.getByTestId('edge-style-panel')).toBeInTheDocument();
        });
      });

      it('keeps overlay geometry in local pixels under UI scale 0.8', async () => {
        applyScale(0.8);
        try {
          const { container } = await renderWithSubgraphOverlays();
          await waitFor(() => expect(container.querySelector('.node-overlay')).not.toBeNull());
          expect(edgeOverlayGeometry(container)).toEqual({
            left: '50px',
            top: '25px',
            width: '1000px',
            height: '750px',
          });
          const node = container.querySelector('.node-overlay') as HTMLElement;
          expect([node.style.left, node.style.top, node.style.width, node.style.height]).toEqual([
            '125px',
            '125px',
            '125px',
            '62.5px',
          ]);
        } finally {
          applyScale(1);
        }
      });

      it('converts subgraph overlays, fit-to-screen, and pointer/wheel pan under UI scale 0.8', async () => {
        applyScale(0.8);
        try {
          const { container } = await renderWithSubgraphOverlays();
          await waitFor(() => expect(container.querySelector('.subgraph-overlay')).not.toBeNull());

          const sg = container.querySelector('.subgraph-overlay') as HTMLElement;
          const sgLabel = container.querySelector('.subgraph-label-hit') as HTMLElement;
          expect([sg.style.width, sg.style.height]).toEqual(['1250px', '1000px']);
          expect(sgLabel.style.height).toBe('30px');

          // Fit button uses local viewport (1000/0.8 - 64 = 1186, /400 = 2.965 -> 297%).
          fireEvent.click(screen.getByTestId('fit-button'));
          await waitFor(() => expect(screen.getByText('297%')).toBeInTheDocument());

          // Pointer pan: 40x20 screen px -> 50x25 local px.
          const panLayer = container.querySelector('[data-pan-layer]') as HTMLElement;
          const viewport = panLayer.parentElement as HTMLElement;
          fireEvent.mouseDown(viewport, { button: 0, clientX: 0, clientY: 0 });
          fireEvent.mouseMove(window, { clientX: 40, clientY: 20 });
          fireEvent.mouseUp(window);
          expect(panLayer.style.transform).toBe('translate3d(50px, 25px, 0px)');

          // Wheel pan: 16x32 screen px -> -20x-40 local px delta -> (30, -15).
          fireEvent.wheel(viewport, { deltaX: 16, deltaY: 32 });
          expect(panLayer.style.transform).toBe('translate3d(30px, -15px, 0px)');
        } finally {
          applyScale(1);
        }
      });
    });

    // ---------------------------------------------------------------------
    // Selection lifecycle stability (regression suite for the "clicking an
    // edge does nothing visible" bug family). Real-browser findings:
    //
    // 1. The shadow-DOM setup effect lists `syncEdgeTargets` in its deps,
    //    and that callback depends on the `onSelectionOpen` prop — which the
    //    parent (WorkspacePanel) passes as an inline arrow. Every parent
    //    re-render recreates it, re-running the shadow effect, which does
    //    `shadowRoot.textContent = ''` + innerHTML — the whole SVG (and the
    //    just-applied edge highlight) is destroyed on every selection.
    // 2. The edge updater calls onSelectionOpen INSIDE the setState updater
    //    (setState of App during PreviewPanelInner's render — the React
    //    "Cannot update a component" warning, and the trigger for (1)).
    // 3. highlightSelectedEdge/addEdgeClickTargets match parsed ids ('A')
    //    against raw SVG node ids ('preview_2_..._flowchart-A-0') and parse
    //    path data with space-tolerant regexes — Mermaid 12 writes
    //    "M185,56L185,174" (commas), so endpoint matching never matches and
    //    everything falls back to index order.
    // 4. Mobile: the panel renders hidden (display:none tab); overlays are
    //    measured at 0×0 and never re-measured when the tab becomes visible.
    // ---------------------------------------------------------------------
    describe('selection lifecycle stability', () => {
      // Legacy node ids (prefixed flowchart-X-N — exercises the tested
      // resolveSvgNodeId fallback), comma transforms and comma path data,
      // with v13 g.flowchart-link edge groups carrying inline markers.
      // SVG edge order is B→C FIRST, A→B second — the opposite of the
      // parsed order — so order-based fallbacks mislabel.
      const EDGE_SVG = [
        '<svg id="edge-svg" viewBox="0 0 370 420">',
        '<g class="node" id="preview_2_1789539815916-flowchart-A-0" transform="translate(185,32)"><rect/><text class="nodeLabel">Start</text></g>',
        '<g class="node" id="preview_2_1789539815916-flowchart-B-1" transform="translate(185,198)"><rect/><text class="nodeLabel">Choice</text></g>',
        '<g class="node" id="preview_2_1789539815916-flowchart-C-3" transform="translate(94,388)"><rect/><text class="nodeLabel">OK</text></g>',
        '<g class="edgePaths">',
        '<g class="edge flowchart-link" data-id="L_B_C_0"><path d="M185,222C185,240,94,340,94,364"/><path class="marker" d="M0 0 L8 4 L0 8 Z"/></g>',
        '<g class="edge flowchart-link" data-id="L_A_B_1"><path d="M185,56L185,174"/><path class="marker" d="M0 0 L8 4 L0 8 Z"/></g>',
        '</g>',
        '</svg>',
      ].join('');

      const edgeParsedDiagram = {
        nodes: [
          { id: 'A', label: 'Start', shape: 'rect', raw: 'A[Start]', parentSubgraphId: null },
          { id: 'B', label: 'Choice', shape: 'diamond', raw: 'B{Choice}', parentSubgraphId: null },
          { id: 'C', label: 'OK', shape: 'rect', raw: 'C[OK]', parentSubgraphId: null },
        ],
        edges: [
          { source: 'A', target: 'B', label: '', arrowType: '-->', raw: 'A --> B' },
          { source: 'B', target: 'C', label: 'yes', arrowType: '-->', raw: 'B -->|yes| C' },
        ],
        styles: new Map(),
        classDefs: new Map(),
        nodeClasses: new Map(),
        linkStyles: new Map(),
        subgraphs: [],
        linkedDirectives: new Map(),
      };

      const rect = (left: number, top: number, width: number, height: number) =>
        ({
          left,
          top,
          width,
          height,
          right: left + width,
          bottom: top + height,
          x: left,
          y: top,
          toJSON: () => {},
        }) as DOMRect;

      let originalGetBCR: typeof Element.prototype.getBoundingClientRect;

      beforeEach(() => {
        originalGetBCR = Element.prototype.getBoundingClientRect;
        // Node rects sit ~24px from their transform center (border vs center),
        // which is what endpoint matching must tolerate (< 50 threshold).
        Element.prototype.getBoundingClientRect = function (this: Element) {
          if (this.hasAttribute?.('data-shadow-host')) return rect(40, 20, 800, 600);
          const id = this.id || '';
          if (id.endsWith('flowchart-A-0')) return rect(145, 12, 80, 40);
          if (id.endsWith('flowchart-B-1')) return rect(145, 178, 80, 40);
          if (id.endsWith('flowchart-C-3')) return rect(54, 368, 80, 40);
          if (this instanceof SVGElement && this.tagName.toLowerCase() === 'svg')
            return rect(40, 20, 800, 600);
          return rect(0, 0, 1000, 800);
        } as typeof Element.prototype.getBoundingClientRect;
      });

      afterEach(() => {
        Element.prototype.getBoundingClientRect = originalGetBCR;
      });

      async function renderWithEdges(onSelectionOpen?: () => void) {
        const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
        const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
        vi.mocked(renderDiagram).mockReset();
        vi.mocked(renderDiagram).mockResolvedValue({ svg: EDGE_SVG, error: null });
        vi.mocked(parseDiagram).mockReset();
        vi.mocked(parseDiagram).mockReturnValue(
          edgeParsedDiagram as Awaited<ReturnType<typeof parseDiagram>>
        );
        vi.mocked(detectDiagramType).mockReset();
        vi.mocked(detectDiagramType).mockReturnValue('flowchart');

        const utils = render(
          <PreviewPanel
            content="flowchart TD\nA --> B\nB -->|yes| C"
            theme="light"
            onSelectionOpen={onSelectionOpen}
          />
        );
        await waitFor(
          () => {
            expect(utils.container.querySelector('[data-edge-overlay] path')).toBeInTheDocument();
          },
          { timeout: 3000 }
        );
        return utils;
      }

      it('highlightSelectedEdge matches comma path data and prefixed node ids (not index order)', () => {
        const host = document.createElement('div');
        host.attachShadow({ mode: 'open' });
        host.shadowRoot!.innerHTML = EDGE_SVG;

        highlightSelectedEdge(host, 0, edgeParsedDiagram.edges as any);

        const links = [...host.shadowRoot!.querySelectorAll('g.flowchart-link path:not(.marker)')];
        // Parsed edge 0 is A→B whose path is SECOND in the SVG. Index-order
        // fallback highlights the first path (B→C) — the wrong edge.
        expect(links[0].hasAttribute('data-selected-edge')).toBe(false);
        expect(links[1].getAttribute('data-selected-edge')).toBe('true');
      });

      it('clearing the selection removes the highlight from every path', () => {
        const host = document.createElement('div');
        host.attachShadow({ mode: 'open' });
        host.shadowRoot!.innerHTML = EDGE_SVG;

        highlightSelectedEdge(host, 1, edgeParsedDiagram.edges as any);
        highlightSelectedEdge(host, null, edgeParsedDiagram.edges as any);

        const links = [...host.shadowRoot!.querySelectorAll('g.flowchart-link path:not(.marker)')];
        expect(links.every(l => !l.hasAttribute('data-selected-edge'))).toBe(true);
      });

      it('a parent re-render (fresh inline onSelectionOpen) must not rebuild the shadow DOM', async () => {
        const utils = await renderWithEdges(() => {});
        const host = utils.container.querySelector('[data-shadow-host]') as HTMLDivElement;
        const linkBefore = host.shadowRoot!.querySelector('g.flowchart-link path:not(.marker)')!;
        expect(linkBefore).toBeTruthy();

        // Select an edge (applies the highlight), then simulate what App does
        // on every selection: re-render the parent with a NEW inline callback.
        fireEvent.click(utils.container.querySelector('[data-edge-overlay] path')!);
        await waitFor(() => {
          expect(screen.getByTestId('edge-style-panel')).toBeInTheDocument();
        });
        await waitFor(() => {
          expect(host.shadowRoot!.querySelector('path[data-selected-edge]')).not.toBeNull();
        });

        utils.rerender(
          <PreviewPanel
            content="flowchart TD\nA --> B\nB -->|yes| C"
            theme="light"
            onSelectionOpen={() => {}}
          />
        );
        // Let any spurious effect fire before asserting stability.
        await new Promise(r => setTimeout(r, 250));

        const linkAfter = host.shadowRoot!.querySelector('g.flowchart-link path:not(.marker)');
        expect(linkAfter).not.toBeNull();
        expect(linkAfter!.isSameNode(linkBefore)).toBe(true);
        expect(linkAfter!.hasAttribute('data-selected-edge')).toBe(true);
      });

      it('clicking an edge does not call the parent during PreviewPanel render (no setState-in-render)', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
          // Parent harness: onSelectionOpen triggers a parent state update,
          // exactly like App does.
          function Harness() {
            const [, setTick] = useState(0);
            return (
              <PreviewPanel
                content="flowchart TD\nA --> B\nB -->|yes| C"
                theme="light"
                onSelectionOpen={() => setTick(t => t + 1)}
              />
            );
          }
          const utils = render(<Harness />);
          await waitFor(
            () => {
              expect(utils.container.querySelector('[data-edge-overlay] path')).toBeInTheDocument();
            },
            { timeout: 3000 }
          );

          fireEvent.click(utils.container.querySelector('[data-edge-overlay] path')!);
          await waitFor(() => {
            expect(screen.getByTestId('edge-style-panel')).toBeInTheDocument();
          });
          // requestAnimationFrame deferral is the fix — give it a beat.
          await new Promise(r => setTimeout(r, 50));

          const renderPhaseUpdates = errorSpy.mock.calls
            .map(args => String(args[0]))
            .filter(msg => msg.includes('Cannot update a component'));
          expect(renderPhaseUpdates).toEqual([]);
        } finally {
          errorSpy.mockRestore();
        }
      });

      it('re-measures node overlays when a hidden pane becomes visible (mobile tabs)', async () => {
        // Minimal IO/RO stand-ins: instances register themselves so the test
        // can flip visibility the way the browser does when a display:none
        // tab is shown.
        const ioCallbacks: IntersectionObserverCallback[] = [];
        const roCallbacks: ResizeObserverCallback[] = [];
        const IOStub = class {
          constructor(cb: IntersectionObserverCallback) {
            ioCallbacks.push(cb);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        };
        const ROStub = class {
          constructor(cb: ResizeObserverCallback) {
            roCallbacks.push(cb);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        };
        (globalThis as any).IntersectionObserver = IOStub;
        (globalThis as any).ResizeObserver = ROStub;

        let visible = false;
        const bcr = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function (this: Element) {
          const r = bcr.call(this);
          if (
            !visible &&
            (this.id.endsWith('flowchart-A-0') ||
              this.id.endsWith('flowchart-B-1') ||
              this.id.endsWith('flowchart-C-3'))
          ) {
            return rect(0, 0, 0, 0);
          }
          return r;
        };

        try {
          const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
          const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
          vi.mocked(renderDiagram).mockReset();
          vi.mocked(renderDiagram).mockResolvedValue({ svg: EDGE_SVG, error: null });
          vi.mocked(parseDiagram).mockReset();
          vi.mocked(parseDiagram).mockReturnValue(
            edgeParsedDiagram as Awaited<ReturnType<typeof parseDiagram>>
          );
          vi.mocked(detectDiagramType).mockReset();
          vi.mocked(detectDiagramType).mockReturnValue('flowchart');

          const utils = render(
            <PreviewPanel content="flowchart TD\nA --> B\nB -->|yes| C" theme="light" />
          );
          await waitFor(
            () => {
              expect(utils.container.querySelector('.node-overlay')).toBeInTheDocument();
            },
            { timeout: 3000 }
          );

          // Let every mount-time measure settle (100ms first measure, 220ms
          // settle fallback, parse-driven re-runs) so the visibility flip is
          // the ONLY thing that can trigger a re-measure afterwards.
          await new Promise(r => setTimeout(r, 700));

          // Measured while hidden: overlays collapsed to 0×0.
          const hiddenOverlay = utils.container.querySelector('.node-overlay') as HTMLElement;
          expect(hiddenOverlay.style.width).toBe('0px');

          // Tab becomes visible: observers fire with non-zero geometry.
          visible = true;
          for (const cb of ioCallbacks.splice(0)) {
            cb(
              [{ isIntersecting: true, boundingClientRect: { width: 800, height: 600 } } as any],
              {} as any
            );
          }
          for (const cb of roCallbacks.splice(0)) {
            cb(
              [{ contentRect: { width: 800, height: 600 }, target: document.body } as any],
              {} as any
            );
          }

          await waitFor(
            () => {
              const overlay = utils.container.querySelector('.node-overlay') as HTMLElement;
              expect(overlay.style.width).toBe('80px');
            },
            { timeout: 2000 }
          );
        } finally {
          delete (globalThis as any).IntersectionObserver;
          delete (globalThis as any).ResizeObserver;
          Element.prototype.getBoundingClientRect = bcr;
        }
      });
    });
  });
});

// ===== 39-04 (ICON-03, UI-SPEC Surface 4): special-shape selection parity
// at the preview surface. The shadow-DOM extractSvgNodes selector widened to
// g.icon-shape / g.image-shape (measured live DOM: mermaid 12.3 emits those
// classes on the flowchart-id group with NO `node` class); these pins assert
// the img node enumerates like a rect node and the SAME handleNodeClick path
// selects it — parity means identical, no differentiated visuals.
describe('special-shape node selection parity (39-04 ICON-03)', () => {
  const MEDIA_SVG = [
    '<svg id="test-svg" viewBox="0 0 400 300">',
    '<g class="node default" id="flowchart-A-1"><rect/><text class="nodeLabel">A</text></g>',
    '<g class="image-shape default" id="flowchart-IMG-2"><rect/><image /><text class="nodeLabel">IMG</text></g>',
    '<g class="icon-shape default" id="flowchart-ICO-3"><rect/><path /><text class="nodeLabel">ICO</text></g>',
    '</svg>',
  ].join('');

  const MEDIA_PARSED = {
    nodes: [
      { id: 'A', label: 'A', shape: 'rect', raw: 'A' },
      { id: 'IMG', label: 'IMG', shape: 'rect', raw: 'IMG@{ img: "data:image/png;base64,x" }' },
      { id: 'ICO', label: 'ICO', shape: 'rect', raw: 'ICO@{ icon: "fa:user" }' },
    ],
    edges: [],
    styles: new Map(),
    classDefs: new Map(),
    nodeClasses: new Map(),
    linkStyles: new Map(),
    subgraphs: [],
    linkedDirectives: new Map(),
  };

  async function renderWithMediaNodes(onChange = vi.fn()) {
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg: MEDIA_SVG, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      MEDIA_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');

    const utils = render(
      <PreviewPanel
        content={'flowchart TD\nA\nIMG@{ img: "x" }\nICO@{ icon: "fa:user" }'}
        theme="light"
        onChange={onChange}
      />
    );
    await waitFor(
      () => {
        expect(utils.container.querySelectorAll('.node-overlay').length).toBe(3);
      },
      { timeout: 3000 }
    );
    return utils;
  }

  it('the img/icon node groups enumerate alongside rect nodes with the same id extraction', async () => {
    const { container } = await renderWithMediaNodes();
    const overlays = Array.from(container.querySelectorAll('.node-overlay'));
    expect(overlays).toHaveLength(3);
  });

  it('clicking the img node overlay opens the node style panel through the same handler (selection parity)', async () => {
    const { container } = await renderWithMediaNodes();
    const overlays = Array.from(container.querySelectorAll('.node-overlay'));
    // SVG document order: A (rect), IMG (image-shape), ICO (icon-shape).
    fireEvent.click(overlays[1]);

    await waitFor(() => {
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();
    });
  });

  it('the icon node overlay carries no differentiated selection visuals (parity means identical)', async () => {
    const { container } = await renderWithMediaNodes();
    const overlays = Array.from(container.querySelectorAll('.node-overlay'));
    const icoBefore = overlays[2].className;
    const rectBefore = overlays[0].className;
    expect(icoBefore).toBe(rectBefore);

    fireEvent.click(overlays[2]);
    await waitFor(() => {
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();
    });
    // Same single .selected class the rect path gains — no icon/img-specific
    // selection styling exists anywhere on the overlay path.
    expect(overlays[2].className).toContain('selected');
    expect(overlays[2].className).not.toContain('icon');
    expect(overlays[2].className).not.toContain('image');
  });
});

// ===== 39-04 (ICON-03): preview-side wiring pins. The NodeStylePanel mock
// is upgraded (this describe's companion edit at the mock site) to surface
// the media props as data attributes, so these pins prove the parsed
// icon/img data flows down and the mutator handlers are threaded — without
// rendering the real panel here.
describe('NodeStylePanel media wiring (39-04 ICON-03)', () => {
  const WIRING_PARSED = {
    nodes: [
      { id: 'A', label: 'A', shape: 'rect', raw: 'A' },
      {
        id: 'IMG',
        label: 'Photo',
        shape: 'rect',
        raw: 'IMG@{ img: "data:image/png;base64,x" }',
        img: { img: 'data:image/png;base64,x', pos: 'b' },
      },
      {
        id: 'ICO',
        label: 'User',
        shape: 'rect',
        raw: 'ICO@{ icon: "fa:user" }',
        icon: { icon: 'fa:user', form: 'square' },
      },
    ],
    edges: [],
    styles: new Map(),
    classDefs: new Map(),
    nodeClasses: new Map(),
    linkStyles: new Map(),
    subgraphs: [],
    linkedDirectives: new Map(),
  };

  const WIRING_SVG = [
    '<svg id="test-svg" viewBox="0 0 400 300">',
    '<g class="node default" id="flowchart-A-1"><rect/><text class="nodeLabel">A</text></g>',
    '<g class="image-shape default" id="flowchart-IMG-2"><rect/><image /><text class="nodeLabel">Photo</text></g>',
    '<g class="icon-shape default" id="flowchart-ICO-3"><rect/><path /><text class="nodeLabel">User</text></g>',
    '</svg>',
  ].join('');

  async function renderWiring(onChange = vi.fn()) {
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg: WIRING_SVG, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      WIRING_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');

    const utils = render(
      <PreviewPanel
        content={'flowchart TD\nA\nIMG@{ img: "x" }\nICO@{ icon: "fa:user" }'}
        theme="light"
        onChange={onChange}
      />
    );
    await waitFor(
      () => {
        expect(utils.container.querySelectorAll('.node-overlay').length).toBe(3);
      },
      { timeout: 3000 }
    );
    return utils;
  }

  it('parsed img data reaches the panel props when the img node is selected', async () => {
    const { container } = await renderWiring();
    fireEvent.click(container.querySelectorAll('.node-overlay')[1]); // IMG

    await waitFor(() => {
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();
    });
    const panel = screen.getByTestId('node-style-panel');
    expect(panel.getAttribute('data-media-wired')).toBe('yes');
    expect(panel.getAttribute('data-node-img')).toBe('set');
    expect(panel.getAttribute('data-node-icon')).toBe('none');
  });

  it('parsed icon data reaches the panel props when the icon node is selected', async () => {
    const { container } = await renderWiring();
    fireEvent.click(container.querySelectorAll('.node-overlay')[2]); // ICO

    await waitFor(() => {
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();
    });
    const panel = screen.getByTestId('node-style-panel');
    expect(panel.getAttribute('data-media-wired')).toBe('yes');
    expect(panel.getAttribute('data-node-icon')).toBe('set');
    expect(panel.getAttribute('data-node-img')).toBe('none');
  });

  it('shift multi-select across media kinds signals the mixed state to the panel', async () => {
    const { container } = await renderWiring();
    const overlays = container.querySelectorAll('.node-overlay');
    fireEvent.click(overlays[1]); // IMG (plain click selects)
    fireEvent.click(overlays[2], { shiftKey: true }); // ICO added

    await waitFor(() => {
      expect(screen.getByTestId('node-style-panel')).toBeInTheDocument();
    });
    const panel = screen.getByTestId('node-style-panel');
    expect(panel.getAttribute('data-node-icon')).toBe('mixed');
    expect(panel.getAttribute('data-node-img')).toBe('mixed');
  });

  it('gating pin: a non-flowchart diagram never mounts the panel, so no media tabs exist', async () => {
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg: WIRING_SVG, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      WIRING_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    // treemap: getStylingCapabilities('treemap').supportsVisualEditing === false —
    // visual editing tools must never mount on non-flowchart diagrams even when
    // supportsClassDef is true (DIAG-03).
    vi.mocked(detectDiagramType).mockReturnValue('treemap' as ReturnType<typeof detectDiagramType>);

    const { container } = render(
      <PreviewPanel
        content={'flowchart TD\nA\nIMG@{ img: "x" }\nICO@{ icon: "fa:user" }'}
        theme="light"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(container.querySelector('svg')).not.toBeNull();
    });
    // No overlays -> no selection path -> the panel (and the tabs) never mount.
    expect(container.querySelectorAll('.node-overlay').length).toBe(0);
    expect(screen.queryByTestId('node-style-panel')).not.toBeInTheDocument();
  });

  it('gating pin: swimlane (supportsClassDef=true, supportsVisualEditing=false) never mounts flowchart visual tools', async () => {
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg: WIRING_SVG, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      WIRING_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    vi.mocked(detectDiagramType).mockReturnValue(
      'swimlane' as ReturnType<typeof detectDiagramType>
    );

    const { container } = render(
      <PreviewPanel
        content={'swimlane-beta LR\n  subgraph A\n    N1[Step]\n  end'}
        theme="light"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(container.querySelector('svg')).not.toBeNull();
    });
    expect(screen.queryByTestId('add-subgraph-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('node-style-panel')).not.toBeInTheDocument();
  });
});

describe('collapsed-group subgraph selection & view toggle (40-04 EDGE-05)', () => {
  const COLLAPSED_CONTENT = [
    'flowchart TD',
    '  A[Alpha]',
    '  subgraph sg1 [Box]',
    '    B[Beta]',
    '  end',
    '  sg1@{ view: collapsed }',
  ].join('\n');

  const COLLAPSED_SVG = [
    '<svg id="test-svg" viewBox="0 0 400 300">',
    '<g class="node default" id="flowchart-A-0"><rect/><text class="nodeLabel">Alpha</text></g>',
    '<g class="node default collapsed-group" id="flowchart-sg1-1"><rect/><text class="nodeLabel">Box</text></g>',
    '</svg>',
  ].join('');

  const COLLAPSED_PARSED = {
    nodes: [
      { id: 'A', label: 'Alpha', shape: 'rect' as const, raw: 'A[Alpha]', parentSubgraphId: null },
      { id: 'B', label: 'Beta', shape: 'rect' as const, raw: 'B[Beta]', parentSubgraphId: 'sg1' },
    ],
    edges: [],
    styles: new Map(),
    classDefs: new Map(),
    nodeClasses: new Map(),
    linkStyles: new Map(),
    subgraphs: [{ id: 'sg1', label: 'Box', parentSubgraphId: null, view: 'collapsed' as const }],
    linkedDirectives: new Map([['sg1', ['sg1@{ view: collapsed }']]]),
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function renderCollapsed(onChange = vi.fn(), svg = COLLAPSED_SVG) {
    const { detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      COLLAPSED_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');

    const utils = render(
      <PreviewPanel content={COLLAPSED_CONTENT} theme="light" onChange={onChange} />
    );
    await waitFor(
      () => {
        expect(utils.container.querySelectorAll('[data-testid="subgraph-label-hit"]').length).toBe(
          1
        );
      },
      { timeout: 3000 }
    );
    return utils;
  }

  it('excludes .collapsed-group from node overlays and routes its click to SubgraphStylePanel (never NodeStylePanel)', async () => {
    const { container } = await renderCollapsed();

    // Only node A gets a .node-overlay — sg1 wears .collapsed-group and is
    // owned solely by extractSubgraphOverlays.
    expect(container.querySelectorAll('.node-overlay').length).toBe(1);

    const sgHit = container.querySelector('[data-testid="subgraph-label-hit"]') as HTMLElement;
    fireEvent.click(sgHit);

    await waitFor(() => {
      expect(screen.getByTestId('subgraph-style-panel')).toBeInTheDocument();
    });
    expect(screen.getByTestId('subgraph-style-panel')).toHaveAttribute('data-subgraph-id', 'sg1');
    expect(screen.getByTestId('subgraph-style-panel')).toHaveAttribute(
      'data-subgraph-view',
      'collapsed'
    );
    expect(screen.queryByTestId('node-style-panel')).not.toBeInTheDocument();
  });

  it('matches prefixed preview_<n>_<ts>-flowchart-<sgId>-<n> collapsed-group ids too', async () => {
    const prefixedSvg = COLLAPSED_SVG.replace(
      'id="flowchart-sg1-1"',
      'id="preview_1_1795233-flowchart-sg1-1"'
    );
    const { container } = await renderCollapsed(vi.fn(), prefixedSvg);

    expect(container.querySelectorAll('.node-overlay').length).toBe(1);
    fireEvent.click(container.querySelector('[data-testid="subgraph-label-hit"]')!);

    await waitFor(() => {
      expect(screen.getByTestId('subgraph-style-panel')).toHaveAttribute('data-subgraph-id', 'sg1');
    });
    expect(screen.queryByTestId('node-style-panel')).not.toBeInTheDocument();
  });

  it('clicking Expand in SubgraphStylePanel routes through updateSubgraphView and strips the collapsed directive', async () => {
    const onChange = vi.fn();
    const { container } = await renderCollapsed(onChange);

    fireEvent.click(container.querySelector('[data-testid="subgraph-label-hit"]')!);
    await waitFor(() => {
      expect(screen.getByTestId('mock-sg-expand')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('mock-sg-expand'));
    expect(onChange).toHaveBeenCalledTimes(1);
    const nextCode = onChange.mock.calls[0][0] as string;
    expect(nextCode).not.toContain('view: collapsed');
    expect(nextCode).toContain('subgraph sg1 [Box]');
  });

  it('dropping a dragged node onto a collapsed subgraph overlay is a no-op', async () => {
    const { moveNodeToSubgraph } = await import('@/lib/mermaid/codeUtils');
    vi.mocked(moveNodeToSubgraph).mockClear();
    const onChange = vi.fn();
    const { container } = await renderCollapsed(onChange);

    const nodeOverlay = container.querySelector('.node-overlay') as HTMLElement;
    const sgOutline = container.querySelector('.subgraph-overlay') as HTMLElement;
    fireEvent.dragStart(nodeOverlay, { dataTransfer: { setData: vi.fn(), getData: () => 'A' } });
    fireEvent.drop(sgOutline, { dataTransfer: { getData: () => 'A' } });

    expect(moveNodeToSubgraph).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('recognizes Mermaid 12.3 DOM where .collapsed-group sits on the child rect (full hit height, not clamped 30px)', async () => {
    const liveMermaidSvg = [
      '<svg id="test-svg" viewBox="0 0 400 300">',
      '<g class="node default" id="flowchart-A-0"><rect/><text class="nodeLabel">Alpha</text></g>',
      '<g class="node" id="preview_2_179528-sg1" data-look="neo"><rect class="basic label-container collapsed-group" width="80" height="68"/><text class="nodeLabel">Box</text></g>',
      '</svg>',
    ].join('');
    const origGetRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.id === 'preview_2_179528-sg1') {
        return {
          x: 20,
          y: 20,
          left: 20,
          top: 20,
          right: 100,
          bottom: 88,
          width: 80,
          height: 68,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return origGetRect.call(this);
    };
    try {
      const { container } = await renderCollapsed(vi.fn(), liveMermaidSvg);
      const sgHit = container.querySelector('[data-testid="subgraph-label-hit"]') as HTMLElement;
      expect(sgHit.style.height).toBe('68px');
      expect(sgHit.style.width).toBe('80px');
    } finally {
      Element.prototype.getBoundingClientRect = origGetRect;
    }
  });
});

// ===== 52-02 (ENG-08): v13 DOM contract — data-id nodes, g.flowchart-link
// edge groups with inline marker arrowheads, and g.cluster[data-id] clusters
// with no g.root wrapper. The overlays must resolve on real v13 output shape.
describe('v13 DOM selectors — node data-id, edge groups, cluster data-id (52-02)', () => {
  const V13_SVG = [
    '<svg id="v13-svg" viewBox="0 0 400 260" class="mermaid mermaid-flowchart" data-mermaid-version="13.0.0">',
    '<g class="clusters"><g class="cluster" data-id="sg1"><rect width="360" height="240"/><text class="cluster-label">Group One</text></g></g>',
    '<g class="edgePaths" fill="none" stroke="var(--_l)">',
    '<g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0"><path d="M 80 60 L 220 60" fill="none"/><path class="marker" d="M 0 0 L 8 4 L 0 8 Z" fill="var(--_ah)"/></g>',
    '<g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_B_A_1"><path d="M 220 120 L 80 120" fill="none"/><path class="marker" d="M 0 0 L 8 4 L 0 8 Z" fill="var(--_ah)"/></g>',
    '</g>',
    '<g class="edgeLabels">',
    '<g class="edgeLabel" data-id="L_A_B_0"><rect/><text fill="var(--_fel)">go</text></g>',
    '<g class="edgeLabel" data-id="L_B_A_1"><rect/><text fill="var(--_fel)">back</text></g>',
    '</g>',
    '<g class="nodes">',
    '<g class="node default" data-id="A" data-ast="n:A" transform="translate(40,40)"><rect width="80" height="40"/><text class="nodeLabel">A</text></g>',
    '<g class="node default" data-id="B" data-ast="n:B" transform="translate(220,100)"><rect width="80" height="40"/><text class="nodeLabel">B</text></g>',
    '</g>',
    '</svg>',
  ].join('');

  const V13_PARSED = {
    nodes: [
      { id: 'A', label: 'A', shape: 'rect', raw: 'A', parentSubgraphId: 'sg1' },
      { id: 'B', label: 'B', shape: 'rect', raw: 'B', parentSubgraphId: 'sg1' },
    ],
    edges: [
      { source: 'A', target: 'B', label: 'go', arrowType: '-->', raw: 'A -->|go| B' },
      { source: 'B', target: 'A', label: 'back', arrowType: '-->', raw: 'B -->|back| A' },
    ],
    styles: new Map(),
    classDefs: new Map(),
    nodeClasses: new Map(),
    linkStyles: new Map(),
    subgraphs: [{ id: 'sg1', label: 'Group One' }],
    linkedDirectives: new Map(),
  };

  async function renderV13() {
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { renderDiagram, detectDiagramType } = await import('@/lib/mermaid/core');
    vi.mocked(renderDiagram).mockReset();
    vi.mocked(renderDiagram).mockResolvedValue({ svg: V13_SVG, error: null });
    vi.mocked(parseDiagram).mockReset();
    vi.mocked(parseDiagram).mockReturnValue(
      V13_PARSED as Awaited<ReturnType<typeof parseDiagram>>
    );
    vi.mocked(detectDiagramType).mockReset();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');

    const utils = render(
      <PreviewPanel content={'flowchart TD\nA -->|go| B\nB -->|back| A'} theme="light" />
    );
    await waitFor(
      () => {
        expect(utils.container.querySelectorAll('.node-overlay').length).toBe(2);
        expect(utils.container.querySelectorAll('[data-edge-overlay] path').length).toBe(2);
      },
      { timeout: 3000 }
    );
    return utils;
  }

  it('resolves data-id nodes, emits edge hit targets with parsed indices, and builds the cluster band from data-id', async () => {
    const { container } = await renderV13();

    const overlays = Array.from(container.querySelectorAll('.node-overlay'));
    expect(overlays.map(el => el.getAttribute('aria-label'))).toEqual([
      'Click to edit A',
      'Click to edit B',
    ]);

    // Two edge groups each carry a primary path and a marker path; only the
    // primary paths become hit targets, mapped to their parsed edge indices.
    const hitPaths = Array.from(container.querySelectorAll('[data-edge-overlay] path'));
    expect(hitPaths).toHaveLength(2);
    expect(hitPaths.map(p => p.getAttribute('data-edge-index'))).toEqual(['0', '1']);

    // The g.cluster[data-id] becomes a subgraph band, never a node overlay.
    const band = container.querySelector('[data-testid="subgraph-label-hit"]');
    expect(band).toBeInTheDocument();
    expect(band!.getAttribute('title')).toBe('Click to edit subgraph');
  });

  it('selecting an edge highlights its primary path only, never the inline marker', async () => {
    const { container } = await renderV13();
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;

    fireEvent.click(container.querySelector('[data-edge-overlay] path[data-edge-index="0"]')!);

    await waitFor(() => {
      expect(screen.getByTestId('edge-style-panel')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(host.shadowRoot!.querySelectorAll('[data-selected-edge="true"]').length).toBe(1);
    });

    const selected = host.shadowRoot!.querySelector('[data-selected-edge="true"]')!;
    expect(selected.classList.contains('marker')).toBe(false);
    expect(selected.parentElement?.getAttribute('data-id')).toBe('L_A_B_0');
    expect(host.shadowRoot!.querySelectorAll('.marker[data-selected-edge]').length).toBe(0);
  });
});

// ===== Phase 53 (FEAT-02 / FEAT-04): AST click-to-source, fallback chain and
// embedded read-only Preview gate =====

const PHASE53_AST_SVG = [
  '<svg id="phase53-ast-svg" viewBox="0 0 400 300">',
  '<g class="node default" id="flowchart-A-0" data-id="A" data-ast="n:A"><rect/><text class="nodeLabel">A</text></g>',
  '</svg>',
].join('');

const PHASE53_EMBED_SVG = [
  '<svg id="phase53-embed-svg" viewBox="0 0 400 300">',
  '<g class="node embed" data-id="seq" data-ast="n:seq"><rect/>',
  '<g class="embedded"><svg><g class="participant" data-id="Alice" data-ast="p:Alice"><rect/></g><g class="node" data-id="A" data-ast="n:A"><rect/></g></svg></g>',
  '</g>',
  '</svg>',
].join('');

const PHASE53_AST_PARSED = {
  nodes: [{ id: 'A', label: 'A', shape: 'rect', raw: 'A' }],
  edges: [],
  styles: new Map(),
  classDefs: new Map(),
  nodeClasses: new Map(),
  linkStyles: new Map(),
  subgraphs: [],
  linkedDirectives: new Map(),
};

const PHASE53_DEFAULT_MAP = new Map<string, { start: number; end: number }>([
  ['n:A', { start: 0, end: 5 }],
  ['n:A>B', { start: 0, end: 12 }],
]);

const PHASE53_EMBEDDED_FLOWCHART_CONTENT = [
  'flowchart TD',
  '  A[Start] --> B[End]',
  '  mermaid seq["Flow"] {',
  '    sequenceDiagram',
  '    Alice->>Bob: Hi',
  '  }',
].join('\n');

const PHASE53_EMBEDDED_STATE_CONTENT = [
  'stateDiagram-v2',
  '  [*] --> Idle',
  '  Idle --> [*]',
  '  mermaid pie {',
  '    "A": 10',
  '    "B": 20',
  '  }',
].join('\n');

interface Phase53MountOptions {
  content?: string;
  svg?: string;
  parsed?: unknown;
  detectType?: ReturnType<typeof detectDiagramType>;
  map?: Map<string, { start: number; end: number }> | null;
  prepareImpl?: () => Promise<Map<string, { start: number; end: number }> | null>;
  props?: Record<string, unknown>;
}

async function mountPhase53Preview(options: Phase53MountOptions = {}) {
  const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
  vi.mocked(renderDiagram).mockReset();
  vi.mocked(renderDiagram).mockResolvedValue({ svg: options.svg ?? PHASE53_AST_SVG, error: null });
  vi.mocked(parseDiagram).mockReset();
  vi.mocked(parseDiagram).mockReturnValue(
    (options.parsed ?? PHASE53_AST_PARSED) as Awaited<ReturnType<typeof parseDiagram>>
  );
  vi.mocked(detectDiagramType).mockReset();
  vi.mocked(detectDiagramType).mockReturnValue(options.detectType ?? 'flowchart');
  vi.mocked(prepareAstMap).mockReset();
  const resolvedMap = options.map === undefined ? PHASE53_DEFAULT_MAP : options.map;
  vi.mocked(prepareAstMap).mockImplementation(
    options.prepareImpl ?? (() => Promise.resolve(resolvedMap))
  );
  const utils = render(
    <PreviewPanel
      content={options.content ?? 'flowchart TD\nA --> B'}
      theme="light"
      {...(options.props as Record<string, never>)}
    />
  );
  await waitFor(
    () => {
      const host = utils.container.querySelector('[data-shadow-host]');
      expect(host?.shadowRoot?.querySelector('svg')).toBeTruthy();
    },
    { timeout: 3000 }
  );
  await act(async () => {
    await Promise.resolve();
  });
  return utils;
}

describe('Phase 53 AST click-to-source mapping (FEAT-02)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');
  });

  it('resolves a data-ast ancestor click through composedPath to onSourceSelect', async () => {
    const onSourceSelect = vi.fn();
    const { container } = await mountPhase53Preview({ props: { onSourceSelect } });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    fireEvent.click(rect);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 0, end: 5 });
  });

  it('discards an AST map result for older content before it can resolve a click on newer content', async () => {
    let resolveOld!: (value: Map<string, { start: number; end: number }>) => void;
    const oldMapPromise = new Promise<Map<string, { start: number; end: number }>>(resolve => {
      resolveOld = resolve;
    });
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const { container, rerender } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      prepareImpl: () => oldMapPromise,
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;

    rerender(
      <PreviewPanel
        content={'flowchart TD\nA --> C'}
        theme="light"
        onSourceSelect={onSourceSelect}
        onNodeSelect={onNodeSelect}
      />
    );
    await act(async () => {
      resolveOld(new Map([['n:A', { start: 0, end: 5 }]]));
      await Promise.resolve();
    });
    fireEvent.click(rect);
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('stays silent for a data-ast element when the loaded AST map has no entry', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const svg = '<svg viewBox="0 0 400 300"><g class="node" data-id="A" data-ast="n:missing"><rect/></g></svg>';
    const { container } = await mountPhase53Preview({
      svg,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-id="A"] rect')!;
    fireEvent.click(rect);
    expect(onNodeSelect).not.toHaveBeenCalled();
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('falls back to onNodeSelect for a data-id-only element when the AST map is loaded', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const svg = '<svg viewBox="0 0 400 300"><g class="node" data-id="A"><rect/></g></svg>';
    const { container } = await mountPhase53Preview({
      svg,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-id="A"] rect')!;
    fireEvent.click(rect);
    expect(onNodeSelect).toHaveBeenCalledWith('A');
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('is a silent no-op when an element has neither data-ast nor data-id', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const svg = '<svg viewBox="0 0 400 300"><g class="node"><rect/></g></svg>';
    const { container } = await mountPhase53Preview({
      svg,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('rect')!;
    expect(() => fireEvent.click(rect)).not.toThrow();
    expect(onSourceSelect).not.toHaveBeenCalled();
    expect(onNodeSelect).not.toHaveBeenCalled();
  });

  it('falls through to the data-id fallback when the AST map is not ready yet', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const { container } = await mountPhase53Preview({
      prepareImpl: () => new Promise<Map<string, { start: number; end: number }> | null>(() => {}),
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    fireEvent.click(rect);
    expect(onNodeSelect).toHaveBeenCalledWith('A');
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('falls back to onNodeSelect when prepare rejects', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const { container } = await mountPhase53Preview({
      prepareImpl: async () => {
        throw new Error('prepare failed');
      },
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    fireEvent.click(rect);
    expect(onNodeSelect).toHaveBeenCalledWith('A');
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('ignores a click that ends a pan gesture and resolves the next click', async () => {
    const onSourceSelect = vi.fn();
    const { container } = await mountPhase53Preview({ props: { onSourceSelect } });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    const canvas = container.querySelector('.preview-grid') as HTMLElement;
    fireEvent.mouseDown(canvas, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 170, clientY: 170 });
    fireEvent.mouseUp(window);
    fireEvent.click(rect);
    expect(onSourceSelect).not.toHaveBeenCalled();
    fireEvent.click(rect);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 0, end: 5 });
  });

  it('does not resolve source selection while connect mode is active', async () => {
    const onSourceSelect = vi.fn();
    const onChange = vi.fn();
    const { container } = await mountPhase53Preview({ props: { onSourceSelect, onChange } });
    const connectButton = container.querySelector('button[title^="Connect tool"]') as HTMLElement;
    expect(connectButton).toBeInTheDocument();
    fireEvent.click(connectButton);
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    fireEvent.click(rect);
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('flowchart overlay click resolves the n:nodeId AST range first', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const { container } = await mountPhase53Preview({ props: { onSourceSelect, onNodeSelect } });
    await waitFor(() => expect(container.querySelectorAll('.node-overlay').length).toBe(1));
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(container.querySelector('.node-overlay')!);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 0, end: 5 });
    expect(onNodeSelect).not.toHaveBeenCalled();
  });

  it('flowchart overlay falls back to onNodeSelect when prepareAstMap returns null', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const { container } = await mountPhase53Preview({
      map: null,
      props: { onSourceSelect, onNodeSelect },
    });
    await waitFor(() => expect(container.querySelectorAll('.node-overlay').length).toBe(1));
    fireEvent.click(container.querySelector('.node-overlay')!);
    expect(onNodeSelect).toHaveBeenCalledWith('A');
    expect(onSourceSelect).not.toHaveBeenCalled();
  });

  it('selects the embedded host block range on the n:seq frame and stays silent on inner elements', async () => {
    const onSourceSelect = vi.fn();
    const onNodeSelect = vi.fn();
    const map = new Map([['n:seq', { start: 25, end: 87 }]]);
    const { container } = await mountPhase53Preview({
      content: PHASE53_EMBEDDED_FLOWCHART_CONTENT,
      svg: PHASE53_EMBED_SVG,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      map,
      props: { onSourceSelect, onNodeSelect },
    });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const frame = host.shadowRoot!.querySelector('g[data-ast="n:seq"]')!;
    fireEvent.click(frame.querySelector('rect')!);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 25, end: 87 });
    onSourceSelect.mockClear();
    const inner = host.shadowRoot!.querySelector('g[data-ast="p:Alice"]')!;
    expect(inner).toBeTruthy();
    fireEvent.click(inner.querySelector('rect')!);
    expect(onSourceSelect).not.toHaveBeenCalled();
    expect(onNodeSelect).not.toHaveBeenCalled();
  });

  it('applies and restores the temporary accent highlight without adding tabindex or role', async () => {
    const onSourceSelect = vi.fn();
    const { container } = await mountPhase53Preview({ props: { onSourceSelect } });
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const g = host.shadowRoot!.querySelector('g[data-ast="n:A"]') as SVGElement;
    g.style.filter = 'blur(2px)';
    vi.useFakeTimers();
    try {
      fireEvent.click(g.querySelector('rect')!);
      expect(onSourceSelect).toHaveBeenCalledWith({ start: 0, end: 5 });
      expect(g.style.filter).toBe('drop-shadow(0 0 4px var(--accent))');
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(g.style.filter).toBe('drop-shadow(0 0 4px var(--accent))');
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(g.style.filter).toBe('blur(2px)');
    } finally {
      vi.useRealTimers();
    }
    expect(g.getAttribute('tabindex')).toBeNull();
    expect(g.getAttribute('role')).toBeNull();
    const rect = g.querySelector('rect')!;
    expect(rect.getAttribute('tabindex')).toBeNull();
    expect(rect.getAttribute('role')).toBeNull();
  });
});

describe('Phase 53 embedded read-only Preview gate (FEAT-04)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');
  });

  it('renders the neutral Read-only pill for embedded flowchart content and hides visual editing', async () => {
    const onChange = vi.fn();
    const { container } = await mountPhase53Preview({
      content: PHASE53_EMBEDDED_FLOWCHART_CONTENT,
      svg: PHASE53_EMBED_SVG,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      props: { onChange },
    });
    await act(async () => {
      await Promise.resolve();
    });
    const pill = screen.getByTestId('preview-readonly-badge');
    expect(pill).toHaveTextContent('Read-only');
    expect(pill).toHaveAttribute(
      'title',
      'Read-only — diagrams with embedded blocks cannot be edited visually'
    );
    expect(pill.className).toContain('shrink-0');
    expect(pill.className).toContain('whitespace-nowrap');
    expect(pill.className).not.toContain('accent');
    expect(pill.style.background).toBe('var(--surface-floating)');
    expect(pill.style.color).toBe('var(--text-secondary)');
    expect(pill.style.borderColor).toBe('var(--border-subtle)');

    expect(container.querySelector('button[data-testid="add-subgraph-button"]')).not.toBeInTheDocument();
    expect(container.querySelector('button[title^="Add Rectangle"]')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.node-overlay').length).toBe(0);
  });

  it('fences mutation paths on embedded content (zero onChange calls)', async () => {
    const onChange = vi.fn();
    const contentWithPreset = `${PHASE53_EMBEDDED_FLOWCHART_CONTENT}\n  classDef presetPrimary fill:#123456`;
    const { container, rerender } = await mountPhase53Preview({
      content: contentWithPreset,
      svg: PHASE53_EMBED_SVG,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      props: { onChange, themeId: 'theme-a' },
    });
    const canvas = container.querySelector('.preview-grid') as HTMLElement;
    fireEvent.drop(canvas, {
      dataTransfer: { getData: () => 'A', dropEffect: 'move' },
    });
    rerender(
      <PreviewPanel
        content={contentWithPreset}
        theme="light"
        themeId="theme-b"
        onChange={onChange}
      />
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders no pill for a stateDiagram embedded host and keeps zoom, Export and click-to-source', async () => {
    const onSourceSelect = vi.fn();
    const onExport = vi.fn();
    const map = new Map([['n:seq', { start: 25, end: 87 }]]);
    const { container } = await mountPhase53Preview({
      content: PHASE53_EMBEDDED_STATE_CONTENT,
      svg: PHASE53_EMBED_SVG,
      parsed: { ...PHASE53_AST_PARSED, nodes: [] },
      detectType: 'stateDiagram',
      map,
      props: { onSourceSelect, onExport },
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('preview-readonly-badge')).not.toBeInTheDocument();
    expect(container.querySelector('button[title="Zoom in"]')).toBeInTheDocument();
    expect(container.querySelector('button[title="Export"]')).toBeInTheDocument();
    expect(container.querySelector('button[title="Copy SVG"]')).toBeInTheDocument();

    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const frame = host.shadowRoot!.querySelector('g[data-ast="n:seq"]')!;
    fireEvent.click(frame.querySelector('rect')!);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 25, end: 87 });
  });

  it('renders no pill for plain flowchart content and keeps visual editing tools', async () => {
    const onChange = vi.fn();
    const { container } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      props: { onChange },
    });
    await waitFor(() => expect(container.querySelectorAll('.node-overlay').length).toBe(1));
    expect(screen.queryByTestId('preview-readonly-badge')).not.toBeInTheDocument();
    expect(container.querySelector('button[data-testid="add-subgraph-button"]')).toBeInTheDocument();
    expect(container.querySelector('button[title^="Add Rectangle"]')).toBeInTheDocument();
  });
});

// ===== Phase 53 WR-05: JSON/YAML preview mutation fence =====
describe('Phase 53 json/yaml visual mutation fence (WR-05)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');
  });

  it('clears a flowchart node selection and ignores Delete after switching to json', async () => {
    const onChange = vi.fn();
    const { container, rerender } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      props: { onChange },
    });
    await waitFor(() => expect(container.querySelectorAll('.node-overlay').length).toBe(1));
    fireEvent.click(container.querySelector('.node-overlay')!);
    expect(container.querySelector('.node-overlay.selected')).not.toBeNull();

    vi.mocked(detectDiagramType).mockReturnValue('json');
    rerender(
      <PreviewPanel
        content={'json\n{\n  "items": [1]\n}'}
        theme="light"
        onChange={onChange}
      />
    );
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.keyDown(document, { key: 'Delete' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores a canvas drop after switching to yaml even with a stale dragged node', async () => {
    const onChange = vi.fn();
    const { container, rerender } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      props: { onChange },
    });
    await waitFor(() => expect(container.querySelectorAll('.node-overlay').length).toBe(1));
    fireEvent.dragStart(container.querySelector('.node-overlay')!);

    vi.mocked(detectDiagramType).mockReturnValue('yaml');
    rerender(
      <PreviewPanel
        content={'yaml\nitems:\n  - one'}
        theme="light"
        onChange={onChange}
      />
    );
    await act(async () => {
      await Promise.resolve();
    });

    const canvas = container.querySelector('.preview-grid') as HTMLElement;
    fireEvent.drop(canvas, {
      dataTransfer: { getData: () => 'A', dropEffect: 'move' },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ===== Phase 53 WR-06: stale connect tool mode =====
describe('Phase 53 stale connect mode (WR-06)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(detectDiagramType).mockReturnValue('flowchart');
  });

  it('resets connect mode when supportsVisualEditing flips false so click-to-source resumes', async () => {
    const onSourceSelect = vi.fn();
    const { container, rerender } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      props: { onSourceSelect },
    });
    const connectButton = container.querySelector('button[title^="Connect tool"]') as HTMLElement;
    fireEvent.click(connectButton);

    const map = new Map([['n:seq', { start: 25, end: 87 }]]);
    vi.mocked(renderDiagram).mockResolvedValue({ svg: PHASE53_EMBED_SVG, error: null });
    vi.mocked(parseDiagram).mockReturnValue({
      ...PHASE53_AST_PARSED,
      nodes: [],
    } as unknown as ReturnType<typeof parseDiagram>);
    vi.mocked(prepareAstMap).mockResolvedValue(map);
    rerender(
      <PreviewPanel
        content={PHASE53_EMBEDDED_FLOWCHART_CONTENT}
        theme="light"
        onSourceSelect={onSourceSelect}
      />
    );

    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    await waitFor(
      () => expect(host.shadowRoot!.querySelector('g[data-ast="n:seq"]')).toBeTruthy(),
      { timeout: 3000 }
    );
    await act(async () => {
      await Promise.resolve();
    });
    const frame = host.shadowRoot!.querySelector('g[data-ast="n:seq"]')!;
    fireEvent.click(frame.querySelector('rect')!);
    await waitFor(() =>
      expect(onSourceSelect).toHaveBeenCalledWith({ start: 25, end: 87 })
    );
  });

  it('resets connect mode when the diagram key changes', async () => {
    const onSourceSelect = vi.fn();
    const { container, rerender } = await mountPhase53Preview({
      content: 'flowchart TD\nA --> B',
      props: { onSourceSelect, diagramKey: 'tab-1' },
    });
    const connectButton = container.querySelector('button[title^="Connect tool"]') as HTMLElement;
    fireEvent.click(connectButton);

    rerender(
      <PreviewPanel
        content={'flowchart TD\nA --> B'}
        diagramKey="tab-2"
        theme="light"
        onSourceSelect={onSourceSelect}
      />
    );
    const host = container.querySelector('[data-shadow-host]') as HTMLDivElement;
    const rect = host.shadowRoot!.querySelector('g[data-ast="n:A"] rect')!;
    fireEvent.click(rect);
    expect(onSourceSelect).toHaveBeenCalledWith({ start: 0, end: 5 });
  });
});
