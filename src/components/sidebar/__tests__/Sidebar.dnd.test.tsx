import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Sidebar } from '../Sidebar';

const db = vi.hoisted(() => ({
  getFolders: vi.fn(),
  getDiagrams: vi.fn(),
  createFolder: vi.fn(),
  createDiagram: vi.fn(),
  deleteFolder: vi.fn(),
  deleteDiagram: vi.fn(),
  deleteDiagrams: vi.fn(),
  updateFolder: vi.fn(),
  updateDiagram: vi.fn(),
  getTags: vi.fn(),
  getDiagramTags: vi.fn(),
  getAllDiagramTags: vi.fn(),
  toggleDiagramTag: vi.fn(),
  createTag: vi.fn(),
  moveDiagramsToFolder: vi.fn(),
}));

vi.mock('@/services/storage/database', () => db);

const folders = [
  { id: 'folder-a', name: 'Architecture', parent_id: null, created_at: '2026-01-01' },
  { id: 'folder-sub', name: 'Sub', parent_id: 'folder-a', created_at: '2026-01-01' },
  { id: 'folder-b', name: 'Products', parent_id: null, created_at: '2026-01-01' },
];

const diagrams = [
  {
    id: 'diagram-in-a',
    title: 'Checkout Flow',
    content: 'flowchart TD\nA --> Checkout',
    folder_id: 'folder-a',
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
  {
    id: 'diagram-root',
    title: 'Release Workflow',
    content: 'flowchart TD\nA --> Release',
    folder_id: null,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
];

function createDataTransfer(initialTypes: string[] = []) {
  const data: Record<string, string> = {};
  const types = [...initialTypes];
  return {
    effectAllowed: 'none',
    dropEffect: 'none',
    types,
    setData: vi.fn((type: string, value: string) => {
      data[type] = value;
      if (!types.includes(type)) {
        types.push(type);
      }
    }),
    getData: vi.fn((type: string) => data[type] ?? ''),
  };
}

function getRowForTitle(title: string): HTMLElement {
  const label = screen.getByText(title);
  const row = label.closest('div.group');
  if (!row) {
    throw new Error(`Could not find row container for "${title}"`);
  }
  return row as HTMLElement;
}

describe('Sidebar desktop drag-and-drop and refreshKey preservation', () => {
  const onOpenDiagram = vi.fn();
  const onRefresh = vi.fn();
  const onNewDiagramInFolder = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    db.getFolders.mockResolvedValue(folders);
    db.getDiagrams.mockResolvedValue(diagrams);
    db.getTags.mockResolvedValue([]);
    db.getAllDiagramTags.mockResolvedValue([]);
    db.getDiagramTags.mockResolvedValue([]);
    db.moveDiagramsToFolder.mockResolvedValue(undefined);
  });

  it('preserves expanded folders when refreshKey increments', async () => {
    const { rerender } = render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
        refreshKey={0}
      />
    );

    const architectureFolder = await screen.findByText('Architecture');
    expect(screen.queryByText('Checkout Flow')).not.toBeInTheDocument();

    fireEvent.click(architectureFolder);
    expect(screen.getByText('Checkout Flow')).toBeInTheDocument();

    rerender(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
        refreshKey={1}
      />
    );

    await waitFor(() => expect(db.getDiagrams).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Checkout Flow')).toBeInTheDocument();
  });

  it('moves a root diagram into a collapsed folder on drop and expands the destination folder', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    await screen.findByText('Release Workflow');
    expect(screen.queryByText('Checkout Flow')).not.toBeInTheDocument();

    const releaseRow = getRowForTitle('Release Workflow');
    const architectureRow = getRowForTitle('Architecture');
    const dt = createDataTransfer();

    fireEvent.dragStart(releaseRow, { dataTransfer: dt });
    fireEvent.dragOver(architectureRow, { dataTransfer: dt });
    expect(architectureRow).toHaveAttribute('data-drop-active', 'true');

    fireEvent.drop(architectureRow, { dataTransfer: dt });

    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-root'], 'folder-a');
    });
    expect(await screen.findByText('Checkout Flow')).toBeInTheDocument();
  });

  it('shows the root drop banner when dragging a folder diagram and moves it to root on drop', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    fireEvent.click(await screen.findByText('Architecture'));
    const checkoutRow = getRowForTitle('Checkout Flow');
    const dt = createDataTransfer();

    fireEvent.dragStart(checkoutRow, { dataTransfer: dt });

    const rootBanner = screen.getByText('sidebar.dropToRoot').closest('div') as HTMLElement;
    expect(rootBanner).toBeInTheDocument();

    fireEvent.dragOver(rootBanner, { dataTransfer: dt });
    expect(rootBanner).toHaveAttribute('data-drop-active', 'true');

    fireEvent.drop(rootBanner, { dataTransfer: dt });

    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-in-a'], null);
    });
    expect(screen.queryByText('sidebar.dropToRoot')).not.toBeInTheDocument();
  });

  it('moves a folder diagram to root when dropped on a root diagram or empty list space', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    fireEvent.click(await screen.findByText('Architecture'));
    const checkoutRow = getRowForTitle('Checkout Flow');
    const releaseRow = getRowForTitle('Release Workflow');

    // Drop on root diagram
    const dt1 = createDataTransfer();
    fireEvent.dragStart(checkoutRow, { dataTransfer: dt1 });
    fireEvent.dragOver(releaseRow, { dataTransfer: dt1 });
    fireEvent.drop(releaseRow, { dataTransfer: dt1 });

    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-in-a'], null);
    });

    // Drop on empty list container space
    db.moveDiagramsToFolder.mockClear();
    const listContainer = screen.getByTestId('sidebar-tree-list');
    const dt2 = createDataTransfer();
    fireEvent.dragStart(checkoutRow, { dataTransfer: dt2 });
    fireEvent.dragOver(listContainer, { dataTransfer: dt2 });
    expect(listContainer).toHaveAttribute('data-drop-active', 'true');
    fireEvent.drop(listContainer, { dataTransfer: dt2 });

    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-in-a'], null);
    });
  });

  it('does not show root drop banner for root diagrams and cancels cleanly on dragEnd', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    await screen.findByText('Release Workflow');
    const releaseRow = getRowForTitle('Release Workflow');
    const dtRoot = createDataTransfer();

    fireEvent.dragStart(releaseRow, { dataTransfer: dtRoot });
    expect(screen.queryByText('sidebar.dropToRoot')).not.toBeInTheDocument();
    fireEvent.dragEnd(releaseRow, { dataTransfer: dtRoot });

    fireEvent.click(screen.getByText('Architecture'));
    const checkoutRow = getRowForTitle('Checkout Flow');
    const dtFolder = createDataTransfer();

    fireEvent.dragStart(checkoutRow, { dataTransfer: dtFolder });
    expect(screen.getByText('sidebar.dropToRoot')).toBeInTheDocument();

    fireEvent.dragEnd(checkoutRow, { dataTransfer: dtFolder });
    expect(screen.queryByText('sidebar.dropToRoot')).not.toBeInTheDocument();
    expect(db.moveDiagramsToFolder).not.toHaveBeenCalled();
  });

  it('targets nested subfolders and diagrams inside folders without bubbling and keeps highlight on child dragLeave', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    fireEvent.click(await screen.findByText('Architecture'));
    fireEvent.click(screen.getByText('Sub'));

    const releaseRow = getRowForTitle('Release Workflow');
    const architectureRow = getRowForTitle('Architecture');
    const subRow = getRowForTitle('Sub');
    const checkoutRow = getRowForTitle('Checkout Flow');

    // Dragging onto nested subfolder targets ONLY folder-sub
    const dtSub = createDataTransfer();
    fireEvent.dragStart(releaseRow, { dataTransfer: dtSub });
    fireEvent.dragOver(subRow, { dataTransfer: dtSub });
    expect(subRow).toHaveAttribute('data-drop-active', 'true');
    expect(architectureRow).not.toHaveAttribute('data-drop-active', 'true');

    fireEvent.drop(subRow, { dataTransfer: dtSub });
    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-root'], 'folder-sub');
    });

    // Dragging onto a diagram inside Architecture targets ONLY folder-a
    db.moveDiagramsToFolder.mockClear();
    const dtChild = createDataTransfer();
    fireEvent.dragStart(releaseRow, { dataTransfer: dtChild });
    fireEvent.dragOver(checkoutRow, { dataTransfer: dtChild });
    expect(architectureRow).toHaveAttribute('data-drop-active', 'true');

    // dragLeave whose relatedTarget is a child inside the folder preserves data-drop-active="true"
    // (jsdom lacks DragEvent so relatedTarget must be defined on the event as in real browsers)
    const childDragLeave = createEvent.dragLeave(architectureRow, { dataTransfer: dtChild });
    Object.defineProperty(childDragLeave, 'relatedTarget', { value: checkoutRow });
    fireEvent(architectureRow, childDragLeave);
    expect(architectureRow).toHaveAttribute('data-drop-active', 'true');

    fireEvent.drop(checkoutRow, { dataTransfer: dtChild });
    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
      expect(db.moveDiagramsToFolder).toHaveBeenCalledWith(['diagram-root'], 'folder-a');
    });
  });

  it('moves all selected diagrams together in select mode and clears selection after drop', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    fireEvent.click(await screen.findByText('Architecture'));
    fireEvent.click(screen.getByRole('button', { name: 'sidebar.enterSelectMode' }));

    const releaseRow = getRowForTitle('Release Workflow');
    const checkoutRow = getRowForTitle('Checkout Flow');
    const productsRow = getRowForTitle('Products');

    fireEvent.click(releaseRow);
    fireEvent.click(checkoutRow);
    expect(screen.getByText(/2 sidebar\.diagramsSelected/)).toBeInTheDocument();

    const dt = createDataTransfer();
    fireEvent.dragStart(checkoutRow, { dataTransfer: dt });
    fireEvent.dragOver(productsRow, { dataTransfer: dt });
    fireEvent.drop(productsRow, { dataTransfer: dt });

    await waitFor(() => {
      expect(db.moveDiagramsToFolder).toHaveBeenCalledTimes(1);
    });
    const [movedIds, targetFolderId] = db.moveDiagramsToFolder.mock.calls[0];
    expect(movedIds).toHaveLength(2);
    expect(movedIds).toEqual(expect.arrayContaining(['diagram-in-a', 'diagram-root']));
    expect(targetFolderId).toBe('folder-b');

    await waitFor(() => {
      expect(screen.queryByText(/sidebar\.diagramsSelected/)).not.toBeInTheDocument();
    });
  });

  it('disables dragging on mobileScreen, during search or tag filtering, and while renaming inline', async () => {
    db.getTags.mockResolvedValue([{ id: 'tag-1', name: 'core', color: '#3b82f6' }]);
    db.getAllDiagramTags.mockResolvedValue([{ diagram_id: 'diagram-root', tag_id: 'tag-1' }]);

    // 1. mobileScreen disables dragging
    const { unmount } = render(
      <Sidebar
        mobileScreen
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );
    await screen.findByText('Release Workflow');
    expect(getRowForTitle('Release Workflow')).not.toHaveAttribute('draggable', 'true');
    unmount();

    // 2. Desktop: draggable by default, disabled during search, tag filter, and inline rename
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    await screen.findByText('Release Workflow');
    expect(getRowForTitle('Release Workflow')).toHaveAttribute('draggable', 'true');

    // Search active
    const searchInput = screen.getByPlaceholderText('sidebar.searchPlaceholder');
    fireEvent.change(searchInput, { target: { value: 'Release' } });
    expect(getRowForTitle('Release Workflow')).not.toHaveAttribute('draggable', 'true');
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(getRowForTitle('Release Workflow')).toHaveAttribute('draggable', 'true');

    // Tag filter active
    fireEvent.click(screen.getByRole('button', { name: 'core' }));
    expect(getRowForTitle('Release Workflow')).not.toHaveAttribute('draggable', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'core' }));
    expect(getRowForTitle('Release Workflow')).toHaveAttribute('draggable', 'true');

    // Inline rename active
    fireEvent.contextMenu(getRowForTitle('Release Workflow'));
    fireEvent.click(await screen.findByText('sidebar.rename'));
    const renameInput = screen.getByDisplayValue('Release Workflow');
    const editingRow = renameInput.closest('div.group') as HTMLElement;
    expect(editingRow).not.toHaveAttribute('draggable', 'true');
  });

  it('ignores external drags without the custom diagram MIME type', async () => {
    render(
      <Sidebar
        onOpenDiagram={onOpenDiagram}
        onRefresh={onRefresh}
        onNewDiagramInFolder={onNewDiagramInFolder}
      />
    );

    await screen.findByText('Architecture');
    const architectureRow = getRowForTitle('Architecture');
    const externalDt = createDataTransfer(['text/plain']);

    fireEvent.dragOver(architectureRow, { dataTransfer: externalDt });
    expect(architectureRow).not.toHaveAttribute('data-drop-active', 'true');

    fireEvent.drop(architectureRow, { dataTransfer: externalDt });
    expect(db.moveDiagramsToFolder).not.toHaveBeenCalled();
  });
});
