import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Sidebar } from '../Sidebar';
import { registerSearchOpener, unregisterSearchOpener } from '@/lib/editor/codeViewRegistry';
import * as searchActions from '@/lib/editor/searchActions';

vi.mock('@/services/storage/database', () => ({
  getFolders: vi.fn().mockResolvedValue([]),
  getDiagrams: vi.fn().mockResolvedValue([]),
  getTags: vi.fn().mockResolvedValue([]),
  getAllDiagramTags: vi.fn().mockResolvedValue([]),
  createFolder: vi.fn(),
  deleteFolder: vi.fn(),
  deleteDiagram: vi.fn(),
  deleteDiagrams: vi.fn(),
  updateFolder: vi.fn(),
  updateDiagram: vi.fn(),
  getDiagramTags: vi.fn().mockResolvedValue([]),
  toggleDiagramTag: vi.fn(),
  createTag: vi.fn(),
  moveDiagramsToFolder: vi.fn(),
}));

describe('Sidebar context-aware Ctrl+F shortcut', () => {
  beforeEach(() => {
    unregisterSearchOpener();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    unregisterSearchOpener();
  });

  function renderSidebarWithOutsideFocusTarget() {
    const utils = render(
      <div>
        <Sidebar
          onOpenDiagram={vi.fn()}
          onRefresh={vi.fn()}
          onNewDiagramInFolder={vi.fn()}
        />
        <button type="button" data-testid="outside-button">
          Outside
        </button>
      </div>
    );
    return utils;
  }

  it('focuses Sidebar search input and does NOT call openCodeSearch when focus is inside Sidebar', async () => {
    const openSpy = vi.spyOn(searchActions, 'openCodeSearch');
    const opener = vi.fn();
    registerSearchOpener(opener);

    renderSidebarWithOutsideFocusTarget();

    const sidebarInput = screen.getByRole('textbox') as HTMLInputElement;
    // Focus a button inside Sidebar (not the search input itself) so we prove Ctrl+F moves focus to searchRef
    const newDiagramBtn = screen.getAllByRole('button')[0];
    newDiagramBtn.focus();
    expect(document.activeElement).toBe(newDiagramBtn);

    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });

    await waitFor(() => expect(document.activeElement).toBe(sidebarInput));
    expect(openSpy).not.toHaveBeenCalled();
    expect(opener).not.toHaveBeenCalled();
  });

  it('opens code search and does NOT focus Sidebar search when focus is outside Sidebar and opener is registered', () => {
    const opener = vi.fn();
    registerSearchOpener(opener);

    renderSidebarWithOutsideFocusTarget();

    const outside = screen.getByTestId('outside-button');
    outside.focus();
    expect(document.activeElement).toBe(outside);

    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });

    expect(opener).toHaveBeenCalledWith({ replace: false });
    expect(document.activeElement).toBe(outside);
  });

  it('falls back to Sidebar search when focus is outside Sidebar and NO opener is registered, and ignores Ctrl+Shift+F', () => {
    renderSidebarWithOutsideFocusTarget();

    const outside = screen.getByTestId('outside-button');
    const sidebarInput = screen.getByRole('textbox');
    outside.focus();

    // Ctrl+Shift+F must NOT trigger Sidebar search (reserved for Focus Mode)
    fireEvent.keyDown(window, { key: 'F', ctrlKey: true, shiftKey: true });
    expect(document.activeElement).toBe(outside);

    // Ctrl+F with no code search opener falls back to Sidebar file search
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
    expect(document.activeElement).toBe(sidebarInput);
  });
});
