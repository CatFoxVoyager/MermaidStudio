import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { createRef, useState } from 'react';
import { EditorSelection } from '@codemirror/state';
import { CodeEditor, type CodeEditorRef } from '../CodeEditor';
import {
  getSearchOpener,
  registerSearchOpener,
  unregisterSearchOpener,
} from '@/lib/editor/codeViewRegistry';

beforeAll(() => {
  // jsdom lacks Range.prototype.getClientRects / getBoundingClientRect which
  // CodeMirror 6 calls inside rAF measure callbacks when painting selections.
  if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () =>
      ({
        length: 0,
        item: () => null,
        [Symbol.iterator]: function* () {},
      }) as unknown as DOMRectList;
  }
  if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
  }
});

function ControlledEditor({
  initialValue,
  editorRef,
  theme = 'light',
}: {
  initialValue: string;
  editorRef: React.RefObject<CodeEditorRef | null>;
  theme?: 'light' | 'dark';
}) {
  const [value, setValue] = useState(initialValue);
  return <CodeEditor ref={editorRef} value={value} onChange={setValue} theme={theme} />;
}

describe('CodeSearchBar integrated in CodeEditor', () => {
  beforeEach(() => {
    unregisterSearchOpener();
  });

  it('opens on Ctrl+F with Replace collapsed, never renders native CM6 .cm-search, and prefills single-line selection while ignoring multiline', async () => {
    const ref = createRef<CodeEditorRef>();
    const { container } = render(
      <ControlledEditor initialValue={'alpha beta\ngamma delta'} editorRef={ref} />
    );

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    // Single-line selection "alpha" [0, 5]
    view.dispatch({ selection: EditorSelection.single(0, 5) });
    fireEvent.keyDown(view.contentDOM, { key: 'f', ctrlKey: true });

    const bar = await screen.findByTestId('code-search-bar');
    expect(bar).toBeInTheDocument();
    expect(screen.queryByTestId('code-replace-input')).not.toBeInTheDocument();
    expect(container.querySelector('.cm-search')).toBeNull();
    expect(screen.getByTestId('code-search-input')).toHaveValue('alpha');

    // Close bar, select multiline text, reopen -> should NOT overwrite with multiline selection
    fireEvent.keyDown(screen.getByTestId('code-search-input'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('code-search-bar')).not.toBeInTheDocument());

    view.dispatch({ selection: EditorSelection.single(0, 16) });
    fireEvent.keyDown(view.contentDOM, { key: 'f', ctrlKey: true });

    await screen.findByTestId('code-search-bar');
    expect(screen.getByTestId('code-search-input')).toHaveValue('alpha');
  });

  it('opens with Replace row expanded on Ctrl+H inside CodeEditor', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<ControlledEditor initialValue={'A --> B\nB --> C'} editorRef={ref} />);

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    fireEvent.keyDown(view.contentDOM, { key: 'h', ctrlKey: true });

    expect(await screen.findByTestId('code-search-bar')).toBeInTheDocument();
    expect(screen.getByTestId('code-replace-input')).toBeInTheDocument();
  });

  it('updates live match count as user types and navigates matches via Enter and Shift+Enter', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<ControlledEditor initialValue={'node A\nnode B\nnode C'} editorRef={ref} />);

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    fireEvent.keyDown(view.contentDOM, { key: 'f', ctrlKey: true });
    const searchInput = await screen.findByTestId('code-search-input');

    fireEvent.change(searchInput, { target: { value: 'node' } });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 3');

    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('2 / 3');

    fireEvent.keyDown(searchInput, { key: 'Enter', shiftKey: true });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 3');
  });

  it('toggles case-sensitive, whole-word, and regex options and handles invalid regex safely', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<ControlledEditor initialValue={'foo Foo foobar foo'} editorRef={ref} />);

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    fireEvent.keyDown(view.contentDOM, { key: 'h', ctrlKey: true });
    const searchInput = await screen.findByTestId('code-search-input');

    fireEvent.change(searchInput, { target: { value: 'foo' } });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 4');

    // Case-sensitive: matches "foo" in "foo", "foobar", "foo" = 3
    fireEvent.click(screen.getByTestId('code-search-case'));
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 3');

    // Whole-word + case-sensitive: matches standalone "foo" twice
    fireEvent.click(screen.getByTestId('code-search-word'));
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 2');

    // Turn off case-sensitive & whole-word, enable regex
    fireEvent.click(screen.getByTestId('code-search-case'));
    fireEvent.click(screen.getByTestId('code-search-word'));
    fireEvent.click(screen.getByTestId('code-search-regex'));

    // Enter invalid regex "[abc" -> never throws, shows error, disables nav & replace buttons
    expect(() => {
      fireEvent.change(searchInput, { target: { value: '[abc' } });
    }).not.toThrow();

    expect(screen.getByTestId('code-search-regex-error')).toBeInTheDocument();
    expect(screen.getByTestId('code-search-prev')).toBeDisabled();
    expect(screen.getByTestId('code-search-next')).toBeDisabled();
    expect(screen.getByTestId('code-replace-one')).toBeDisabled();
    expect(screen.getByTestId('code-replace-all')).toBeDisabled();
  });

  it('supports Replace, Replace via Enter, Replace All, and single-step Ctrl+Z undo', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<ControlledEditor initialValue={'A --> B\nB --> C\nB --> D'} editorRef={ref} />);

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    fireEvent.keyDown(view.contentDOM, { key: 'h', ctrlKey: true });
    const searchInput = await screen.findByTestId('code-search-input');
    const replaceInput = screen.getByTestId('code-replace-input');

    fireEvent.change(searchInput, { target: { value: 'B' } });
    fireEvent.change(replaceInput, { target: { value: 'X' } });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 3');

    // Replace active occurrence via button click
    fireEvent.click(screen.getByTestId('code-replace-one'));
    expect(view.state.doc.toString()).toBe('A --> X\nB --> C\nB --> D');
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 2');

    // Replace next occurrence via Enter in Replace input
    fireEvent.keyDown(replaceInput, { key: 'Enter' });
    expect(view.state.doc.toString()).toBe('A --> X\nX --> C\nB --> D');

    // Now test Replace All on a fresh search "X" -> "Z"
    fireEvent.change(searchInput, { target: { value: 'X' } });
    fireEvent.change(replaceInput, { target: { value: 'Z' } });
    expect(screen.getByTestId('code-search-count')).toHaveTextContent('1 / 2');

    fireEvent.click(screen.getByTestId('code-replace-all'));
    expect(view.state.doc.toString()).toBe('A --> Z\nZ --> C\nB --> D');

    // Undo Replace All via Ctrl+Z in CodeEditor in one step
    fireEvent.keyDown(view.contentDOM, { key: 'z', ctrlKey: true });
    expect(view.state.doc.toString()).toBe('A --> X\nX --> C\nB --> D');
  });

  it('closes on Escape from bar or editor, clears highlights, restores focus, and preserves Escape blur when closed', async () => {
    const ref = createRef<CodeEditorRef>();
    render(<ControlledEditor initialValue={'foo bar foo'} editorRef={ref} />);

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    const view = ref.current!.getView()!;

    // Open via Ctrl+H, type search so highlights are painted
    fireEvent.keyDown(view.contentDOM, { key: 'h', ctrlKey: true });
    const searchInput = await screen.findByTestId('code-search-input');
    fireEvent.change(searchInput, { target: { value: 'foo' } });
    expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBeGreaterThan(0);

    // Escape from Replace input closes bar, clears highlights, restores focus to CM6
    fireEvent.keyDown(screen.getByTestId('code-replace-input'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('code-search-bar')).not.toBeInTheDocument());
    expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBe(0);
    expect(view.hasFocus).toBe(true);

    // Reopen and press Escape from the editor itself while bar is open -> closes bar and keeps editor focused
    fireEvent.keyDown(view.contentDOM, { key: 'f', ctrlKey: true });
    await screen.findByTestId('code-search-bar');
    fireEvent.keyDown(view.contentDOM, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('code-search-bar')).not.toBeInTheDocument());
    expect(view.hasFocus).toBe(true);

    // When bar is closed and selection is collapsed, Escape inside editor preserves existing blur behavior
    view.dispatch({ selection: EditorSelection.single(0) });
    const blurSpy = vi.spyOn(view.contentDOM, 'blur');
    fireEvent.keyDown(view.contentDOM, { key: 'Escape' });
    expect(blurSpy).toHaveBeenCalled();
  });

  it('exposes imperative CodeEditorRef.openSearch and registers/unregisters search opener with ownership protection', async () => {
    const ref = createRef<CodeEditorRef>();
    const { unmount } = render(
      <ControlledEditor initialValue={'graph TD\nA-->B'} editorRef={ref} />
    );

    await waitFor(() => expect(ref.current?.getView()).not.toBeNull());
    expect(getSearchOpener()).not.toBeNull();

    // Imperative ref call opens search bar with Replace expanded
    act(() => {
      ref.current!.openSearch({ replace: true });
    });
    expect(await screen.findByTestId('code-search-bar')).toBeInTheDocument();
    expect(screen.getByTestId('code-replace-input')).toBeInTheDocument();

    // Simulate a newer host taking ownership before this CodeEditor unmounts
    const newerOpener = vi.fn();
    registerSearchOpener(newerOpener);
    unmount();
    expect(getSearchOpener()).toBe(newerOpener);
  });
});
