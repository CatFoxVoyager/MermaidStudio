import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommandPalette } from '../CommandPalette';
import * as searchActions from '@/lib/editor/searchActions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

beforeAll(() => {
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
});

describe('CommandPalette - Find & Replace action', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays commands.findReplace under Actions and calls onClose before openCodeSearch({ replace: true })', () => {
    const callOrder: string[] = [];
    const onClose = vi.fn(() => {
      callOrder.push('close');
    });
    const openSpy = vi.spyOn(searchActions, 'openCodeSearch').mockImplementation(opts => {
      callOrder.push(`open:${String(opts?.replace)}`);
      return true;
    });

    render(
      <CommandPalette
        onClose={onClose}
        onNewDiagram={vi.fn()}
        onToggleHistory={vi.fn()}
        onToggleTheme={vi.fn()}
        theme="dark"
        diagrams={[]}
        onOpenDiagram={vi.fn()}
      />
    );

    const item = screen.getByText('commands.findReplace');
    expect(item).toBeInTheDocument();
    expect(screen.getByText('commands.findReplaceDesc')).toBeInTheDocument();

    fireEvent.click(item);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith({ replace: true });
    expect(callOrder).toEqual(['close', 'open:true']);
  });
});
