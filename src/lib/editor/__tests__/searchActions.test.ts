import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  registerCodePaneActivator,
  unregisterCodePaneActivator,
  registerSearchOpener,
  unregisterSearchOpener,
  getSearchOpener,
} from '../codeViewRegistry';
import { openCodeSearch } from '../searchActions';

describe('searchActions and codeViewRegistry search opener seam', () => {
  beforeEach(() => {
    unregisterSearchOpener();
    unregisterCodePaneActivator();
  });

  it('returns false and does not invoke activateCodePane when no search opener is registered', () => {
    const activate = vi.fn();
    registerCodePaneActivator(activate);

    const result = openCodeSearch({ replace: false });

    expect(result).toBe(false);
    expect(activate).not.toHaveBeenCalled();
  });

  it('invokes activateCodePane BEFORE invoking the registered opener with options and returns true', () => {
    const callOrder: string[] = [];
    const activate = vi.fn(() => {
      callOrder.push('activate');
    });
    const opener = vi.fn((options?: { replace?: boolean }) => {
      callOrder.push(`open:${String(options?.replace)}`);
    });

    registerCodePaneActivator(activate);
    registerSearchOpener(opener);

    const result = openCodeSearch({ replace: true });

    expect(result).toBe(true);
    expect(activate).toHaveBeenCalledTimes(1);
    expect(opener).toHaveBeenCalledWith({ replace: true });
    expect(callOrder).toEqual(['activate', 'open:true']);
  });

  it('preserves a newer registered opener when a stale opener unregisters (ownership check)', () => {
    const openerA = vi.fn();
    const openerB = vi.fn();

    registerSearchOpener(openerA);
    registerSearchOpener(openerB);

    unregisterSearchOpener(openerA);
    expect(getSearchOpener()).toBe(openerB);

    unregisterSearchOpener(openerB);
    expect(getSearchOpener()).toBeNull();
  });
});
