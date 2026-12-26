import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Diagram } from '@/types';
import {
  AUTO_EXPAND_DELAY_MS,
  DIAGRAM_DRAG_MIME,
  ROOT_DROP_TARGET,
  useSidebarDragDrop,
} from '../useSidebarDragDrop';

const diagrams: Diagram[] = [
  {
    id: 'diagram-in-a',
    title: 'Checkout Flow',
    content: 'flowchart TD\nA-->B',
    folder_id: 'folder-a',
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
  {
    id: 'diagram-in-a-2',
    title: 'Billing Flow',
    content: 'flowchart TD\nA-->C',
    folder_id: 'folder-a',
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
  {
    id: 'diagram-root',
    title: 'Release Workflow',
    content: 'flowchart TD\nA-->D',
    folder_id: null,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
  {
    id: 'diagram-other',
    title: 'Unselected Diagram',
    content: 'flowchart TD\nA-->E',
    folder_id: 'folder-b',
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  },
];

interface MockDataTransfer {
  effectAllowed: string;
  dropEffect: string;
  types: string[];
  data: Record<string, string>;
  setData: ReturnType<typeof vi.fn>;
  getData: ReturnType<typeof vi.fn>;
}

function createMockDataTransfer(initialTypes: string[] = []): MockDataTransfer {
  const data: Record<string, string> = {};
  const types = [...initialTypes];
  return {
    effectAllowed: 'none',
    dropEffect: 'none',
    types,
    data,
    setData: vi.fn((type: string, value: string) => {
      data[type] = value;
      if (!types.includes(type)) {
        types.push(type);
      }
    }),
    getData: vi.fn((type: string) => data[type] ?? ''),
  };
}

function createMockDragEvent(options?: {
  dataTransfer?: MockDataTransfer;
  containsRelatedTarget?: boolean;
  relatedTarget?: EventTarget | null;
}) {
  const dataTransfer = options?.dataTransfer ?? createMockDataTransfer();
  const currentTarget = {
    contains: vi.fn(() => options?.containsRelatedTarget ?? false),
  };
  const event = {
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    dataTransfer,
    currentTarget,
    relatedTarget: options?.relatedTarget ?? null,
  };
  return event as unknown as React.DragEvent & {
    preventDefault: ReturnType<typeof vi.fn>;
    stopPropagation: ReturnType<typeof vi.fn>;
    dataTransfer: MockDataTransfer;
    currentTarget: { contains: ReturnType<typeof vi.fn> };
  };
}

describe('useSidebarDragDrop', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('handles single diagram drag start, valid folder dragOver, and drop', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    const { result } = renderHook(() =>
      useSidebarDragDrop({
        diagrams,
        selectedIds: new Set(),
        enabled: true,
        onMoveToFolder,
        onAutoExpandFolder,
      })
    );

    const dt = createMockDataTransfer();
    const startEvent = createMockDragEvent({ dataTransfer: dt });
    const dragProps = result.current.getDiagramDragProps(diagrams[2], true);
    expect(dragProps.draggable).toBe(true);

    act(() => {
      dragProps.onDragStart?.(startEvent);
    });

    expect(result.current.draggedIds).toEqual(['diagram-root']);
    expect(result.current.isDragging).toBe(true);
    expect(result.current.showRootDropZone).toBe(false);
    expect(dt.effectAllowed).toBe('move');
    expect(dt.setData).toHaveBeenCalledWith(DIAGRAM_DRAG_MIME, JSON.stringify(['diagram-root']));
    expect(result.current.isValidDropTarget('folder-a')).toBe(true);
    expect(result.current.isValidDropTarget(null)).toBe(false);

    const overEvent = createMockDragEvent({ dataTransfer: dt });
    act(() => {
      result.current.getFolderDropProps('folder-a', true).onDragOver?.(overEvent);
    });

    expect(overEvent.stopPropagation).toHaveBeenCalled();
    expect(overEvent.preventDefault).toHaveBeenCalled();
    expect(dt.dropEffect).toBe('move');
    expect(result.current.dropTarget).toBe('folder-a');

    const dropEvent = createMockDragEvent({ dataTransfer: dt });
    act(() => {
      result.current.getFolderDropProps('folder-a', true).onDrop?.(dropEvent);
    });

    expect(dropEvent.stopPropagation).toHaveBeenCalled();
    expect(dropEvent.preventDefault).toHaveBeenCalled();
    expect(onMoveToFolder).toHaveBeenCalledTimes(1);
    expect(onMoveToFolder).toHaveBeenCalledWith(['diagram-root'], 'folder-a');
    expect(result.current.draggedIds).toEqual([]);
    expect(result.current.isDragging).toBe(false);
    expect(result.current.dropTarget).toBeNull();
  });

  it('handles multi-select mixed-folder batches, no-op batches, and unselected single drags', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    // Mixed batch: one in folder-a, one at root
    const { result, rerender } = renderHook(
      ({ selectedIds }) =>
        useSidebarDragDrop({
          diagrams,
          selectedIds,
          enabled: true,
          onMoveToFolder,
          onAutoExpandFolder,
        }),
      { initialProps: { selectedIds: new Set(['diagram-in-a', 'diagram-root']) } }
    );

    const dt = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[0], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dt }));
    });

    expect(result.current.draggedIds).toEqual(['diagram-in-a', 'diagram-root']);
    expect(result.current.showRootDropZone).toBe(true);
    expect(result.current.isValidDropTarget('folder-a')).toBe(true);
    expect(result.current.isValidDropTarget(null)).toBe(true);

    const dropMixed = createMockDragEvent({ dataTransfer: dt });
    act(() => {
      result.current.getFolderDropProps('folder-a', true).onDrop?.(dropMixed);
    });

    expect(onMoveToFolder).toHaveBeenCalledWith(['diagram-in-a', 'diagram-root'], 'folder-a');

    // Dragging an unselected diagram while others are selected drags ONLY that diagram
    const dtUnselected = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[3], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dtUnselected }));
    });
    expect(result.current.draggedIds).toEqual(['diagram-other']);
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[3], true)
        .onDragEnd?.(createMockDragEvent({ dataTransfer: dtUnselected }));
    });

    // All-in-same-folder no-op batch
    rerender({ selectedIds: new Set(['diagram-in-a', 'diagram-in-a-2']) });
    onMoveToFolder.mockClear();

    const dtNoOp = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[0], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dtNoOp }));
    });

    expect(result.current.isValidDropTarget('folder-a')).toBe(false);

    const overNoOp = createMockDragEvent({ dataTransfer: dtNoOp });
    act(() => {
      result.current.getFolderDropProps('folder-a', false).onDragOver?.(overNoOp);
    });
    expect(overNoOp.preventDefault).not.toHaveBeenCalled();
    expect(result.current.dropTarget).toBeNull();

    const dropNoOp = createMockDragEvent({ dataTransfer: dtNoOp });
    act(() => {
      result.current.getFolderDropProps('folder-a', false).onDrop?.(dropNoOp);
    });
    expect(dropNoOp.preventDefault).not.toHaveBeenCalled();
    expect(onMoveToFolder).not.toHaveBeenCalled();
  });

  it('rejects external drags lacking the custom diagram MIME type', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    const { result } = renderHook(() =>
      useSidebarDragDrop({
        diagrams,
        selectedIds: new Set(),
        enabled: true,
        onMoveToFolder,
        onAutoExpandFolder,
      })
    );

    for (const externalTypes of [['text/plain'], ['Files']]) {
      const externalDt = createMockDataTransfer(externalTypes);
      const folderOver = createMockDragEvent({ dataTransfer: externalDt });
      const folderDrop = createMockDragEvent({ dataTransfer: externalDt });
      const rootOver = createMockDragEvent({ dataTransfer: externalDt });
      const rootDrop = createMockDragEvent({ dataTransfer: externalDt });

      act(() => {
        result.current.getFolderDropProps('folder-a', false).onDragOver?.(folderOver);
        result.current.getFolderDropProps('folder-a', false).onDrop?.(folderDrop);
        result.current.getRootDropProps().onDragOver?.(rootOver);
        result.current.getRootDropProps().onDrop?.(rootDrop);
      });

      expect(folderOver.preventDefault).not.toHaveBeenCalled();
      expect(folderDrop.preventDefault).not.toHaveBeenCalled();
      expect(rootOver.preventDefault).not.toHaveBeenCalled();
      expect(rootDrop.preventDefault).not.toHaveBeenCalled();
      expect(result.current.dropTarget).toBeNull();
    }

    act(() => {
      vi.advanceTimersByTime(AUTO_EXPAND_DELAY_MS + 100);
    });

    expect(onAutoExpandFolder).not.toHaveBeenCalled();
    expect(onMoveToFolder).not.toHaveBeenCalled();
  });

  it('auto-expands collapsed folders after 500ms, ignores child dragleave, and cancels timers cleanly', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    const { result, unmount } = renderHook(() =>
      useSidebarDragDrop({
        diagrams,
        selectedIds: new Set(),
        enabled: true,
        onMoveToFolder,
        onAutoExpandFolder,
      })
    );

    const dt = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[2], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dt }));
    });

    // Repeated dragOver ticks on collapsed folder should fire auto-expand only once after 500ms
    act(() => {
      result.current
        .getFolderDropProps('folder-a', false)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
      vi.advanceTimersByTime(250);
      result.current
        .getFolderDropProps('folder-a', false)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
    });

    // Child dragleave inside currentTarget must keep dropTarget and timer intact
    act(() => {
      result.current
        .getFolderDropProps('folder-a', false)
        .onDragLeave?.(createMockDragEvent({ dataTransfer: dt, containsRelatedTarget: true }));
    });
    expect(result.current.dropTarget).toBe('folder-a');

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(onAutoExpandFolder).toHaveBeenCalledTimes(1);
    expect(onAutoExpandFolder).toHaveBeenCalledWith('folder-a');

    // Already expanded folder does not schedule auto-expand
    onAutoExpandFolder.mockClear();
    act(() => {
      result.current
        .getFolderDropProps('folder-a', true)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
      vi.advanceTimersByTime(AUTO_EXPAND_DELAY_MS + 100);
    });
    expect(onAutoExpandFolder).not.toHaveBeenCalled();

    // Leaving folder-b outside currentTarget cancels timer and clears dropTarget
    act(() => {
      result.current
        .getFolderDropProps('folder-b', false)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
    });
    expect(result.current.dropTarget).toBe('folder-b');

    // Leaving a DIFFERENT folder ('folder-a') must NOT clear dropTarget ('folder-b')
    act(() => {
      result.current
        .getFolderDropProps('folder-a', false)
        .onDragLeave?.(createMockDragEvent({ dataTransfer: dt, containsRelatedTarget: false }));
    });
    expect(result.current.dropTarget).toBe('folder-b');

    // Leaving 'folder-b' clears dropTarget and cancels its pending timer
    act(() => {
      result.current
        .getFolderDropProps('folder-b', false)
        .onDragLeave?.(createMockDragEvent({ dataTransfer: dt, containsRelatedTarget: false }));
      vi.advanceTimersByTime(AUTO_EXPAND_DELAY_MS + 100);
    });
    expect(result.current.dropTarget).toBeNull();
    expect(onAutoExpandFolder).not.toHaveBeenCalled();

    // Unmount cancels any pending auto-expand timer
    act(() => {
      result.current
        .getFolderDropProps('folder-b', false)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(AUTO_EXPAND_DELAY_MS + 100);
    });
    expect(onAutoExpandFolder).not.toHaveBeenCalled();
  });

  it('resets drag state and cancels timers on dragEnd without drop', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    const { result } = renderHook(() =>
      useSidebarDragDrop({
        diagrams,
        selectedIds: new Set(),
        enabled: true,
        onMoveToFolder,
        onAutoExpandFolder,
      })
    );

    const dt = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[0], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dt }));
    });
    expect(result.current.showRootDropZone).toBe(true);

    act(() => {
      result.current
        .getFolderDropProps('folder-b', false)
        .onDragOver?.(createMockDragEvent({ dataTransfer: dt }));
    });
    expect(result.current.dropTarget).toBe('folder-b');

    act(() => {
      result.current
        .getDiagramDragProps(diagrams[0], true)
        .onDragEnd?.(createMockDragEvent({ dataTransfer: dt }));
      vi.advanceTimersByTime(AUTO_EXPAND_DELAY_MS + 100);
    });

    expect(result.current.draggedIds).toEqual([]);
    expect(result.current.isDragging).toBe(false);
    expect(result.current.showRootDropZone).toBe(false);
    expect(result.current.dropTarget).toBeNull();
    expect(onAutoExpandFolder).not.toHaveBeenCalled();
    expect(onMoveToFolder).not.toHaveBeenCalled();

    // Root drop flow also clears state properly
    const dt2 = createMockDataTransfer();
    act(() => {
      result.current
        .getDiagramDragProps(diagrams[0], true)
        .onDragStart?.(createMockDragEvent({ dataTransfer: dt2 }));
      result.current.getRootDropProps().onDragOver?.(createMockDragEvent({ dataTransfer: dt2 }));
    });
    expect(result.current.dropTarget).toBe(ROOT_DROP_TARGET);
    act(() => {
      result.current.getRootDropProps().onDrop?.(createMockDragEvent({ dataTransfer: dt2 }));
    });
    expect(onMoveToFolder).toHaveBeenCalledWith(['diagram-in-a'], null);
    expect(result.current.dropTarget).toBeNull();
  });

  it('returns empty drag props when disabled or canDrag is false and keeps drop handlers no-op', () => {
    const onMoveToFolder = vi.fn();
    const onAutoExpandFolder = vi.fn();

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useSidebarDragDrop({
          diagrams,
          selectedIds: new Set(),
          enabled,
          onMoveToFolder,
          onAutoExpandFolder,
        }),
      { initialProps: { enabled: true } }
    );

    expect(result.current.getDiagramDragProps(diagrams[0], false)).toEqual({});

    rerender({ enabled: false });
    expect(result.current.getDiagramDragProps(diagrams[0], true)).toEqual({});

    const dt = createMockDataTransfer([DIAGRAM_DRAG_MIME]);
    const folderOver = createMockDragEvent({ dataTransfer: dt });
    const folderDrop = createMockDragEvent({ dataTransfer: dt });
    const rootOver = createMockDragEvent({ dataTransfer: dt });
    const rootDrop = createMockDragEvent({ dataTransfer: dt });

    act(() => {
      result.current.getFolderDropProps('folder-a', false).onDragOver?.(folderOver);
      result.current.getFolderDropProps('folder-a', false).onDrop?.(folderDrop);
      result.current.getRootDropProps().onDragOver?.(rootOver);
      result.current.getRootDropProps().onDrop?.(rootDrop);
    });

    expect(folderOver.preventDefault).not.toHaveBeenCalled();
    expect(folderDrop.preventDefault).not.toHaveBeenCalled();
    expect(rootOver.preventDefault).not.toHaveBeenCalled();
    expect(rootDrop.preventDefault).not.toHaveBeenCalled();
    expect(onMoveToFolder).not.toHaveBeenCalled();
  });
});
