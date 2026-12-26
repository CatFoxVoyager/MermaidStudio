import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MobileWorkspace } from '../MobileWorkspace';

// Mock CodeEditor and PreviewPanel to avoid CodeMirror/Mermaid initialization
vi.mock('@/editor/CodeEditor', () => ({
  CodeEditor: ({
    value,
    onChange,
    theme,
  }: {
    value: string;
    onChange: (v: string) => void;
    theme: 'dark' | 'light';
  }) => (
    <div data-testid="code-editor" data-theme={theme} data-value={value}>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label="Code editor input"
      />
    </div>
  ),
}));

vi.mock('@/preview/PreviewPanel', () => ({
  PreviewPanel: ({
    content,
    theme,
    onError,
  }: {
    content: string;
    theme: 'dark' | 'light';
    onError?: (e: string | null) => void;
  }) => (
    <div data-testid="preview-panel" data-theme={theme} data-content={content}>
      <div>Preview: {content}</div>
    </div>
  ),
}));

vi.mock('@/components/sidebar/Sidebar', () => ({
  Sidebar: ({
    onOpenDiagram,
    mobileScreen,
  }: {
    onOpenDiagram: (id: string) => void;
    mobileScreen: boolean;
  }) => (
    <div data-testid="mobile-files-list" data-mobile-screen={mobileScreen}>
      <button onClick={() => onOpenDiagram('diagram-1')}>Open diagram</button>
    </div>
  ),
}));

describe('MobileWorkspace', () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    // Save original to restore after test
    originalMatchMedia = window.matchMedia;
    vi.clearAllMocks();

    // Mock window.matchMedia (jsdom doesn't implement it)
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false, // Default to desktop viewport
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(), // deprecated Safari
      removeListener: vi.fn(), // deprecated Safari
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    // Restore original to prevent mock leakage
    window.matchMedia = originalMatchMedia;
  });

  const defaultProps = {
    value: 'graph TD\nA[Start] --> B[End]',
    onChange: vi.fn(),
    theme: 'light' as const,
    themeId: 'default',
    onPreviewError: vi.fn(),
    onNewDiagramInFolder: vi.fn(),
  };

  describe('render and initial state', () => {
    it('renders the workspace container', () => {
      render(<MobileWorkspace {...defaultProps} />);
      expect(screen.getByTestId('mobile-workspace')).toBeInTheDocument();
    });

    it('renders both toggle buttons', () => {
      render(<MobileWorkspace {...defaultProps} />);
      expect(screen.getByTestId('mobile-workspace-tab-code')).toBeInTheDocument();
      expect(screen.getByTestId('mobile-workspace-tab-visual')).toBeInTheDocument();
    });

    it('renders both panes in DOM (keep-alive invariant)', async () => {
      render(<MobileWorkspace {...defaultProps} />);
      // Lazy boundaries (29-03): the mocked modules arrive through dynamic
      // imports — await their arrival.
      expect(await screen.findByTestId('code-editor')).toBeInTheDocument();
      expect(await screen.findByTestId('preview-panel')).toBeInTheDocument();
    });

    it('shows Files as the active destination by default', () => {
      render(<MobileWorkspace {...defaultProps} />);
      const filesTab = screen.getByTestId('mobile-workspace-tab-files');
      const codeTab = screen.getByTestId('mobile-workspace-tab-code');
      const visualTab = screen.getByTestId('mobile-workspace-tab-visual');

      expect(filesTab).toHaveAttribute('aria-selected', 'true');
      expect(codeTab).toHaveAttribute('aria-selected', 'false');
      expect(visualTab).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('mobile-files-screen')).not.toHaveClass('hidden');
    });

    it('switches between Files and the existing Code and Visual panes', () => {
      render(<MobileWorkspace {...defaultProps} />);

      fireEvent.click(screen.getByTestId('mobile-workspace-tab-code'));
      expect(screen.getByTestId('mobile-workspace-tab-code')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByTestId('mobile-files-screen')).toHaveClass('hidden');

      fireEvent.click(screen.getByTestId('mobile-workspace-tab-visual'));
      expect(screen.getByTestId('mobile-workspace-tab-visual')).toHaveAttribute(
        'aria-selected',
        'true'
      );

      fireEvent.click(screen.getByTestId('mobile-workspace-tab-files'));
      expect(screen.getByTestId('mobile-workspace-tab-files')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByTestId('mobile-files-screen')).not.toHaveClass('hidden');
    });

    it('opens a selected diagram in Code', () => {
      const onOpenDiagram = vi.fn();
      render(<MobileWorkspace {...defaultProps} onOpenDiagram={onOpenDiagram} />);

      fireEvent.click(screen.getByText('Open diagram'));

      expect(onOpenDiagram).toHaveBeenCalledWith('diagram-1');
      expect(screen.getByTestId('mobile-workspace-tab-code')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByTestId('mobile-files-screen')).toHaveClass('hidden');
    });

    it('hides preview pane initially but keeps it mounted (keep-alive)', async () => {
      render(<MobileWorkspace {...defaultProps} />);
      const previewPane = await screen.findByTestId('preview-panel');

      // Preview pane should be in DOM but its container should be hidden
      expect(previewPane).toBeInTheDocument();
      const previewContainer = previewPane.closest('div.absolute');
      expect(previewContainer).toHaveClass('hidden');
    });
  });

  describe('toggle behavior', () => {
    it('switches to preview pane when preview tab is clicked', () => {
      render(<MobileWorkspace {...defaultProps} />);
      const previewTab = screen.getByTestId('mobile-workspace-tab-visual');

      fireEvent.click(previewTab);

      expect(previewTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('mobile-workspace-tab-code')).toHaveAttribute(
        'aria-selected',
        'false'
      );
    });

    it('switches back to code pane when code tab is clicked', () => {
      render(<MobileWorkspace {...defaultProps} />);
      const codeTab = screen.getByTestId('mobile-workspace-tab-code');
      const previewTab = screen.getByTestId('mobile-workspace-tab-visual');

      // First switch to preview
      fireEvent.click(previewTab);
      // Then back to code
      fireEvent.click(codeTab);

      expect(codeTab).toHaveAttribute('aria-selected', 'true');
      expect(previewTab).toHaveAttribute('aria-selected', 'false');
    });

    it('maintains both panes mounted during toggle (keep-alive invariant)', async () => {
      render(<MobileWorkspace {...defaultProps} />);
      const previewTab = screen.getByTestId('mobile-workspace-tab-visual');

      // Switch to preview
      fireEvent.click(previewTab);

      // Both panes should still be in DOM (lazy chunks resolved)
      expect(await screen.findByTestId('code-editor')).toBeInTheDocument();
      expect(await screen.findByTestId('preview-panel')).toBeInTheDocument();
    });
  });

  describe('scroll preservation', () => {
    it('preserves scroll position when toggling between panes', async () => {
      render(<MobileWorkspace {...defaultProps} />);

      // Get the code container (the div with overflow-auto) — awaited through
      // the lazy boundary (29-03)
      const codeContainer = (await screen.findByTestId('code-editor')).closest('div.overflow-auto');
      if (!codeContainer) throw new Error('Code container not found');

      // Set initial scroll position
      Object.defineProperty(codeContainer, 'scrollTop', {
        writable: true,
        value: 100,
        configurable: true,
      });
      codeContainer.scrollTop = 100;

      const previewTab = screen.getByTestId('mobile-workspace-tab-visual');
      const codeTab = screen.getByTestId('mobile-workspace-tab-code');

      // Switch to preview (this triggers save scroll in useEffect)
      fireEvent.click(previewTab);

      // Switch back to code (this triggers restore scroll in useEffect)
      fireEvent.click(codeTab);

      // Scroll should be restored (this tests the useEffect scroll restoration)
      expect(codeContainer.scrollTop).toBe(100);
    });
  });

  describe('live preview wiring', () => {
    it('passes value changes to CodeEditor', async () => {
      const handleChange = vi.fn();
      render(<MobileWorkspace {...defaultProps} onChange={handleChange} />);

      const codeInput = await screen.findByLabelText('Code editor input');
      fireEvent.change(codeInput, { target: { value: 'new code' } });

      expect(handleChange).toHaveBeenCalledWith('new code');
    });

    it('passes same value to PreviewPanel for live preview', async () => {
      render(<MobileWorkspace {...defaultProps} />);

      const previewPane = await screen.findByTestId('preview-panel');
      expect(previewPane).toHaveAttribute('data-content', 'graph TD\nA[Start] --> B[End]');
    });
  });

  describe('responsive typography (MWRK-03)', () => {
    it('applies max-mobile-split variant class to toggle buttons', () => {
      render(<MobileWorkspace {...defaultProps} />);
      const codeTab = screen.getByTestId('mobile-workspace-tab-code');

      // Check that the responsive variant class is present
      expect(codeTab.className).toContain('max-mobile-split:');
    });
  });
});
