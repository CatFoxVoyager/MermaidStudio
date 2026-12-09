import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MobileWorkspace } from '../MobileWorkspace';
import * as searchActions from '@/lib/editor/searchActions';

vi.mock('@/editor/CodeEditor', () => ({
  CodeEditor: ({ value }: { value: string }) => <div data-testid="code-editor">{value}</div>,
}));

vi.mock('@/preview/PreviewPanel', () => ({
  PreviewPanel: ({ content }: { content: string }) => (
    <div data-testid="preview-panel">{content}</div>
  ),
}));

vi.mock('@/components/sidebar/Sidebar', () => ({
  Sidebar: () => <div data-testid="mobile-files-list" />,
}));

describe('MobileWorkspace - code search toggle', () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
    vi.restoreAllMocks();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('renders 48x48 mobile-code-search-toggle alongside intact code-chrome-collapse-toggle and dispatches openCodeSearch', () => {
    const openSpy = vi.spyOn(searchActions, 'openCodeSearch').mockReturnValue(true);

    render(
      <MobileWorkspace
        value="graph TD\nA-->B"
        onChange={vi.fn()}
        theme="light"
        themeId="default"
        onNewDiagramInFolder={vi.fn()}
      />
    );

    const collapseToggle = screen.getByTestId('code-chrome-collapse-toggle');
    expect(collapseToggle).toBeInTheDocument();
    expect(collapseToggle).toHaveAttribute('aria-expanded', 'true');
    expect(collapseToggle).toHaveAttribute('aria-controls', 'code-chrome-collapsible');

    fireEvent.click(collapseToggle);
    expect(collapseToggle).toHaveAttribute('aria-expanded', 'false');

    const searchToggle = screen.getByTestId('mobile-code-search-toggle');
    expect(searchToggle).toBeInTheDocument();
    expect(searchToggle.className).toContain('min-w-[48px]');
    expect(searchToggle.className).toContain('min-h-[48px]');

    fireEvent.click(searchToggle);
    expect(openSpy).toHaveBeenCalledWith({ replace: false });
  });
});
