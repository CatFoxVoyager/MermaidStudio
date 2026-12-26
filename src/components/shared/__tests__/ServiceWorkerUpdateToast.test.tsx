import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ServiceWorkerUpdateToast } from '../ServiceWorkerUpdateToast';

// jsdom has no serviceWorker; window.location.reload is not spyable directly.
function mountWithController(controller: unknown) {
  const reload = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...window.location, reload },
  });
  const listeners = new Map<string, EventListener>();
  const sw = {
    controller,
    addEventListener: (type: string, cb: EventListener) => void listeners.set(type, cb),
    removeEventListener: vi.fn(),
    register: vi.fn().mockResolvedValue({
      waiting: null,
      addEventListener: vi.fn(),
    }),
  };
  // navigator's properties live on its prototype, so `{ ...navigator }` is
  // empty — inherit the real navigator and shadow serviceWorker instead.
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { serviceWorker: sw }));
  render(<ServiceWorkerUpdateToast />);
  return {
    reload,
    fireControllerChange: () => listeners.get('controllerchange')?.(new Event('controllerchange')),
  };
}

describe('ServiceWorkerUpdateToast controllerchange guard', () => {
  beforeEach(() => {
    vi.stubEnv('PROD', true);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('first install (no previous controller): controllerchange fires, page does NOT reload', () => {
    const { reload, fireControllerChange } = mountWithController(null);
    fireControllerChange();
    expect(reload).not.toHaveBeenCalled(); // RED on pre-fix code (it reloads)
  });

  it('update path (a controller existed): controllerchange reloads exactly once', () => {
    const { reload, fireControllerChange } = mountWithController({} as ServiceWorker);
    fireControllerChange();
    fireControllerChange(); // refreshingRef must suppress the second one
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
