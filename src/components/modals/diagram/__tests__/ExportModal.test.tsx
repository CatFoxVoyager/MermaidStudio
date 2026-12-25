import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import en from '../../../../i18n/locales/en.json';
import fr from '../../../../i18n/locales/fr.json';
import { ExportModal } from '../ExportModal';
import {
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIDE,
  PNG_EXPORT_SCALE_STORAGE_KEY,
} from '../pngExportScale';
import { renderDiagram, renderDiagramAscii, supportsAsciiFormat } from '@/lib/mermaid/core';

// 39-03 copy pins: byte-verbatim from the UI-SPEC copywriting table
// (transplanted mechanically — the em-dashes and FR accents are exact).
const EXPECTED_EN_ONE = `1 external image could not be embedded (blocked by the remote server) — it may be missing from the PNG.`;
const EXPECTED_EN_OTHER = `{{count}} external images could not be embedded (blocked by the remote server) — they may be missing from the PNG.`;
const EXPECTED_FR_ONE = `1 image externe n'a pas pu être intégrée (bloquée par le serveur distant) — elle peut être absente du PNG.`;
const EXPECTED_FR_OTHER = `{{count}} images externes n'ont pas pu être intégrées (bloquées par le serveur distant) — elles peuvent être absentes du PNG.`;

const URL_1 = 'https://cdn.example.com/pic1.png';
const URL_2 = 'https://cdn.example.com/pic2.png';

// Two unique external hrefs: pic1 appears via BOTH attribute spellings, so
// the fetch pass must dedupe it (two fetch calls, not three).
const TEST_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">' +
  `<image href="${URL_1}" width="10" height="10"/>` +
  `<image xlink:href="${URL_1}"/>` +
  `<image href="${URL_2}" width="10" height="10"/>` +
  '</svg>';

const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';
const PNG_BYTES = 'aHVG'; // arbitrary blob payload

// File-scoped i18n mock: resolves keys against the REAL EN catalog with
// i18next plural-suffix selection and {{count}} interpolation, so the
// warning pins assert the shipped copy verbatim through the component.
vi.mock('react-i18next', () => {
  const translate = (key: string, opts?: Record<string, unknown>) => {
    const count = opts?.count;
    const resolvedKey =
      typeof count === 'number'
        ? `${key}_${count === 1 ? 'one' : 'other'}`
        : key;
    const table = en.export as Record<string, string>;
    const shortKey = resolvedKey.replace(/^export\./, '');
    const value = table[shortKey] ?? key;
    return typeof count === 'number'
      ? value.replace(/\{\{count\}\}/g, String(count))
      : value;
  };
  return {
    useTranslation: () => ({ t: translate, i18n: { language: 'en' } }),
    initReactI18next: { type: '3rdParty', init: vi.fn() },
  };
});

vi.mock('@/lib/mermaid/core', () => ({
  renderDiagram: vi.fn(async () => ({ svg: TEST_SVG, error: null })),
  renderDiagramAscii: vi.fn(async () => ({ text: 'flow text', warnings: [], error: null })),
  supportsAsciiFormat: vi.fn(() => true),
}));

vi.mock('@/utils/svgPostProcessing', () => ({
  postProcessDiagramSvg: (svg: string) => svg,
}));

// Rasterization double: jsdom never loads data URLs, so the test drives
// onload manually; the captured src is the proof of the inlining pass.
class FakeImage {
  static instances: FakeImage[] = [];
  onload: (() => void) | null = null;
  onerror: ((err: unknown) => void) | null = null;
  src = '';
  naturalWidth = 100;
  naturalHeight = 50;
  constructor() {
    FakeImage.instances.push(this);
  }
}

interface FetchDouble {
  ok: boolean;
  status: number;
  blob?: () => Promise<Blob>;
  // 39-REVIEW WR-02: the inliner reads headers + arrayBuffer (the validated
  // bytes path) instead of blob — a successful image double must carry both.
  headers?: { get: (name: string) => string | null };
  arrayBuffer?: () => Promise<ArrayBuffer>;
  text?: () => Promise<string>;
}

let fetchBehavior: (url: string) => Promise<FetchDouble>;
let createObjectURLMock: ReturnType<typeof vi.fn>;
let revokeObjectURLMock: ReturnType<typeof vi.fn>;
let capturedCanvasSizes: Array<{ width: number; height: number }> = [];

function pngBlob(): Blob {
  return new Blob([PNG_BYTES], { type: 'image/png' });
}

function pngResponse(): FetchDouble {
  const blob = pngBlob();
  return {
    ok: true,
    status: 200,
    blob: async () => blob,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-type' ? 'image/png' : null,
    },
    arrayBuffer: async () => blob.arrayBuffer(),
  };
}

function setupDomStubs() {
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('fonts.g')) {
        // Font CSS pass: empty CSS makes fetchEmbeddedFontCss throw
        // internally (caught, returns '') — deterministic and network-free.
        return { ok: true, status: 200, text: async () => '' };
      }
      return fetchBehavior(url);
    })
  );
  createObjectURLMock = vi.fn(() => 'blob:mock-url');
  revokeObjectURLMock = vi.fn();
  (URL as unknown as Record<string, unknown>).createObjectURL =
    createObjectURLMock;
  (URL as unknown as Record<string, unknown>).revokeObjectURL =
    revokeObjectURLMock;
  capturedCanvasSizes = [];
  // jsdom has no canvas.toBlob — synchronous callback stub.
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (
    callback: (blob: Blob | null) => void
  ) {
    capturedCanvasSizes.push({ width: this.width, height: this.height });
    callback(new Blob(['png'], { type: 'image/png' }));
  };
  return () => {
    HTMLCanvasElement.prototype.toBlob = originalToBlob;
    vi.unstubAllGlobals();
    delete (URL as unknown as Record<string, unknown>).createObjectURL;
    delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
  };
}

function renderModal() {
  return render(
    <ExportModal
      diagramTitle="Test Diagram"
      diagramContent={'flowchart TD\n  A --> B'}
      onClose={() => {}}
      onCopyLink={() => {}}
    />
  );
}

/** Decode the rasterized data URL back to the SVG text (the encoded body
 * cannot literally contain URLs — base64 has no ':' or '.' — so assertions
 * on substitution must run against the DECODED payload). */
function decodedRasterPayload(fakeImage: FakeImage): string {
  const base64 = fakeImage.src.split(',')[1];
  return atob(base64);
}

describe('ExportModal PNG CORS inlining (ICON-04, 39-03)', () => {
  let cleanupStubs: () => void;

  beforeEach(() => {
    FakeImage.instances.length = 0;
    localStorage.removeItem(PNG_EXPORT_SCALE_STORAGE_KEY);
  });

  afterEach(() => {
    cleanupStubs?.();
  });

  it('completes the export and warns with the count when every fetch fails', async () => {
    fetchBehavior = async () => ({ ok: false, status: 403 });
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    act(() => {
      FakeImage.instances[0].onload?.();
    });

    // The export completed: the download was staged and no error alert.
    expect(createObjectURLMock).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // Warning renders with the interpolated _other copy, verbatim.
    expect(
      screen.getByText(EXPECTED_EN_OTHER.replace('{{count}}', '2'))
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders the _one plural form verbatim for a single blocked image', async () => {
    fetchBehavior = async url => {
      if (url === URL_1) return { ok: false, status: 403 };
      return pngResponse();
    };
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    act(() => {
      FakeImage.instances[0].onload?.();
    });

    expect(
      screen.getByText(EXPECTED_EN_ONE.replace('{{count}}', '1'))
    ).toBeInTheDocument();
  });

  it('substitutes data URIs and renders no warning when every fetch succeeds', async () => {
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    act(() => {
      FakeImage.instances[0].onload?.();
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // The rasterized payload carries the inlined data URIs, not the URLs.
    const payload = decodedRasterPayload(FakeImage.instances[0]);
    expect(payload).toContain(PNG_DATA_URI_PREFIX);
    expect(payload).not.toContain(URL_1);
    expect(payload).not.toContain(URL_2);
  });

  it('performs no image fetches and renders no warning on SVG export', async () => {
    const imageFetch = vi.fn(async (_url: string): Promise<FetchDouble> => {
      throw new Error('image fetch must never happen on SVG export');
    });
    fetchBehavior = imageFetch;
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(screen.getByText('Export SVG'));

    await waitFor(() => {
      expect(createObjectURLMock).toHaveBeenCalled();
    });
    expect(imageFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('pngImageWarning copy parity (39-03)', () => {
  it('carries the UI-SPEC copy byte-verbatim in both locales', () => {
    const enExport = en.export as Record<string, string>;
    const frExport = fr.export as Record<string, string>;
    expect(enExport.pngImageWarning_one).toBe(EXPECTED_EN_ONE);
    expect(enExport.pngImageWarning_other).toBe(EXPECTED_EN_OTHER);
    expect(frExport.pngImageWarning_one).toBe(EXPECTED_FR_ONE);
    expect(frExport.pngImageWarning_other).toBe(EXPECTED_FR_OTHER);
  });
});

// 40-03 EDGE-04 (Surface 5, Grey Area 6): the PNG-only stepNumbers badge
// toggle. The override is export-scoped — a render-scoped content clone
// carries flowchart.stepNumbers: true; saved state is never written, and
// SVG export ignores the toggle entirely.
describe('stepNumbers PNG badge toggle (40-03 EDGE-04)', () => {
  let cleanupStubs: () => void;

  beforeEach(() => {
    FakeImage.instances.length = 0;
    localStorage.removeItem(PNG_EXPORT_SCALE_STORAGE_KEY);
  });

  afterEach(() => {
    cleanupStubs?.();
  });

  // Frontmatter fixture with an existing config block: the clone must
  // preserve every pre-existing key while merging the override in.
  const FRONTMATTER_CONTENT = [
    '---',
    'config:',
    '  themeVariables:',
    "    primaryColor: '#daeaf2'",
    '  flowchart:',
    "    curve: 'linear'",
    '---',
    'flowchart TD',
    '  A --> B',
  ].join('\n');

  function renderModalWith(content: string) {
    return render(
      <ExportModal
        diagramTitle="Test Diagram"
        diagramContent={content}
        onClose={() => {}}
        onCopyLink={() => {}}
      />
    );
  }

  /** The wrapping row label carries title + desc text, so the checkbox is
   * reached through the row found by its title text. */
  function stepNumbersToggle(): HTMLInputElement {
    const row = screen.getByText('Step numbers').closest('label');
    expect(row).not.toBeNull();
    return row!.querySelector('input[type="checkbox"]') as HTMLInputElement;
  }

  const lastRenderArg = (): string => {
    const calls = vi.mocked(renderDiagram).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1][0] as string;
  };

  it('renders the row with the declared copy, trailing the transparentBackground row, and defaults off', () => {
    renderModal();

    expect(screen.getByText('Step numbers')).toBeInTheDocument();
    expect(
      screen.getByText('Freeze step-number badges into the exported PNG')
    ).toBeInTheDocument();
    // Trailing position: the stepNumbers row comes after the
    // transparentBackground row (same labeled-switch idiom, same slot).
    const snRow = screen.getByText('Step numbers').closest('label');
    const rows = Array.from(snRow?.parentElement?.children ?? []);
    const tbIndex = rows.findIndex(r => r.textContent?.includes('Transparent background'));
    const snIndex = rows.findIndex(r => r.textContent?.includes('Step numbers'));
    expect(tbIndex).toBeGreaterThan(-1);
    expect(snIndex).toBeGreaterThan(tbIndex);
    expect(stepNumbersToggle().checked).toBe(false);
  });

  it('checked PNG export passes a clone carrying flowchart.stepNumbers: true with every pre-existing key preserved', async () => {
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    renderModalWith(FRONTMATTER_CONTENT);

    fireEvent.click(stepNumbersToggle());
    expect(stepNumbersToggle().checked).toBe(true);
    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(vi.mocked(renderDiagram).mock.calls.length).toBeGreaterThan(0);
    });
    const renderArg = lastRenderArg();
    // A render-scoped CLONE, not the prop itself.
    expect(renderArg).not.toBe(FRONTMATTER_CONTENT);
    expect(renderArg).toMatch(/flowchart:\n(?:.*\n)*?\s+stepNumbers: true/);
    // Every pre-existing frontmatter key survives the round-trip.
    expect(renderArg).toMatch(/curve: 'linear'/);
    expect(renderArg).toMatch(/primaryColor: '#daeaf2'/);
    // The saved diagram content prop is byte-untouched (T-40-06: no store
    // write path exists; the prop string never mutates).
    expect(FRONTMATTER_CONTENT).not.toContain('stepNumbers');

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    act(() => {
      FakeImage.instances[0].onload?.();
    });
  });

  it('creates the flowchart config block when the content has no frontmatter', async () => {
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(stepNumbersToggle());
    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(vi.mocked(renderDiagram).mock.calls.length).toBeGreaterThan(0);
    });
    const renderArg = lastRenderArg();
    expect(renderArg).toMatch(/config:\n(?:.*\n)*?\s+flowchart:\n(?:.*\n)*?\s+stepNumbers: true/);
    expect(renderArg).toContain('flowchart TD');
  });

  it('toggle off passes the content unchanged to renderDiagram', async () => {
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(vi.mocked(renderDiagram).mock.calls.length).toBeGreaterThan(0);
    });
    expect(lastRenderArg()).toBe('flowchart TD\n  A --> B');
  });

  it('SVG export ignores the toggle entirely (no effect, no warning)', async () => {
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    renderModal();

    fireEvent.click(stepNumbersToggle());
    fireEvent.click(screen.getByText('Export SVG'));

    await waitFor(() => {
      expect(createObjectURLMock).toHaveBeenCalled();
    });
    // The SVG render received the ORIGINAL content — no override clone.
    expect(lastRenderArg()).toBe('flowchart TD\n  A --> B');
    expect(lastRenderArg()).not.toContain('stepNumbers');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('desktop PNG resolution scale slider', () => {
  let cleanupStubs: (() => void) | undefined;

  function mockMatchMedia(matchesMobile: boolean) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: matchesMobile && query.includes('max-width: 768px'),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }))
    );
  }

  beforeEach(() => {
    FakeImage.instances.length = 0;
    localStorage.removeItem(PNG_EXPORT_SCALE_STORAGE_KEY);
    fetchBehavior = async () => pngResponse();
    cleanupStubs = setupDomStubs();
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanupStubs?.();
    cleanupStubs = undefined;
    localStorage.removeItem(PNG_EXPORT_SCALE_STORAGE_KEY);
  });

  it('renders on desktop after Step numbers with 2x default, accessible attributes, badge, and 1x-10x ticks', () => {
    renderModal();

    expect(screen.getByText('PNG resolution')).toBeInTheDocument();
    expect(
      screen.getByText('Scale factor for sharper raster exports')
    ).toBeInTheDocument();

    const slider = screen.getByRole('slider', {
      name: 'PNG resolution',
    }) as HTMLInputElement;
    expect(slider).toHaveAttribute('min', '1');
    expect(slider).toHaveAttribute('max', '10');
    expect(slider).toHaveAttribute('step', '1');
    expect(slider.value).toBe('2');
    expect(slider).toHaveAttribute('aria-valuetext', '2×');

    const badge = screen.getByTestId('png-scale-value');
    expect(badge).toHaveTextContent('2×');
    // Badge must NOT expose implicit role="status" (would collide with CORS warning channel).
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    for (const tick of ['1×', '4×', '7×', '10×']) {
      expect(screen.getByText(tick)).toBeInTheDocument();
    }

    // DOM order: transparentBackground < stepNumbers < pngScale inside the same container.
    const snRow = screen.getByText('Step numbers').closest('label');
    const rows = Array.from(snRow?.parentElement?.children ?? []);
    const tbIndex = rows.findIndex(r =>
      r.textContent?.includes('Transparent background')
    );
    const snIndex = rows.findIndex(r => r.textContent?.includes('Step numbers'));
    const scaleIndex = rows.findIndex(r =>
      r.textContent?.includes('PNG resolution')
    );
    expect(tbIndex).toBeGreaterThan(-1);
    expect(snIndex).toBeGreaterThan(tbIndex);
    expect(scaleIndex).toBe(snIndex + 1);
  });

  it('hides the slider on mobile and exports PNG at 1x regardless of stored scale', async () => {
    localStorage.setItem(PNG_EXPORT_SCALE_STORAGE_KEY, '3');
    mockMatchMedia(true);

    renderModal();

    expect(
      screen.queryByRole('slider', { name: 'PNG resolution' })
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('png-scale-value')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    const payload = decodedRasterPayload(FakeImage.instances[0]);
    expect(payload).toMatch(/<svg\b[^>]*\bwidth="100"/);
    expect(payload).toMatch(/<svg\b[^>]*\bheight="50"/);

    act(() => {
      FakeImage.instances[0].onload?.();
    });

    expect(capturedCanvasSizes).toEqual([{ width: 100, height: 50 }]);
  });

  it('persists slider changes to storage, restores on remount, and falls back to 2 on invalid stored values', () => {
    const first = renderModal();
    const slider = screen.getByRole('slider', {
      name: 'PNG resolution',
    }) as HTMLInputElement;

    fireEvent.change(slider, { target: { value: '8' } });
    expect(slider.value).toBe('8');
    expect(slider).toHaveAttribute('aria-valuetext', '8×');
    expect(screen.getByTestId('png-scale-value')).toHaveTextContent('8×');
    expect(localStorage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY)).toBe('8');
    first.unmount();

    const second = renderModal();
    const restoredSlider = screen.getByRole('slider', {
      name: 'PNG resolution',
    }) as HTMLInputElement;
    expect(restoredSlider.value).toBe('8');
    expect(screen.getByTestId('png-scale-value')).toHaveTextContent('8×');
    second.unmount();

    for (const invalidValue of ['11', '0.5', 'NaN', '1.5', '2.5']) {
      localStorage.setItem(PNG_EXPORT_SCALE_STORAGE_KEY, invalidValue);
      const rendered = renderModal();
      const fallbackSlider = screen.getByRole('slider', {
        name: 'PNG resolution',
      }) as HTMLInputElement;
      expect(fallbackSlider.value).toBe('2');
      expect(screen.getByTestId('png-scale-value')).toHaveTextContent('2×');
      rendered.unmount();
    }
  });

  it('scales viewBox-only and explicit width/height SVGs and canvas dimensions at 1x and 10x', async () => {
    renderModal();
    const slider = screen.getByRole('slider', { name: 'PNG resolution' });

    // 1x on viewBox-only TEST_SVG (100x50)
    fireEvent.change(slider, { target: { value: '1' } });
    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });
    const payload1x = decodedRasterPayload(FakeImage.instances[0]);
    expect(payload1x).toMatch(/<svg\b[^>]*\bwidth="100"/);
    expect(payload1x).toMatch(/<svg\b[^>]*\bheight="50"/);
    expect(payload1x).toContain('viewBox="0 0 100 50"');

    act(() => {
      FakeImage.instances[0].onload?.();
    });
    expect(capturedCanvasSizes[0]).toEqual({ width: 100, height: 50 });

    // 10x on explicit width/height + max-width SVG (100x50 -> 1000x500)
    vi.mocked(renderDiagram).mockResolvedValueOnce({
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50" style="max-width: 100px;"><rect width="10" height="10"/></svg>',
      error: null,
    });

    fireEvent.change(slider, { target: { value: '10' } });
    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(2);
    });
    const payload10x = decodedRasterPayload(FakeImage.instances[1]);
    expect(payload10x).toMatch(/<svg\b[^>]*\bwidth="1000"/);
    expect(payload10x).toMatch(/<svg\b[^>]*\bheight="500"/);
    expect(payload10x).toContain('viewBox="0 0 100 50"');
    expect(payload10x).not.toMatch(/<svg\b[^>]*max-width/i);

    act(() => {
      FakeImage.instances[1].onload?.();
    });
    expect(capturedCanvasSizes[1]).toEqual({ width: 1000, height: 500 });
  });

  it('clamps massive diagrams at 3x to MAX_CANVAS_SIDE and MAX_CANVAS_AREA preserving aspect ratio', async () => {
    vi.mocked(renderDiagram).mockResolvedValueOnce({
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10000 8000"><rect width="10" height="10"/></svg>',
      error: null,
    });

    renderModal();
    const slider = screen.getByRole('slider', { name: 'PNG resolution' });
    fireEvent.change(slider, { target: { value: '3' } });
    fireEvent.click(screen.getByText('Export PNG'));

    await waitFor(() => {
      expect(FakeImage.instances.length).toBe(1);
    });

    const payload = decodedRasterPayload(FakeImage.instances[0]);
    const widthMatch = payload.match(/<svg\b[^>]*\bwidth="(\d+)"/);
    const heightMatch = payload.match(/<svg\b[^>]*\bheight="(\d+)"/);
    expect(widthMatch).not.toBeNull();
    expect(heightMatch).not.toBeNull();

    const svgW = Number(widthMatch![1]);
    const svgH = Number(heightMatch![1]);
    expect(svgW).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(svgH).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(svgW * svgH).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(svgW / svgH).toBeCloseTo(10000 / 8000, 2);

    act(() => {
      FakeImage.instances[0].onload?.();
    });

    expect(capturedCanvasSizes[0]).toEqual({ width: svgW, height: svgH });
  });

  it('SVG export ignores the PNG resolution slider completely', async () => {
    renderModal();
    const slider = screen.getByRole('slider', { name: 'PNG resolution' });
    fireEvent.change(slider, { target: { value: '4' } });
    fireEvent.click(screen.getByText('Export SVG'));

    await waitFor(() => {
      expect(createObjectURLMock).toHaveBeenCalled();
    });

    const svgBlob = createObjectURLMock.mock.calls[0][0] as Blob;
    const svgText = await svgBlob.text();
    expect(svgText).not.toContain('width="400"');
    expect(svgText).not.toContain('height="200"');
  });

  it('defines matching non-empty EN and FR i18n keys for pngScale and pngScaleDesc', () => {
    const enExport = en.export as Record<string, string>;
    const frExport = fr.export as Record<string, string>;
    expect(enExport.pngScale).toBe('PNG resolution');
    expect(enExport.pngScaleDesc).toBe('Scale factor for sharper raster exports');
    expect(frExport.pngScale).toBe('Résolution PNG');
    expect(frExport.pngScaleDesc).toBe(
      "Facteur d'échelle pour un export PNG plus net"
    );
  });
});

// 53-03 FEAT-01 (Surface 1): ASCII export actions. ASCII text comes only
// from renderDiagramAscii through the core funnel; rows are gated on
// supportsAsciiFormat; errors and warnings use the localized alert/status
// channels (never raw engine text).
describe('ASCII export actions (53-03 FEAT-01)', () => {
  let cleanupStubs: () => void;
  let anchorDownloads: string[];
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;
  let clipboardWriteText: ReturnType<typeof vi.fn>;

  const ASCII_FAILED_COPY =
    'Could not generate ASCII output — try the SVG export instead.';
  const COPY_FAILED_COPY =
    'Copy failed — try again, or use Export ASCII to save the file.';
  const ASCII_NOTICE_COPY =
    'Some details are omitted in the ASCII output; SVG and PNG exports keep them.';

  beforeEach(() => {
    cleanupStubs = setupDomStubs();
    anchorDownloads = [];
    anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        anchorDownloads.push(this.download);
      });
    clipboardWriteText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboardWriteText },
      configurable: true,
    });
    vi.mocked(renderDiagramAscii).mockReset();
    vi.mocked(renderDiagramAscii).mockResolvedValue({
      text: 'flow text',
      warnings: [],
      error: null,
    });
    vi.mocked(supportsAsciiFormat).mockReset();
    vi.mocked(supportsAsciiFormat).mockReturnValue(true);
  });

  afterEach(() => {
    anchorClickSpy.mockRestore();
    cleanupStubs();
    vi.mocked(renderDiagramAscii).mockReset();
    vi.mocked(renderDiagramAscii).mockResolvedValue({
      text: 'flow text',
      warnings: [],
      error: null,
    });
    vi.mocked(supportsAsciiFormat).mockReset();
    vi.mocked(supportsAsciiFormat).mockReturnValue(true);
  });

  function renderModalWithTitle(title: string) {
    return render(
      <ExportModal
        diagramTitle={title}
        diagramContent={'flowchart TD\n  A --> B'}
        onClose={() => {}}
        onCopyLink={() => {}}
      />
    );
  }

  it('renders both ASCII rows after Export PNG and before Copy as Markdown with EN copy', () => {
    renderModal();

    expect(screen.getByText('Export ASCII')).toBeInTheDocument();
    expect(screen.getByText('Plain-text diagram (.txt)')).toBeInTheDocument();
    expect(screen.getByText('Copy ASCII')).toBeInTheDocument();
    expect(
      screen.getByText('Plain-text diagram for terminals or docs')
    ).toBeInTheDocument();

    const labels = Array.from(document.querySelectorAll('button')).map(
      b => b.textContent ?? ''
    );
    const pngIdx = labels.findIndex(l => l.includes('Export PNG'));
    const exportAsciiIdx = labels.findIndex(l => l.includes('Export ASCII'));
    const copyAsciiIdx = labels.findIndex(l => l.includes('Copy ASCII'));
    const mdIdx = labels.findIndex(l => l.includes('Copy as Markdown'));
    expect(pngIdx).toBeGreaterThan(-1);
    expect(exportAsciiIdx).toBe(pngIdx + 1);
    expect(copyAsciiIdx).toBe(exportAsciiIdx + 1);
    expect(mdIdx).toBe(copyAsciiIdx + 1);
    expect(supportsAsciiFormat).toHaveBeenCalledWith('flowchart');
  });

  it('adds FOCUS_RING_CLASSES to the two ASCII rows only', () => {
    renderModal();

    const exportAsciiBtn = screen
      .getByText('Export ASCII')
      .closest('button')!;
    const copyAsciiBtn = screen.getByText('Copy ASCII').closest('button')!;
    const svgBtn = screen.getByText('Export SVG').closest('button')!;

    for (const btn of [exportAsciiBtn, copyAsciiBtn]) {
      expect(btn.className).toContain('focus-visible:ring-2');
      expect(btn.className).toContain(
        'focus-visible:ring-[color:var(--focus-ring-color)]'
      );
      expect(btn.className).toContain('focus-visible:ring-offset-2');
    }
    expect(svgBtn.className).not.toContain('focus-visible:ring-2');
  });

  it('export-ascii renders ASCII, downloads a .txt Blob with the exact text and shows the Check state', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: 'A ─▶ B',
      warnings: [],
      error: null,
    });
    renderModalWithTitle('My Test Diagram');

    fireEvent.click(screen.getByText('Export ASCII'));

    await waitFor(() => {
      expect(anchorDownloads).toEqual(['My_Test_Diagram.txt']);
    });
    expect(renderDiagramAscii).toHaveBeenCalledWith(
      'flowchart TD\n  A --> B'
    );
    const blob = createObjectURLMock.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('text/plain;charset=utf-8');
    expect(await blob.text()).toBe('A ─▶ B');
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-url');
    const exportBtn = screen.getByText('Export ASCII').closest('button')!;
    expect(exportBtn.querySelector('.lucide-check')).not.toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the localized alert and clears the done check when the ASCII render errors', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: '',
      warnings: [],
      error: 'RAW_ENGINE_ERROR_TOKEN',
    });
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ASCII_FAILED_COPY);
    expect(alert).not.toHaveTextContent('RAW_ENGINE_ERROR_TOKEN');
    expect(anchorDownloads).toEqual([]);
    expect(
      screen.getByText('Export ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
  });

  it('treats empty ASCII text as a failure', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: '',
      warnings: [],
      error: null,
    });
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ASCII_FAILED_COPY);
    expect(anchorDownloads).toEqual([]);
    expect(
      screen.getByText('Export ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
  });

  it('shows one localized status notice for warnings, never raw engine text, and keeps it after the action resolves', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: 'flow text',
      warnings: [{ code: 'ASCII_DROPPED', message: 'RAW_WARNING_TOKEN' }],
      error: null,
    });
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(ASCII_NOTICE_COPY);
    expect(status).not.toHaveTextContent('RAW_WARNING_TOKEN');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    await waitFor(() => {
      expect(anchorDownloads).toEqual(['Test_Diagram.txt']);
    });
    // The notice survives markDone's clear: it is still rendered after the
    // download completed and the Check state is shown.
    expect(screen.getByRole('status')).toHaveTextContent(ASCII_NOTICE_COPY);
    expect(
      screen.getByText('Export ASCII').closest('button')!.querySelector('.lucide-check')
    ).not.toBeNull();
  });

  it('maps a thrown ASCII render rejection to the localized ASCII alert', async () => {
    vi.mocked(renderDiagramAscii).mockRejectedValueOnce(new Error('RAW_ENGINE_THROW'));
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ASCII_FAILED_COPY);
    expect(alert).not.toHaveTextContent('RAW_ENGINE_THROW');
    expect(anchorDownloads).toEqual([]);
    expect(
      screen.getByText('Export ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
  });

  it('maps a thrown download failure to the localized download alert', async () => {
    createObjectURLMock.mockImplementationOnce(() => {
      throw new Error('RAW_BLOB_THROW');
    });
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Download failed — try again, or use a copy action below.'
    );
    expect(alert).not.toHaveTextContent('RAW_BLOB_THROW');
    expect(anchorDownloads).toEqual([]);
    expect(
      screen.getByText('Export ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
  });

  it('maps a thrown Copy ASCII render rejection to the localized ASCII alert', async () => {
    vi.mocked(renderDiagramAscii).mockRejectedValueOnce(new Error('RAW_ENGINE_THROW'));
    renderModal();

    fireEvent.click(screen.getByText('Copy ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ASCII_FAILED_COPY);
    expect(alert).not.toHaveTextContent('RAW_ENGINE_THROW');
    expect(clipboardWriteText).not.toHaveBeenCalled();
    expect(
      screen.getByText('Copy ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
  });

  it('hides both ASCII rows when supportsAsciiFormat returns false', () => {
    vi.mocked(supportsAsciiFormat).mockReturnValue(false);
    renderModal();

    expect(supportsAsciiFormat).toHaveBeenCalledWith('flowchart');
    expect(screen.queryByText('Export ASCII')).not.toBeInTheDocument();
    expect(screen.queryByText('Copy ASCII')).not.toBeInTheDocument();
    expect(screen.getByText('Export SVG')).toBeInTheDocument();
    expect(screen.getByText('Export PNG')).toBeInTheDocument();
    expect(screen.getByText('Copy as Markdown')).toBeInTheDocument();
  });

  it('copy-ascii writes the rendered text to the clipboard and shows the Check state', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: 'A ─▶ B',
      warnings: [],
      error: null,
    });
    renderModal();

    fireEvent.click(screen.getByText('Copy ASCII'));

    await waitFor(() => {
      expect(clipboardWriteText).toHaveBeenCalledWith('A ─▶ B');
    });
    expect(renderDiagramAscii).toHaveBeenCalledWith('flowchart TD\n  A --> B');
    expect(anchorDownloads).toEqual([]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.getByText('Copy ASCII').closest('button')!.querySelector('.lucide-check')
    ).not.toBeNull();
  });

  it('surfaces a rejected clipboard write as the localized copy failure alert with no done check', async () => {
    clipboardWriteText.mockRejectedValueOnce(new Error('clipboard denied'));
    renderModal();

    fireEvent.click(screen.getByText('Copy ASCII'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(COPY_FAILED_COPY);
    expect(alert).not.toHaveTextContent('clipboard denied');
    expect(
      screen.getByText('Copy ASCII').closest('button')!.querySelector('.lucide-check')
    ).toBeNull();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the status notice for copy warnings and keeps it visible after the copy completes', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: 'flow text',
      warnings: [{ code: 'ASCII_TOO_WIDE', message: 'RAW_WARNING_TOKEN' }],
      error: null,
    });
    renderModal();

    fireEvent.click(screen.getByText('Copy ASCII'));

    await waitFor(() => {
      expect(clipboardWriteText).toHaveBeenCalledWith('flow text');
    });
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(ASCII_NOTICE_COPY);
    expect(status).not.toHaveTextContent('RAW_WARNING_TOKEN');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(
      screen.getByText('Copy ASCII').closest('button')!.querySelector('.lucide-check')
    ).not.toBeNull();
  });

  it('clears a previous warning notice when a later warning-free action completes', async () => {
    vi.mocked(renderDiagramAscii)
      .mockResolvedValueOnce({
        text: 'flow text',
        warnings: [{ code: 'ASCII_DROPPED', message: 'dropped' }],
        error: null,
      })
      .mockResolvedValueOnce({ text: 'flow text', warnings: [], error: null });
    renderModal();

    fireEvent.click(screen.getByText('Export ASCII'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      ASCII_NOTICE_COPY
    );

    fireEvent.click(screen.getByText('Copy ASCII'));
    await waitFor(() => {
      expect(clipboardWriteText).toHaveBeenCalledWith('flow text');
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('clears a previously shown warning notice when the modal reopens', async () => {
    vi.mocked(renderDiagramAscii).mockResolvedValueOnce({
      text: 'flow text',
      warnings: [{ code: 'ASCII_DROPPED', message: 'dropped' }],
      error: null,
    });
    const props = {
      diagramTitle: 'Test Diagram',
      diagramContent: 'flowchart TD\n  A --> B',
      onClose: () => {},
      onCopyLink: () => {},
    };
    const { rerender } = render(<ExportModal isOpen {...props} />);

    fireEvent.click(screen.getByText('Export ASCII'));
    expect(await screen.findByRole('status')).toBeInTheDocument();

    rerender(<ExportModal isOpen={false} {...props} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(<ExportModal isOpen {...props} />);
    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Export ASCII')).toBeInTheDocument();
  });

  it('includes both ASCII rows when the mobile media query matches', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width: 768px'),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }))
    );
    renderModal();

    expect(screen.getByText('Export ASCII')).toBeInTheDocument();
    expect(screen.getByText('Copy ASCII')).toBeInTheDocument();
  });
});
