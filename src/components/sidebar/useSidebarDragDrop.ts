import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { Diagram } from '@/types';

export const DIAGRAM_DRAG_MIME = 'application/x-mermaidstudio-diagram';
export const ROOT_DROP_TARGET = '__root__' as const;
export const AUTO_EXPAND_DELAY_MS = 500;

export type DropTarget = string | typeof ROOT_DROP_TARGET | null;

export interface UseSidebarDragDropOptions {
  diagrams: Diagram[];
  selectedIds: Set<string>;
  enabled: boolean;
  onMoveToFolder: (diagramIds: string[], folderId: string | null) => Promise<void> | void;
  onAutoExpandFolder: (folderId: string) => void;
}

export interface DiagramDragProps {
  draggable?: true;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}

export interface DropTargetProps {
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export interface UseSidebarDragDropReturn {
  draggedIds: string[];
  isDragging: boolean;
  showRootDropZone: boolean;
  dropTarget: DropTarget;
  isValidDropTarget: (targetFolderId: string | null) => boolean;
  getDiagramDragProps: (diagram: Diagram, canDrag: boolean) => DiagramDragProps;
  getFolderDropProps: (folderId: string, isExpanded: boolean) => DropTargetProps;
  getRootDropProps: () => DropTargetProps;
}

export function useSidebarDragDrop({
  diagrams,
  selectedIds,
  enabled,
  onMoveToFolder,
  onAutoExpandFolder,
}: UseSidebarDragDropOptions): UseSidebarDragDropReturn {
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);

  const draggedIdsRef = useRef<string[]>([]);
  const expandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expandTargetRef = useRef<string | null>(null);

  const diagramById = useMemo(
    () => new Map(diagrams.map(diagram => [diagram.id, diagram])),
    [diagrams]
  );

  const clearExpandTimer = useCallback(() => {
    if (expandTimerRef.current !== null) {
      clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }
    expandTargetRef.current = null;
  }, []);

  useEffect(() => clearExpandTimer, [clearExpandTimer]);

  const resetDragState = useCallback(() => {
    draggedIdsRef.current = [];
    clearExpandTimer();
    setDraggedIds([]);
    setDropTarget(null);
  }, [clearExpandTimer]);

  const hasMovableDiagram = useCallback(
    (ids: string[], targetFolderId: string | null): boolean => {
      if (ids.length === 0) {
        return false;
      }
      return ids.some(id => {
        const diagram = diagramById.get(id);
        return diagram !== undefined && diagram.folder_id !== targetFolderId;
      });
    },
    [diagramById]
  );

  const hasDiagramPayload = useCallback((e: React.DragEvent): boolean => {
    const types = Array.from(e.dataTransfer?.types ?? []);
    if (types.length > 0 && !types.includes(DIAGRAM_DRAG_MIME)) {
      return false;
    }
    return draggedIdsRef.current.length > 0 || types.includes(DIAGRAM_DRAG_MIME);
  }, []);

  const isDragging = draggedIds.length > 0;
  const showRootDropZone = useMemo(
    () => draggedIds.some(id => (diagramById.get(id)?.folder_id ?? null) !== null),
    [draggedIds, diagramById]
  );

  const isValidDropTarget = useCallback(
    (targetFolderId: string | null): boolean => hasMovableDiagram(draggedIds, targetFolderId),
    [draggedIds, hasMovableDiagram]
  );

  const getDiagramDragProps = useCallback(
    (diagram: Diagram, canDrag: boolean): DiagramDragProps => {
      if (!enabled || !canDrag) {
        return {};
      }
      return {
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
          const ids = selectedIds.has(diagram.id) ? Array.from(selectedIds) : [diagram.id];
          draggedIdsRef.current = ids;
          setDraggedIds(ids);
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData(DIAGRAM_DRAG_MIME, JSON.stringify(ids));
          }
        },
        onDragEnd: () => {
          resetDragState();
        },
      };
    },
    [enabled, selectedIds, resetDragState]
  );

  const getFolderDropProps = useCallback(
    (folderId: string, isExpanded: boolean): DropTargetProps => ({
      onDragOver: (e: React.DragEvent) => {
        e.stopPropagation();
        if (
          !enabled ||
          !hasDiagramPayload(e) ||
          !hasMovableDiagram(draggedIdsRef.current, folderId)
        ) {
          if (expandTargetRef.current === folderId) {
            clearExpandTimer();
          }
          setDropTarget(prev => (prev === folderId ? null : prev));
          return;
        }
        e.preventDefault();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'move';
        }
        setDropTarget(folderId);
        if (isExpanded) {
          clearExpandTimer();
        } else if (expandTargetRef.current !== folderId) {
          clearExpandTimer();
          expandTargetRef.current = folderId;
          expandTimerRef.current = setTimeout(() => {
            expandTimerRef.current = null;
            expandTargetRef.current = null;
            onAutoExpandFolder(folderId);
          }, AUTO_EXPAND_DELAY_MS);
        }
      },
      onDragLeave: (e: React.DragEvent) => {
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
          return;
        }
        if (expandTargetRef.current === folderId) {
          clearExpandTimer();
        }
        setDropTarget(prev => (prev === folderId ? null : prev));
      },
      onDrop: (e: React.DragEvent) => {
        e.stopPropagation();
        if (
          !enabled ||
          !hasDiagramPayload(e) ||
          !hasMovableDiagram(draggedIdsRef.current, folderId)
        ) {
          return;
        }
        e.preventDefault();
        const ids = draggedIdsRef.current.filter(id => diagramById.has(id));
        resetDragState();
        if (ids.length > 0) {
          void onMoveToFolder(ids, folderId);
        }
      },
    }),
    [
      enabled,
      hasDiagramPayload,
      hasMovableDiagram,
      clearExpandTimer,
      onAutoExpandFolder,
      diagramById,
      resetDragState,
      onMoveToFolder,
    ]
  );

  const getRootDropProps = useCallback(
    (): DropTargetProps => ({
      onDragOver: (e: React.DragEvent) => {
        e.stopPropagation();
        if (!enabled || !hasDiagramPayload(e) || !hasMovableDiagram(draggedIdsRef.current, null)) {
          setDropTarget(prev => (prev === ROOT_DROP_TARGET ? null : prev));
          return;
        }
        e.preventDefault();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'move';
        }
        clearExpandTimer();
        setDropTarget(ROOT_DROP_TARGET);
      },
      onDragLeave: (e: React.DragEvent) => {
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
          return;
        }
        setDropTarget(prev => (prev === ROOT_DROP_TARGET ? null : prev));
      },
      onDrop: (e: React.DragEvent) => {
        e.stopPropagation();
        if (!enabled || !hasDiagramPayload(e) || !hasMovableDiagram(draggedIdsRef.current, null)) {
          return;
        }
        e.preventDefault();
        const ids = draggedIdsRef.current.filter(id => diagramById.has(id));
        resetDragState();
        if (ids.length > 0) {
          void onMoveToFolder(ids, null);
        }
      },
    }),
    [
      enabled,
      hasDiagramPayload,
      hasMovableDiagram,
      clearExpandTimer,
      diagramById,
      resetDragState,
      onMoveToFolder,
    ]
  );

  return {
    draggedIds,
    isDragging,
    showRootDropZone,
    dropTarget,
    isValidDropTarget,
    getDiagramDragProps,
    getFolderDropProps,
    getRootDropProps,
  };
}
