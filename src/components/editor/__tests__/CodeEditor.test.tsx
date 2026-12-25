/**
 * Tests for CodeEditor component
 */

import { describe, it, expect, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { CodeEditor } from '../CodeEditor';
import type { CodeEditorRef } from '../CodeEditor';

describe('CodeEditor Component', () => {
  const mockOnChange = vi.fn();

  it('should render container div', () => {
    const { container } = render(
      <CodeEditor value="graph TD\nA-->B" onChange={mockOnChange} theme="light" />
    );
    expect(container.querySelector('.h-full.overflow-hidden')).toBeInTheDocument();
  });

  it('should accept required props', () => {
    render(
      <CodeEditor value="test" onChange={mockOnChange} theme="dark" />
    );
    expect(mockOnChange).toBeDefined();
  });

  it('should handle optional onSave prop', () => {
    const mockOnSave = vi.fn();
    render(
      <CodeEditor value="test" onChange={mockOnChange} onSave={mockOnSave} theme="light" />
    );
    expect(mockOnSave).toBeDefined();
  });

  it('should re-render when value prop changes', () => {
    const { container, rerender } = render(
      <CodeEditor value="initial" onChange={mockOnChange} theme="light" />
    );

    rerender(
      <CodeEditor value="updated" onChange={mockOnChange} theme="light" />
    );

    expect(container.firstChild).toBeInTheDocument();
  });

  it('should re-render when theme prop changes', () => {
    const { container, rerender } = render(
      <CodeEditor value="test" onChange={mockOnChange} theme="light" />
    );

    rerender(
      <CodeEditor value="test" onChange={mockOnChange} theme="dark" />
    );

    expect(container.firstChild).toBeInTheDocument();
  });

  it('should unmount without error', () => {
    const { unmount } = render(
      <CodeEditor value="test" onChange={mockOnChange} theme="light" />
    );

    expect(() => unmount()).not.toThrow();
  });
});

describe('CodeEditor forwardRef API', () => {
  it('should expose highlightLine method via ref', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="test" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(ref.current!.highlightLine).toBeDefined();
    expect(typeof ref.current!.highlightLine).toBe('function');
  });

  it('should expose scrollToLine method via ref', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="test" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(ref.current!.scrollToLine).toBeDefined();
    expect(typeof ref.current!.scrollToLine).toBe('function');
  });

  it('should not throw when calling highlightLine', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="graph TD\nA-->B" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(() => ref.current!.highlightLine(1)).not.toThrow();
  });

  it('should not throw when calling scrollToLine', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="graph TD\nA-->B" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(() => ref.current!.scrollToLine(1)).not.toThrow();
  });

  it('should not throw when calling highlightLine with out-of-range line number', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="test" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(() => ref.current!.highlightLine(999)).not.toThrow();
  });

  it('should render and work normally without a ref', () => {
    const { container } = render(
      <CodeEditor value="test" onChange={vi.fn()} theme="light" />
    );
    expect(container.querySelector('.h-full.overflow-hidden')).toBeInTheDocument();
  });
});

describe('CodeEditor selectSourceRange API (53-04)', () => {
  it('exposes selectSourceRange and clamps out-of-bounds ranges while swapping inverted bounds', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<CodeEditor ref={ref} value="abcde" onChange={vi.fn()} theme="light" />);
    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    expect(typeof ref.current!.selectSourceRange).toBe('function');
    const view = ref.current!.getView()!;

    ref.current!.selectSourceRange(-10, 999);
    expect(view.state.selection.main.from).toBe(0);
    expect(view.state.selection.main.to).toBe(5);

    ref.current!.selectSourceRange(4, 1);
    expect(view.state.selection.main.from).toBe(1);
    expect(view.state.selection.main.to).toBe(4);
  });

  it('paints the range highlight, clears it after 2 seconds and never focuses the view', async () => {
    const ref = createRef<CodeEditorRef>();
    const { container } = render(
      <CodeEditor ref={ref} value="alpha beta" onChange={vi.fn()} theme="light" />
    );
    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;
    const focusSpy = vi.spyOn(view, 'focus');
    vi.useFakeTimers();
    try {
      ref.current!.selectSourceRange(0, 5);
      expect(view.state.selection.main.from).toBe(0);
      expect(view.state.selection.main.to).toBe(5);
      expect(container.querySelector('.cm-source-range-highlight')).toBeInTheDocument();
      expect(focusSpy).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(container.querySelector('.cm-source-range-highlight')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      focusSpy.mockRestore();
    }
  });

  it('clears a previous range highlight when selectSourceRange is called with an empty range (53 IN-02)', async () => {
    const ref = createRef<CodeEditorRef>();
    const { container } = render(
      <CodeEditor ref={ref} value="alpha beta" onChange={vi.fn()} theme="light" />
    );
    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    ref.current!.selectSourceRange(0, 5);
    expect(container.querySelector('.cm-source-range-highlight')).toBeInTheDocument();
    ref.current!.selectSourceRange(2, 2);
    expect(container.querySelector('.cm-source-range-highlight')).not.toBeInTheDocument();
  });

  it('keeps highlightLine functional alongside selectSourceRange', async () => {
    const ref = createRef<CodeEditorRef>();
    const { container } = render(
      <CodeEditor ref={ref} value={'graph TD\nA-->B'} onChange={vi.fn()} theme="light" />
    );
    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    ref.current!.highlightLine(2);
    expect(container.querySelector('.cm-active-line-highlight')).toBeInTheDocument();
  });
});
