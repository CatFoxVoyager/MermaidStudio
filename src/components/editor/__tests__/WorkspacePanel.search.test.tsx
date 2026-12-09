import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspacePanel } from '../WorkspacePanel';
import type { Tab } from '@/types';
import * as searchActions from '@/lib/editor/searchActions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe('WorkspacePanel - Find & Replace toolbar button', () => {
  const mockTabs: Tab[] = [
    {
      id: '1',
      diagram_id: 'diagram-1',
      title: 'Test',
      content: 'flowchart TD\n  A --> B',
      is_dirty: true,
      saved_content: 'flowchart TD\n  A --> C',
    },
  ];

  const mockProps = {
    tabs: mockTabs,
    activeTabId: '1',
    activeTab: mockTabs[0],
    theme: 'dark' as const,
    onSelectTab: vi.fn(),
    onCloseTab: vi.fn(),
    onContentChange: vi.fn(),
    onSave: vi.fn(),
    onShowHistory: vi.fn(),
    onShowExport: vi.fn(),
    onToggleAI: vi.fn(),
    onFullscreen: vi.fn(),
    onSaveTemplate: vi.fn(),
    onNewDiagram: vi.fn(),
    onShowTemplates: vi.fn(),
    onShowPalette: vi.fn(),
    onShowDiagramColors: vi.fn(),
    onShowAdvancedStyle: vi.fn(),
    onDiagramColorsClose: vi.fn(),
    onAdvancedStyleClose: vi.fn(),
    showDiagramColors: false,
    showAdvancedStyle: false,
    showAI: false,
    renderTimeMs: null,
    onRenderTime: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Find & Replace button next to Copy code and dispatches openCodeSearch({ replace: false })', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(searchActions, 'openCodeSearch').mockReturnValue(true);

    render(<WorkspacePanel {...mockProps} onOpenAIPanel={vi.fn()} />);
    const searchBtn = screen.getByTestId('workspace-code-search-button');
    expect(searchBtn).toBeInTheDocument();
    expect(searchBtn).not.toBeDisabled();

    await user.click(searchBtn);
    expect(openSpy).toHaveBeenCalledWith({ replace: false });
  });

  it('disables the Find & Replace button in Visual view or Diff view', async () => {
    const user = userEvent.setup();
    render(<WorkspacePanel {...mockProps} onOpenAIPanel={vi.fn()} />);

    const searchBtn = screen.getByTestId('workspace-code-search-button');
    expect(searchBtn).not.toBeDisabled();

    // Switch to Visual mode -> disabled
    await user.click(screen.getByTestId('workspace-view-visual'));
    expect(searchBtn).toBeDisabled();

    // Switch back to Split mode -> enabled
    await user.click(screen.getByTestId('workspace-view-split'));
    expect(searchBtn).not.toBeDisabled();

    // Enable Diff view -> disabled
    await user.click(screen.getByTitle('editor.compareWithSaved'));
    expect(searchBtn).toBeDisabled();
  });
});
