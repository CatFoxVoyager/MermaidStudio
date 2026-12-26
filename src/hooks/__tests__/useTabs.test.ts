/**
 * Tests for useTabs hook
 */

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { StrictMode } from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useTabs } from '../useTabs';

// Mock database functions
vi.mock('@/services/storage/database', async importOriginal => {
  const actual = await importOriginal<typeof import('@/services/storage/database')>();
  return {
    ...actual,
    getDiagram: vi.fn((diagramId: string) =>
      Promise.resolve({
        id: diagramId,
        title: diagramId,
        content: `graph TD\n  A${diagramId}-->B${diagramId}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    ),
    getDiagrams: vi.fn(() => Promise.resolve([])),
    updateDiagram: vi.fn(() => Promise.resolve()),
    saveVersion: vi.fn(() => Promise.resolve()),
    getSettings: vi.fn(() =>
      Promise.resolve({
        theme: 'light',
        language: 'en',
        lastOpenDiagramId: null,
      })
    ),
    updateSettings: vi.fn(() => Promise.resolve()),
  };
});

describe('useTabs Hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Initialization', () => {
    it('should initialize with empty tabs array', () => {
      const { result } = renderHook(() => useTabs());

      expect(result.current.tabs).toEqual([]);
      expect(result.current.activeTabId).toBeNull();
      expect(result.current.activeTab).toBeNull();
    });

    it('should initialize with activeTabId as null', () => {
      const { result } = renderHook(() => useTabs());

      expect(result.current.activeTabId).toBeNull();
    });
  });

  describe('Opening Diagrams', () => {
    it('should create new tab when opening diagram', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs.length).toBe(1);
      expect(result.current.tabs[0].diagram_id).toBe('diagram-1');
      expect(result.current.activeTabId).toBe('tab_diagram-1');
    });

    it('should set tab title from diagram title', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      await waitFor(
        () => {
          expect(result.current.tabs[0].title).toBe('diagram-1');
        },
        { timeout: 3000 }
      );
    });

    it('should set tab content from diagram content', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs[0].content).toContain('graph TD');
    });

    it('should set saved_content matching content initially', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs[0].saved_content).toBe(result.current.tabs[0].content);
    });

    it('should initialize is_dirty to false', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs[0].is_dirty).toBe(false);
    });
  });

  describe('Renaming Diagrams', () => {
    it('should update the tab title of every tab holding the diagram', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      act(() => {
        result.current.renameDiagram('diagram-1', 'Renamed');
      });

      expect(result.current.tabs[0].title).toBe('Renamed');
    });

    it('should not touch tabs of other diagrams', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
      });

      act(() => {
        result.current.renameDiagram('diagram-1', 'Renamed');
      });

      const renamed = result.current.tabs.find(t => t.diagram_id === 'diagram-1');
      const untouched = result.current.tabs.find(t => t.diagram_id === 'diagram-2');
      expect(renamed?.title).toBe('Renamed');
      expect(untouched?.title).toBe('diagram-2');
    });
  });

  describe('Opening Same Diagram Twice', () => {
    it('should not create duplicate tabs for same diagram', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs.length).toBe(1);
    });

    it('should switch to existing tab if diagram already open', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.tabs.length).toBe(2);
      expect(result.current.activeTabId).toBe('tab_diagram-1');
    });
  });

  describe('Closing Tabs', () => {
    it('should remove tab from tabs array', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        result.current.closeTab('tab_diagram-1');
      });

      expect(result.current.tabs.length).toBe(1);
      expect(result.current.tabs[0].diagram_id).toBe('diagram-2');
    });

    it('should set activeTab to next tab when closing active tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        await result.current.openDiagram('diagram-3');
      });

      await waitFor(() => {
        expect(result.current.tabs.length).toBe(3);
      });

      act(() => {
        result.current.closeTab('tab_diagram-1');
      });

      await waitFor(() => {
        expect(result.current.tabs.length).toBe(2);
      });
    });

    it('should set activeTab to previous tab when closing last tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        await result.current.openDiagram('diagram-3');
        result.current.closeTab('tab_diagram-3');
      });

      expect(result.current.activeTabId).toBe('tab_diagram-2');
    });

    it('should set activeTab to null when closing last remaining tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        result.current.closeTab('tab_diagram-1');
      });

      expect(result.current.activeTabId).toBeNull();
    });

    it('should not change activeTab when closing non-active tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        result.current.closeTab('tab_diagram-2');
      });

      expect(result.current.activeTabId).toBe('tab_diagram-1');
    });
  });

  describe('Active Tab', () => {
    it('should return activeTab object for activeTabId', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      expect(result.current.activeTab).not.toBeNull();
      expect(result.current.activeTab?.id).toBe('tab_diagram-1');
    });

    it('should return null when no active tab', () => {
      const { result } = renderHook(() => useTabs());

      expect(result.current.activeTab).toBeNull();
    });
  });

  describe('setActiveTabId', () => {
    it('should change active tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      await act(async () => {
        await result.current.openDiagram('diagram-2');
      });

      act(() => {
        result.current.setActiveTabId('tab_diagram-1');
      });

      expect(result.current.activeTabId).toBe('tab_diagram-1');
    });
  });

  describe('Updating Tab Content', () => {
    it('should update tab content', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        result.current.updateTabContent('tab_diagram-1', 'new content');
      });

      expect(result.current.tabs[0].content).toBe('new content');
    });

    it('should set is_dirty to true when content differs from saved', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        result.current.updateTabContent('tab_diagram-1', 'new content');
      });

      expect(result.current.tabs[0].is_dirty).toBe(true);
    });

    it('should not affect other tabs when updating one tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        result.current.updateTabContent('tab_diagram-1', 'new content');
      });

      expect(result.current.tabs[0].content).toBe('new content');
      expect(result.current.tabs[1].content).toContain('graph TD');
    });
  });

  describe('Saving Tabs', () => {
    it('should update saved_content when saving', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        result.current.updateTabContent('tab_diagram-1', 'modified content');
        await result.current.saveTab('tab_diagram-1');
      });

      expect(result.current.tabs[0].saved_content).toBe('modified content');
    });

    it('should clear is_dirty flag when saving', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        result.current.updateTabContent('tab_diagram-1', 'modified content');
        await result.current.saveTab('tab_diagram-1');
      });

      expect(result.current.tabs[0].is_dirty).toBe(false);
    });

    it('should call updateDiagram database function', async () => {
      const { updateDiagram } = await import('@/services/storage/database');
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.saveTab('tab_diagram-1');
      });

      expect(updateDiagram).toHaveBeenCalledWith('diagram-1', {
        content: 'graph TD\n  Adiagram-1-->Bdiagram-1',
        title: 'diagram-1',
      });
    });

    it('should call saveVersion database function', async () => {
      const { saveVersion } = await import('@/services/storage/database');
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.saveTab('tab_diagram-1');
      });

      expect(saveVersion).toHaveBeenCalledWith('diagram-1', expect.any(String));
    });
  });

  describe('Content Changes Matching Saved Content', () => {
    it('should clear is_dirty when content matches saved_content', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      await waitFor(() => {
        expect(result.current.tabs[0]).toBeDefined();
      });

      const savedContent = result.current.tabs[0].saved_content;

      act(() => {
        result.current.updateTabContent('tab_diagram-1', savedContent);
      });

      await waitFor(() => {
        expect(result.current.tabs[0].is_dirty).toBe(false);
      });
    });
  });

  describe('Multiple Tabs Management', () => {
    it('should handle multiple tabs simultaneously', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        await result.current.openDiagram('diagram-3');
      });

      expect(result.current.tabs.length).toBe(3);
    });

    it('should maintain independent dirty states for each tab', async () => {
      const { result } = renderHook(() => useTabs());

      await act(async () => {
        await result.current.openDiagram('diagram-1');
        await result.current.openDiagram('diagram-2');
        result.current.updateTabContent('tab_diagram-1', 'modified 1');
        result.current.updateTabContent('tab_diagram-2', 'modified 2');
      });

      expect(result.current.tabs[0].is_dirty).toBe(true);
      expect(result.current.tabs[1].is_dirty).toBe(true);
    });
  });

  // ===== Audit constat 4 =====
  // The pre-fix hook called updateDiagram from INSIDE setTabs updaters: every
  // keystroke re-serialized the whole IndexedDB record synchronously, the
  // impure updater fired the save twice under React StrictMode, and save
  // failures were only swallowed into console.error. The contract below:
  // edits are debounced (~1s after the last keystroke) and coalesced, the
  // debounced save fires exactly once even under StrictMode, failures are
  // surfaced through onSaveError, and closing/saving a tab flushes any
  // pending debounce so no typing is ever lost.
  describe('Debounced auto-save (audit constat 4)', () => {
    // The debounce delay, in ms. Kept inline: the test locks the
    // user-visible contract (~1s after the last keystroke), not the constant.
    const AUTO_SAVE_DELAY = 1000;

    afterEach(() => {
      vi.useRealTimers();
    });

    async function openOneDiagram() {
      const { result } = renderHook(() => useTabs());
      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });
      return result;
    }

    it('should not persist on every keystroke — save fires after the debounce delay', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      const result = await openOneDiagram();

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'typing…');
      });

      expect(updateDiagram).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY);
      });

      expect(updateDiagram).toHaveBeenCalledTimes(1);
      expect(updateDiagram).toHaveBeenCalledWith('diagram-1', { content: 'typing…' });
    });

    it('should coalesce rapid edits into a single save with the final content', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      const result = await openOneDiagram();

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'version 1');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY / 2);
      });
      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'version 2');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY);
      });

      expect(updateDiagram).toHaveBeenCalledTimes(1);
      expect(updateDiagram).toHaveBeenCalledWith('diagram-1', { content: 'version 2' });
    });

    it('should fire the debounced save exactly once under StrictMode', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      const { result } = renderHook(() => useTabs(), { wrapper: StrictMode });
      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'strict mode edit');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY);
      });

      expect(updateDiagram).toHaveBeenCalledTimes(1);
    });

    it('should report auto-save failures through onSaveError', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      (updateDiagram as unknown as Mock).mockRejectedValueOnce(new Error('quota exceeded'));
      const onSaveError = vi.fn();
      const { result } = renderHook(() => useTabs({ onSaveError }));
      await act(async () => {
        await result.current.openDiagram('diagram-1');
      });

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'unsavable');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY);
      });

      expect(onSaveError).toHaveBeenCalledWith('diagram-1', expect.any(Error));
    });

    it('should flush a pending auto-save when the tab is closed', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      const result = await openOneDiagram();

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'last words');
      });
      expect(updateDiagram).not.toHaveBeenCalled();

      act(() => {
        result.current.closeTab('tab_diagram-1');
      });
      expect(updateDiagram).toHaveBeenCalledTimes(1);
      expect(updateDiagram).toHaveBeenCalledWith('diagram-1', { content: 'last words' });

      // The debounce must not fire a second time after the flush
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY * 2);
      });
      expect(updateDiagram).toHaveBeenCalledTimes(1);
    });

    it('should not double-save when a manual save lands while a debounce is pending', async () => {
      vi.useFakeTimers();
      const { updateDiagram } = await import('@/services/storage/database');
      const result = await openOneDiagram();

      act(() => {
        result.current.updateTabContent('tab_diagram-1', 'manual content');
      });
      expect(updateDiagram).not.toHaveBeenCalled();

      await act(async () => {
        await result.current.saveTab('tab_diagram-1');
      });
      expect(updateDiagram).toHaveBeenCalledTimes(1);
      expect(updateDiagram).toHaveBeenCalledWith('diagram-1', {
        content: 'manual content',
        title: 'diagram-1',
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY * 2);
      });
      expect(updateDiagram).toHaveBeenCalledTimes(1);
    });
  });
});
