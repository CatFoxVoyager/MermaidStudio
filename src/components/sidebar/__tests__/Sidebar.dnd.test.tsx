import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
});
