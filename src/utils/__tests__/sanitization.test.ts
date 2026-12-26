/**
 * Tests for sanitization utilities
 *
 * Uses the REAL DOMPurify (wrapped, call-through). A previous version mocked
 * sanitize with an identity function, which made every assertion here pass
 * even if sanitization were fully inert — the XSS regression tests below
 * (foreignObject content) are the reason the real implementation matters:
 * sanitizeMermaidSVG extracts foreignObject HTML before the outer pass and
 * restores it after, so that content bypasses the SVG-profile sanitization.
 *
 * DOMPurify MUTATES the config object it receives (_parseConfig merges the
 * USE_PROFILES expansions back into it), so config assertions cannot inspect
 * the spy's recorded arguments — they read a structuredClone taken BEFORE
 * the real implementation runs (see sanitizeCalls below).
 */

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { sanitizeSVG, sanitizeMermaidSVG } from '../sanitization';
import DOMPurify from 'dompurify';

type SanitizeConfig = Record<string, unknown>;
const sanitizeCalls: Array<{ input: string; config?: SanitizeConfig }> = [];

beforeAll(() => {
  const realSanitize = DOMPurify.sanitize.bind(DOMPurify);
  vi.spyOn(DOMPurify, 'sanitize').mockImplementation(((html: string, config?: SanitizeConfig) => {
    // Snapshot the config before DOMPurify's _parseConfig mutates it.
    sanitizeCalls.push({ input: html, config: config ? structuredClone(config) : undefined });
    return realSanitize(html, config);
  }) as typeof DOMPurify.sanitize);
});

/** Config captured on the Nth (1-based) DOMPurify.sanitize call. */
function configOfCall(n: number): SanitizeConfig | undefined {
  const call = sanitizeCalls[n - 1];
  expect(call, `expected a DOMPurify.sanitize call #${n}`).toBeDefined();
  return call.config;
}

describe('sanitizeSVG', () => {
  beforeEach(() => {
    sanitizeCalls.length = 0;
  });

  describe('Basic functionality', () => {
    it('should return sanitized output from DOMPurify.sanitize', () => {
      const input = '<svg><rect width="100" height="100"/></svg>';
      const result = sanitizeSVG(input);

      expect(result).toBeDefined();
    });

    it('should handle empty strings', () => {
      const result = sanitizeSVG('');
      expect(result).toBe('');
    });

    it('should handle strings with special characters', () => {
      const input = '<svg><text>&lt;special&gt;</text></svg>';
      const result = sanitizeSVG(input);
      expect(result).toBeDefined();
    });
  });

  describe('DOMPurify configuration', () => {
    it('should call DOMPurify.sanitize with USE_PROFILES containing svg: true', () => {
      const input = '<svg><rect/></svg>';

      sanitizeSVG(input);

      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          USE_PROFILES: expect.objectContaining({
            svg: true,
            svgFilters: true,
          }),
        })
      );
    });

    it('should call DOMPurify.sanitize with ADD_TAGS including foreignObject, div, and span', () => {
      const input = '<svg><foreignObject><div>content</div></foreignObject></svg>';

      sanitizeSVG(input);

      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          ADD_TAGS: expect.arrayContaining(['foreignObject', 'div', 'span']),
        })
      );
    });

    it('should call DOMPurify.sanitize with ADD_ATTR including data-rendered and data-testid', () => {
      const input = '<svg><rect data-rendered="true" data-testid="rect-1"/></svg>';

      sanitizeSVG(input);

      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          ADD_ATTR: expect.arrayContaining(['data-rendered', 'data-testid']),
        })
      );
    });
  });

  describe('Mermaid-specific SVG elements', () => {
    it('should allow foreignObject elements', () => {
      const input = '<svg><foreignObject><div>Label</div></foreignObject></svg>';
      const result = sanitizeSVG(input);
      expect(result).toContain('<foreignObject');
    });

    it('should allow standard HTML elements inside foreignObject', () => {
      const input = '<svg><foreignObject><p>Text</p><a href="#">Link</a></foreignObject></svg>';
      const result = sanitizeSVG(input);
      expect(result).toBeDefined();
    });
  });

  describe('E2E test attributes', () => {
    it('should preserve data-rendered attribute', () => {
      const input = '<svg><rect data-rendered="true"/></svg>';

      sanitizeSVG(input);

      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          ADD_ATTR: expect.arrayContaining(['data-rendered']),
        })
      );
    });

    it('should preserve data-testid attribute', () => {
      const input = '<svg><rect data-testid="test-element"/></svg>';

      sanitizeSVG(input);

      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          ADD_ATTR: expect.arrayContaining(['data-testid']),
        })
      );
    });
  });
});

describe('sanitizeMermaidSVG', () => {
  beforeEach(() => {
    sanitizeCalls.length = 0;
  });

  describe('DOMPurify configuration', () => {
    it('should call DOMPurify.sanitize with FORBID_TAGS/FORBID_ATTR as arrays containing the deny-listed entries', () => {
      sanitizeMermaidSVG('<svg/>');

      // Regression lock: FORBID_TAGS and FORBID_ATTR MUST be arrays.
      // DOMPurify's _resolveSetOption silently resolves any non-array value
      // (e.g. the historical { tag: true } object form) to an empty set, so a
      // shape revert would re-disable the forbid list on the app's XSS
      // boundary with no error and no user-visible difference. The asserted
      // members mirror the production deny lists; arrayContaining makes this
      // assertion fail whenever either value stops being an array.
      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          FORBID_TAGS: expect.arrayContaining([
            'script',
            'iframe',
            'form',
            'input',
            'video',
            'audio',
            'source',
          ]),
          FORBID_ATTR: expect.arrayContaining(['onerror', 'onload']),
        })
      );
    });

    it('should sanitize the extracted foreignObject content with an HTML profile and the same deny lists', () => {
      const svg = '<svg><foreignObject><div>label</div></foreignObject></svg>';

      sanitizeMermaidSVG(svg);

      // Call 1: the extracted foreignObject content (before the outer SVG
      // pass); call 2: the SVG with placeholders. The inner call is the XSS
      // boundary — it must exist and must carry the deny lists.
      expect(sanitizeCalls.length).toBe(2);
      expect(configOfCall(1)).toEqual(
        expect.objectContaining({
          USE_PROFILES: expect.objectContaining({ html: true }),
          FORBID_TAGS: expect.arrayContaining(['script', 'iframe', 'form', 'input']),
          FORBID_ATTR: expect.arrayContaining(['onerror', 'onload']),
        })
      );
    });
  });

  describe('XSS regression — foreignObject content is sanitized, not restored verbatim', () => {
    // foreignObject content bypasses the outer SVG-profile pass (DOMPurify
    // does not cross the SVG↔HTML namespace boundary), so it must be
    // sanitized on its own before being restored.

    it('strips script tags injected inside foreignObject content', () => {
      const svg =
        '<svg><foreignObject><div>ok</div><script>alert(1)</script></foreignObject></svg>';

      const out = sanitizeMermaidSVG(svg);

      expect(out).not.toContain('<script');
      expect(out).not.toContain('alert(1)');
    });

    it('strips event handler attributes inside foreignObject content', () => {
      const svg = '<svg><foreignObject><div onerror="alert(1)">label</div></foreignObject></svg>';

      const out = sanitizeMermaidSVG(svg);

      expect(out).not.toContain('onerror');
    });

    it('strips form controls inside foreignObject content', () => {
      const svg =
        '<svg><foreignObject><form action="https://evil.example"><input/><button>go</button></form></foreignObject></svg>';

      const out = sanitizeMermaidSVG(svg);

      expect(out).not.toContain('<form');
      expect(out).not.toContain('<input');
      expect(out).not.toContain('<button');
    });

    it('strips iframes inside foreignObject content', () => {
      const svg =
        '<svg><foreignObject><iframe src="https://evil.example"></iframe></foreignObject></svg>';

      const out = sanitizeMermaidSVG(svg);

      expect(out).not.toContain('<iframe');
    });

    it('preserves benign Mermaid label markup inside foreignObject', () => {
      const svg =
        '<svg><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel"><p>Label</p></span></div></foreignObject></svg>';

      const out = sanitizeMermaidSVG(svg);

      expect(out).toContain('<p>Label</p>');
    });
  });

  describe('image href protocol allowlist (ICON-04, 39-03)', () => {
    // The canonical smallest valid 1x1 data:image/png URI (same fixture the
    // 39-01 render oracle uses — the allowlist must not fight it).
    const PNG_DATA_URI =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    const imageSvg = (attrs: string) => `<svg><image ${attrs} width="10" height="10"/></svg>`;

    it('strips a data:image/svg+xml href from <image>', () => {
      const out = sanitizeMermaidSVG(imageSvg('href="data:image/svg+xml;base64,PHN2Zy8+"'));
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a relative href from <image>', () => {
      const out = sanitizeMermaidSVG(imageSvg('href="images/pic.png"'));
      expect(out).not.toContain('images/pic.png');
    });

    it('strips a data:text/html href from <image>', () => {
      const out = sanitizeMermaidSVG(
        imageSvg('href="data:text/html;base64,PGI+PHA+aGk8L3A+PC9i+"')
      );
      expect(out).not.toContain('data:text/html');
    });

    it('strips a javascript: xlink:href from <image>', () => {
      const out = sanitizeMermaidSVG(imageSvg('xlink:href="javascript:alert(1)"'));
      expect(out).not.toContain('javascript:');
    });

    it('keeps an allowed data:image/png href', () => {
      const out = sanitizeMermaidSVG(imageSvg(`href="${PNG_DATA_URI}"`));
      expect(out).toContain(PNG_DATA_URI);
    });

    it('keeps an https href', () => {
      const out = sanitizeMermaidSVG(imageSvg('href="https://example.com/pic.png"'));
      expect(out).toContain('https://example.com/pic.png');
    });

    it('adjudicates href and xlink:href independently on the same element', () => {
      const out = sanitizeMermaidSVG(
        imageSvg(`href="${PNG_DATA_URI}" xlink:href="data:image/svg+xml;base64,PHN2Zy8+"`)
      );
      expect(out).toContain(PNG_DATA_URI);
      expect(out).not.toContain('data:image/svg+xml');
    });
  });

  describe('SMIL event-handler forbid list (ICON-04, 39-03)', () => {
    it('forbids onbegin/onend/onrepeat in BOTH DOMPurify passes', () => {
      const svg =
        '<svg><foreignObject><div>label</div></foreignObject><animate attributeName="x"/></svg>';

      sanitizeMermaidSVG(svg);

      // Call 1: the extracted foreignObject inner pass (HTML profile); call 2:
      // the main SVG-profile pass. The forbiddenAttrs array feeds both.
      expect(sanitizeCalls.length).toBe(2);
      for (const call of [1, 2]) {
        expect(configOfCall(call)).toEqual(
          expect.objectContaining({
            FORBID_ATTR: expect.arrayContaining(['onbegin', 'onend', 'onrepeat']),
          })
        );
      }
    });

    it('strips onbegin/onend/onrepeat from a surviving Mermaid 13 animate element', () => {
      // The carrier must SURVIVE the pipeline for an attribute-strip pin to
      // prove anything: Mermaid 13's animated-edge <animate> on
      // stroke-dashoffset is the allowlisted SMIL shape.
      const out = sanitizeMermaidSVG(
        '<svg><animate attributeName="stroke-dashoffset" from="900" to="0" dur="20" onbegin="alert(1)" onend="alert(2)" onrepeat="alert(3)"/></svg>'
      );
      expect(out).toContain('<animate');
      expect(out).toContain('attributeName="stroke-dashoffset"');
      expect(out).not.toContain('onbegin');
      expect(out).not.toContain('onend');
      expect(out).not.toContain('onrepeat');
    });

    it('keeps the Mermaid 13 step carriers intact', () => {
      const out = sanitizeMermaidSVG(
        '<svg><animate attributeName="opacity" values="0;1" dur="2"/><animateMotion path="M0,0 L10,10"/></svg>'
      );
      expect(out).toContain('<animate');
      expect(out).toContain('<animateMotion');
      expect(out).toContain('attributeName="opacity"');
      expect(out).toContain('path="M0,0 L10,10"');
    });

    it('keeps icon-pack animateTransform carriers as before, minus on* handlers', () => {
      const out = sanitizeMermaidSVG(
        '<svg><animateTransform attributeName="transform" type="rotate" dur="1s" onbegin="alert(1)"/></svg>'
      );
      expect(out).toContain('<animateTransform');
      expect(out).toContain('attributeName="transform"');
      expect(out).not.toContain('onbegin');
    });
  });

  describe('allowlist hook registration guard (39-03)', () => {
    it('stays effective across repeated sanitize calls (no double-registration drift)', () => {
      const good = sanitizeMermaidSVG('<svg><image href="https://example.com/a.png"/></svg>');
      const bad = sanitizeMermaidSVG(
        '<svg><image href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>'
      );
      expect(good).toContain('https://example.com/a.png');
      expect(bad).not.toContain('data:image/svg+xml');
    });
  });

  describe('HTML <img> src allowlist (39-REVIEW WR-01)', () => {
    // Mermaid's htmlLabels render <img> (markdown image labels) inside
    // foreignObject, and the extraction pass restores that HTML content after
    // an HTML-profile sanitize whose data-URI policy is broader than the
    // image-href contract. The allowlist hook must gate the HTML <img>
    // carrier on `src` exactly like the SVG <image> carrier on href — same
    // invariant, same adversarial forms.
    const PNG_DATA_URI =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    it('strips a data:image/svg+xml src from an <img> inside foreignObject', () => {
      const svg =
        '<svg><foreignObject><div><img src="data:image/svg+xml;base64,PHN2Zy8+"></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a relative src from an <img> inside foreignObject', () => {
      const svg =
        '<svg><foreignObject><div><img src="/relative/x.png"></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      expect(out).not.toContain('/relative/x.png');
    });

    it('strips a data:image/svg+xml src from a bare <img> (sanitizeSVG path)', () => {
      const out = sanitizeSVG('<img src="data:image/svg+xml;base64,PHN2Zy8+">');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('keeps a raster data:image/png src on <img> (green control)', () => {
      const svg = `<svg><foreignObject><div><img src="${PNG_DATA_URI}"></div></foreignObject></svg>`;
      const out = sanitizeMermaidSVG(svg);
      expect(out).toContain(PNG_DATA_URI);
    });

    it('keeps an https src on <img> (green control)', () => {
      const svg =
        '<svg><foreignObject><div><img src="https://example.com/pic.png"></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      expect(out).toContain('https://example.com/pic.png');
    });
  });

  describe('media carrier class (39-REVIEW WR-06)', () => {
    // WR-01 gated one attribute per element; the review's executed probe
    // showed sibling image-fetching carriers of the SAME elements still carry
    // the same payload class through the pipeline:
    //   - <img srcset>: DOMPurify 3.4.17 URI-validates the WHOLE srcset value
    //     with a prefix-anchored regex, so one scheme-prefixed candidate
    //     (https:/http:) admits the value verbatim and a data:image/svg+xml
    //     candidate rides in a later slot; a value STARTING with data: is
    //     dropped whole (which is why a payload-only srcset never survives
    //     and the gap hides from naive probing).
    //   - <source srcset>, <video>/<audio> src: these elements sit in
    //     DOMPurify's DATA_URI_TAGS set, so data: URIs are admitted on them.
    //   - SVG-namespace <image src>: the WR-01 hook checked href/xlink:href
    //     only, so the html `src` attribute was ungated.
    // The allowlist hook now gates the whole carrier class, and
    // sanitizeMermaidSVG additionally forbids the video/audio/source elements
    // mermaid never emits (same justification as object/embed). That forbid
    // entry is why element-drop pins run on the mermaid path while the
    // attribute-strip pins run on the sanitizeSVG path, where those elements
    // survive and the attribute assertion stays non-vacuous (same doctrine
    // as the animateTransform SMIL pins above: an attribute-strip pin is only
    // meaningful against a carrier the pipeline did not already remove).
    const PAYLOAD = 'data:image/svg+xml;base64,PHN2Zy8+';

    it('strips an <img srcset> whose https-anchored candidate list hides a payload candidate', () => {
      const svg =
        '<svg><foreignObject><div><img srcset="https://ok.example/a.png 1x, data:image/svg+xml;base64,PHN2Zy8+ 2x"></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      // Whole-attribute drop: no candidate survives when any one fails.
      expect(out).not.toContain('srcset');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips the same mixed srcset on the bare sanitizeSVG path (http: anchor variant)', () => {
      const out = sanitizeSVG(
        '<img srcset="http://ok.example/a.png 1x, data:image/svg+xml;base64,PHN2Zy8+ 2x">'
      );
      expect(out).not.toContain('srcset');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('drops a payload-only <img srcset> whole (green control: DOMPurify already rejects data:-prefixed srcset values)', () => {
      const out = sanitizeSVG(`<img srcset="${PAYLOAD} 1x">`);
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('keeps an all-https raster <img srcset> (green control: the gate must not over-drop)', () => {
      const svg =
        '<svg><foreignObject><div><img srcset="https://ok.example/a.png 1x, https://ok.example/b.png 2x"></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      expect(out).toContain('https://ok.example/a.png 1x');
      expect(out).toContain('https://ok.example/b.png 2x');
    });

    it('fail-closes a raster data-URI srcset candidate (the base64 payload contains a comma, so the candidate splits apart — attribute dropped)', () => {
      // Deliberate asymmetry, pinned so a future comma-smarter split cannot
      // silently weaken the gate: a single-value `src` admits raster data
      // URIs, but a srcset candidate containing a comma fail-closes because
      // the candidate list cannot be re-assembled unambiguously. Mermaid
      // emits no srcset, so the false positive has no in-app cost.
      const out = sanitizeSVG('<img srcset="data:image/png;base64,iVBORw0KGgo= 1x">');
      expect(out).not.toContain('srcset');
    });

    it('strips a mixed srcset from <source> (sanitizeSVG path, where the element survives so the attribute assertion is non-vacuous)', () => {
      const out = sanitizeSVG(
        '<video><source srcset="https://ok.example/a.png 1x, data:image/svg+xml;base64,PHN2Zy8+ 2x"></video>'
      );
      expect(out).toContain('<video');
      expect(out).not.toContain('srcset');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a data:image/svg+xml src from <video> (sanitizeSVG path; element survives, attribute gated)', () => {
      const out = sanitizeSVG(`<video src="${PAYLOAD}"></video>`);
      expect(out).toContain('<video');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a data:image/svg+xml src from <audio> (sanitizeSVG path; element survives, attribute gated)', () => {
      const out = sanitizeSVG(`<audio src="${PAYLOAD}"></audio>`);
      expect(out).toContain('<audio');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a data:image/svg+xml src from an SVG-namespace <image> (the WR-01 srcAttrs list carried href/xlink:href only)', () => {
      const out = sanitizeMermaidSVG(`<svg><image src="${PAYLOAD}" width="10" height="10"/></svg>`);
      expect(out).toContain('<image');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('strips a data:image/svg+xml src from an SVG-namespace <image> on the bare sanitizeSVG path', () => {
      const out = sanitizeSVG(`<svg><image src="${PAYLOAD}"/></svg>`);
      expect(out).toContain('<image');
      expect(out).not.toContain('data:image/svg+xml');
      expect(out).not.toContain('PHN2Zy8+');
    });

    it('forbids video/audio/source wholesale on the mermaid path (mermaid never emits them — same justification as object/embed)', () => {
      const svg =
        '<svg><foreignObject><div><video src="data:image/svg+xml;base64,PHN2Zy8+"></video><audio src="data:image/svg+xml;base64,PHN2Zy8+"></audio><source srcset="https://ok.example/a.png 1x, data:image/svg+xml;base64,PHN2Zy8+ 2x"></source></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(svg);
      expect(out).not.toContain('<video');
      expect(out).not.toContain('<audio');
      expect(out).not.toContain('<source');
      expect(out).not.toContain('PHN2Zy8+');
    });
  });

  describe('FIX-01 KaTeX MathML sanitization', () => {
    it('preserves KaTeX MathML elements inside foreignObject and outer SVG', () => {
      const katexSvg =
        '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject width="120" height="40"><div xmlns="http://www.w3.org/1999/xhtml"><span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><msup><mi>y</mi><mn>2</mn></msup></mrow><annotation encoding="application/x-tex">x^2 + y^2</annotation></semantics></math></span></span></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(katexSvg);
      expect(out).toContain('<math');
      expect(out).toContain('<mrow');
      expect(out).toContain('<msup');
      expect(out).toContain('<mi>x</mi>');
      expect(out).toContain('<mn>2</mn>');
      expect(out).toContain('<mo>+</mo>');
    });

    it('still strips XSS payloads nested inside MathML elements', () => {
      const xssMathSvg =
        '<svg><foreignObject><div><math><mrow><mi onclick="alert(1)">x</mi><script>alert(2)</script><maction actiontype="statusline"><mtext>safe</mtext></maction></mrow></math></div></foreignObject></svg>';
      const out = sanitizeMermaidSVG(xssMathSvg);
      expect(out).toContain('<math');
      expect(out).toContain('<mi>x</mi>');
      expect(out).not.toContain('onclick');
      expect(out).not.toContain('<script');
      expect(out).not.toContain('alert(');
    });
  });

  // SAN-02 (52-03): DOMPurify's default scheme allowlist admits tel:, sms:,
  // callto:, cid: and xmpp:. The app anchor hook narrows `<a>` to http, https,
  // mailto and relative references on every sanitize path.
  describe('anchor href protocol allowlist (SAN-02, 52-03)', () => {
    const htmlAnchor = (href: string) =>
      `<svg><foreignObject><div><a href="${href}">link</a></div></foreignObject></svg>`;
    const svgAnchor = (href: string, attr = 'href') =>
      `<svg><a ${attr}="${href}"><text>link</text></a></svg>`;

    describe('keeps allowed href and xlink:href values', () => {
      it.each([
        ['https://example.com/page', 'https://example.com/page'],
        ['http://example.com/page', 'http://example.com/page'],
        ['mailto:user@example.com', 'mailto:user@example.com'],
        ['#section', '#section'],
        ['/docs/page', '/docs/page'],
        ['./page', './page'],
        ['../parent/page', '../parent/page'],
      ])('keeps %s on an HTML anchor', href => {
        const out = sanitizeMermaidSVG(htmlAnchor(href));
        expect(out).toContain(`href="${href}"`);
      });

      it('keeps https and relative xlink:href on an SVG anchor', () => {
        const https = sanitizeMermaidSVG(
          '<svg><a xlink:href="https://example.com/x"><text>l</text></a></svg>'
        );
        expect(https).toContain('https://example.com/x');
        const rel = sanitizeMermaidSVG(svgAnchor('/docs/page', 'xlink:href'));
        expect(rel).toContain('/docs/page');
      });
    });

    describe('strips disallowed schemes and obfuscated values', () => {
      it.each([
        ['tel:123456', 'tel:'],
        ['sms:+123456', 'sms:'],
        ['//evil.example/path', '//evil.example'],
        ['\\evil.example\\path', 'evil.example'],
        ['javascript:alert(1)', 'javascript'],
        ['data:text/html;base64,PGI+aGk8L2I+', 'data:text/html'],
        ['vbscript:msgbox(1)', 'vbscript'],
        ['file:///etc/passwd', 'file:'],
        ['&#116;el:123456', 'tel:'],
        ['java&#x09;script:alert(1)', 'script:alert'],
        ['&#9;tel:123456', 'tel:'],
        ['tel:&#10;123456', 'tel:'],
      ])('strips %s on an HTML anchor', (href, forbidden) => {
        const out = sanitizeMermaidSVG(htmlAnchor(href));
        expect(out).not.toContain(forbidden);
      });

      it.each([
        ['tel:123456', 'tel:'],
        ['sms:+123456', 'sms:'],
        ['//evil.example/path', 'evil.example'],
        ['\\evil.example\\path', 'evil.example'],
        ['javascript:alert(1)', 'javascript'],
        ['&#116;el:123456', 'tel:'],
        ['java&#x09;script:alert(1)', 'script:alert'],
      ])('strips %s on an SVG anchor', (href, forbidden) => {
        const out = sanitizeMermaidSVG(svgAnchor(href));
        expect(out).not.toContain(forbidden);
      });

      it.each([
        ['tel:123456', 'tel:'],
        ['javascript:alert(1)', 'javascript'],
        ['//evil.example/path', 'evil.example'],
        ['sms:+123456', 'sms:'],
      ])('strips %s on an SVG anchor xlink:href (52 IN-03)', (href, forbidden) => {
        const out = sanitizeMermaidSVG(svgAnchor(href, 'xlink:href'));
        expect(out).not.toContain(forbidden);
      });

      it('strips disallowed schemes on the bare sanitizeSVG path too', () => {
        const out = sanitizeSVG('<a href="tel:123">call</a>');
        expect(out).toContain('<a');
        expect(out).not.toContain('tel:');
      });
    });

    it('leaves the media carrier allowlist unchanged alongside the anchor hook', () => {
      const png = 'data:image/png;base64,iVBORw0KGgo=';
      const out = sanitizeMermaidSVG(
        `<svg><image href="${png}" width="10" height="10"/><a href="tel:123"><text>l</text></a></svg>`
      );
      expect(out).toContain(png);
      expect(out).not.toContain('tel:');
    });
  });
});

// SAN-01 (52-03): v13 html-labels placeholders and mounted foreignObject
// markup are the new label carrier shape; sanitizeMermaidSVG is the last
// barrier before preview/export.
describe('v13 html-label mounted markup sanitization (SAN-01, 52-03)', () => {
  const PNG_DATA_URI =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const mountedLabelSvg = (inner: string, role = 'nodeLabel') =>
    `<svg><g class="mermaid-html-label"><foreignObject width="120" height="40"><div xmlns="http://www.w3.org/1999/xhtml" class="html-label ${role}" style="color: rgb(51, 51, 51);">${inner}</div></foreignObject></g></svg>`;

  it('preserves html-label nodeLabel and edgeLabel wrappers with inline style', () => {
    const node = sanitizeMermaidSVG(mountedLabelSvg('Start', 'nodeLabel'));
    expect(node).toContain('html-label nodeLabel');
    expect(node).toContain('style="color: rgb(51, 51, 51);"');
    expect(node).toContain('Start');

    const edge = sanitizeMermaidSVG(mountedLabelSvg('Yes', 'edgeLabel'));
    expect(edge).toContain('html-label edgeLabel');
    expect(edge).toContain('Yes');
  });

  it('strips script, onerror, iframe and form payloads inside mounted label markup', () => {
    const out = sanitizeMermaidSVG(
      mountedLabelSvg(
        'safe<script>alert(1)</script>' +
          '<img src="https://example.com/pic.png" onerror="alert(2)">' +
          '<iframe src="https://evil.example"></iframe>' +
          '<form action="https://evil.example"><input/><button>go</button></form>'
      )
    );
    expect(out).toContain('html-label nodeLabel');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('alert(');
    expect(out).not.toContain('onerror');
    expect(out).not.toContain('<iframe');
    expect(out).not.toContain('<form');
    expect(out).not.toContain('<input');
    expect(out).not.toContain('<button');
  });

  it('keeps placeholder desc escaped HTML inert', () => {
    const svg =
      '<svg><g class="mermaid-html-label"><rect width="100" height="20"/><desc>&lt;script&gt;alert(1)&lt;/script&gt;</desc></g></svg>';
    const out = sanitizeMermaidSVG(svg);
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).not.toContain('<script');
  });

  it('keeps empty desc placeholders and empty html-label divs intact without throwing', () => {
    const svg =
      '<svg><g class="mermaid-html-label"><rect/><desc></desc></g>' +
      '<foreignObject width="80" height="20"><div xmlns="http://www.w3.org/1999/xhtml" class="html-label nodeLabel"></div></foreignObject></svg>';
    expect(() => sanitizeMermaidSVG(svg)).not.toThrow();
    const out = sanitizeMermaidSVG(svg);
    expect(out).toContain('<desc></desc>');
    expect(out).toMatch(/<div[^>]*class="html-label nodeLabel"[^>]*><\/div>/);
  });

  it('keeps markdown label tspan text', () => {
    const svg =
      '<svg><g class="nodes"><g class="node" data-id="A"><text text-anchor="middle">' +
      '<tspan x="0" y="-3.92">Line1</tspan><tspan x="0" y="14.48">Line2</tspan></text></g></g></svg>';
    const out = sanitizeMermaidSVG(svg);
    expect(out).toContain('<tspan');
    expect(out).toContain('Line1');
    expect(out).toContain('Line2');
  });

  it('strips entity-encoded and whitespace-encoded payloads inside labels', () => {
    const out = sanitizeMermaidSVG(
      mountedLabelSvg(
        '<div onclick="&#97;lert(1)">x</div>' +
          '<a href="&#116;el:123456">call</a>' +
          '<a href="tel:&#10;123456">newline</a>' +
          '<a href="java&#x09;script:alert(1)">js</a>'
      )
    );
    expect(out).not.toContain('onclick');
    expect(out).not.toContain('tel:');
    expect(out).not.toContain('script:alert');
  });

  it('applies the media carrier allowlist to v13 image and img carriers', () => {
    const svg =
      '<svg><g class="mermaid-html-label"><foreignObject width="80" height="80">' +
      '<div xmlns="http://www.w3.org/1999/xhtml" class="html-label nodeLabel">' +
      `<img src="${PNG_DATA_URI}"><img src="https://example.com/pic.png">` +
      '<img src="data:image/svg+xml;base64,PHN2Zy8+"><img src="images/pic.png">' +
      '</div></foreignObject></g>' +
      `<image href="${PNG_DATA_URI}" width="10" height="10"/>` +
      '<image href="data:image/svg+xml;base64,PHN2Zy8+" width="10" height="10"/>' +
      '<image href="images/pic.png" width="10" height="10"/></svg>';
    const out = sanitizeMermaidSVG(svg);
    expect(out).toContain(PNG_DATA_URI);
    expect(out).toContain('https://example.com/pic.png');
    expect(out).not.toContain('data:image/svg+xml');
    expect(out).not.toContain('images/pic.png');
  });
});

// SAN-01 (52-03): mermaid 13 core ships no DOMPurify; the html-labels plugin
// carries its own and the app instance remains the last barrier.
describe('mermaid 13 sanitizer dependency contract (SAN-01, 52-03)', () => {
  const mermaidPkg = JSON.parse(
    readFileSync(resolve(__dirname, '../../../node_modules/mermaid/package.json'), 'utf8')
  ) as {
    version: string;
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  };
  const pluginPkg = JSON.parse(
    readFileSync(
      resolve(__dirname, '../../../node_modules/@mermaid-js/plugin-html-labels/package.json'),
      'utf8'
    )
  ) as { version: string; dependencies?: Record<string, string> };

  it('reports mermaid core without dompurify and plugin-html-labels with dompurify', () => {
    expect(mermaidPkg.version).toBe('13.0.0');
    expect(pluginPkg.version).toBe('13.0.0');
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies'] as const) {
      expect(Object.keys(mermaidPkg[field] ?? {})).not.toContain('dompurify');
    }
    expect(pluginPkg.dependencies?.dompurify).toBeDefined();
  });
});

describe('mermaid 13 SMIL edge animation allowlist', () => {
  const wrap = (inner: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg"><g class="edge flowchart-link"><path d="M0,0L10,10">${inner}</path></g></svg>`;
  const parse = (svg: string) => new DOMParser().parseFromString(svg, 'text/html');

  it('keeps the stroke-dashoffset animation Mermaid 13 emits for animated edges', () => {
    const out = sanitizeMermaidSVG(
      wrap(
        '<animate attributeName="stroke-dashoffset" from="900" to="0" dur="20" repeatCount="indefinite"/>'
      )
    );
    const animate = parse(out).querySelector('animate');
    expect(animate?.getAttribute('attributeName')).toBe('stroke-dashoffset');
    expect(animate?.getAttribute('from')).toBe('900');
    expect(animate?.getAttribute('to')).toBe('0');
    expect(animate?.getAttribute('dur')).toBe('20');
  });

  it('keeps the step highlight and the moving step dot', () => {
    const out = sanitizeMermaidSVG(
      wrap(
        '<animate attributeName="opacity" values="0;1" keyTimes="0;0.5" calcMode="discrete" dur="2" repeatCount="indefinite"/>' +
          '<animateMotion path="M0,0L0,36.5" keyPoints="0;0;1" keyTimes="0;0.5;1" calcMode="linear" dur="2" repeatCount="indefinite"/>'
      )
    );
    const doc = parse(out);
    expect(doc.querySelector('animate')?.getAttribute('values')).toBe('0;1');
    expect(doc.querySelector('animate')?.getAttribute('calcMode')).toBe('discrete');
    expect(doc.querySelector('animateMotion')?.getAttribute('path')).toBe('M0,0L0,36.5');
  });

  it('neutralises an animate that retargets an href to javascript:', () => {
    const out = sanitizeMermaidSVG(
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="#"><text>x</text><animate attributeName="href" to="javascript:alert(1)" dur="1s"/></a></svg>'
    );
    expect(out).not.toContain('javascript');
    expect(parse(out).querySelector('animate')?.attributes.length ?? 0).toBe(0);
  });

  it('neutralises an animate carrying a non-numeric value or an extra attribute', () => {
    for (const inner of [
      '<animate attributeName="stroke-dashoffset" from="url(#x)" to="0" dur="2"/>',
      '<animate attributeName="stroke-dashoffset" from="900" to="0" dur="2" begin="click"/>',
      '<animate attributeName="fill" values="red;blue" dur="2"/>',
    ]) {
      const animate = parse(sanitizeMermaidSVG(wrap(inner))).querySelector('animate');
      expect(animate?.attributes.length ?? 0, inner).toBe(0);
    }
  });

  it('keeps from/to/calcMode off every element but the allowlisted carriers', () => {
    const out = sanitizeMermaidSVG(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect from="1" to="2" calcMode="linear" width="5"/>' +
        '<g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1s"/></g>' +
        '<animateMotion path="M0,0L5,5" calcMode="linear" keyPoints="0;1" keyTimes="0;1" dur="2"/>' +
        '<animateMotion path="M0,0L5,5" calcMode="bogus" dur="2"/></svg>'
    );
    const doc = parse(out);
    const rect = doc.querySelector('rect');
    expect(rect?.hasAttribute('from')).toBe(false);
    expect(rect?.hasAttribute('calcmode')).toBe(false);
    expect(rect?.getAttribute('width')).toBe('5');
    const transform = doc.querySelector('animateTransform');
    expect(transform?.getAttribute('attributeName')).toBe('transform');
    expect(transform?.hasAttribute('from')).toBe(false);
    const [motion, bogus] = Array.from(doc.querySelectorAll('animateMotion'));
    expect(motion.getAttribute('calcMode')).toBe('linear');
    expect(bogus.hasAttribute('calcMode')).toBe(false);
  });
});
