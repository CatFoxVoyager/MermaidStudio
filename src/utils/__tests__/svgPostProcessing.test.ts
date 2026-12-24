import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  fixDiagramLabels,
  applyEdgeFontStyles,
  applyNodeFontStyles,
  resolveSvgFontFamily,
} from '../svgPostProcessing';

// Mock DOMParser and XMLSerializer for the test environment
// Vitest uses jsdom which already provides these
describe('svgPostProcessing', () => {
  describe('fixDiagramLabels', () => {
    it('should center node labels by removing transform and setting x/y/text-anchor', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
        <g class="node" id="node1">
          <rect width="100" height="50" x="0" y="0"/>
          <g class="label" transform="translate(10, 10)">
            <text><tspan>Node Label</tspan></text>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);

      expect(result).toContain('text-anchor="middle"');
      expect(result).toContain('dominant-baseline="central"');
      // Should have removed transform from label group
      expect(result).not.toContain('transform="translate(10, 10)"');
    });

    it('should NOT center labels if it is not a flowchart', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="sequence">
        <g class="node">
          <text>Something</text>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);
      expect(result).toBe(svgString);
    });

    it('should handle Sankey diagrams by adding gradients', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="sankey">
        <path stroke="url(#linearGradient-1)"/>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);
      expect(result).toContain('<defs>');
      expect(result).toContain('<linearGradient id="linearGradient-1"');
    });

    it('should render edgeLabels on top of edgePaths for visibility with opaque backgrounds', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
        <g class="root">
          <g class="edgePaths"><g class="edgePath">Edge</g></g>
          <g class="edgeLabels"><g class="edgeLabel">Label</g></g>
          <g class="nodes"><g class="node">Node</g></g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);

      // edgeLabels must appear AFTER edgePaths (so edgeLabels are rendered on top)
      const labelsIndex = result.indexOf('g class="edgeLabels"');
      const pathsIndex = result.indexOf('g class="edgePaths"');
      expect(labelsIndex).toBeGreaterThan(-1);
      expect(pathsIndex).toBeGreaterThan(-1);
      // In SVG, later elements are rendered on top
      expect(labelsIndex).toBeGreaterThan(pathsIndex);
    });

    it('should preserve <defs> and inline v13 arrowhead shapes', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
        <defs>
          <linearGradient id="grad1"><stop offset="0%" stop-color="#123456"/></linearGradient>
          <style>.node rect { fill: red; }</style>
        </defs>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M0 0 L10 10" fill="none"></path>
            <path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
        <g class="nodes"><g class="node default" data-id="A"><rect width="10" height="10"></rect><text>A</text></g></g>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);

      expect(result).toContain('id="grad1"');
      expect(result).toContain('fill: red');
      expect(result).toContain('class="marker"');
      expect(result).toContain('fill="var(--_ah)"');
    });

    it('should sync the sibling inline arrowhead to the primary edge stroke', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M0 0 L10 10" stroke="#123456" fill="none"></path>
            <path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
        <g class="nodes"><g class="node default" data-id="A"><rect width="10" height="10"></rect><text>A</text></g></g>
      </svg>`.replace(/>\s+</g, '><');

      const result = fixDiagramLabels(svgString);
      const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
      const marker = doc.querySelector('.edgePaths g.flowchart-link > path.marker');
      expect(marker).not.toBeNull();
      expect(marker!.getAttribute('fill')).toBe('#123456');
      // Filled marker keeps its stroke="none" contract (no added outline).
      expect(marker!.getAttribute('stroke')).toBe('none');
    });
  });

  describe('applyEdgeFontStyles', () => {
    it('should return unchanged SVG if no font styles', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="edgeLabels"><g><text>L1</text></g></g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const result = applyEdgeFontStyles(svgString, new Map());
      // It won't be EXACTLY identical because of final cleanup removing fill
      expect(result).toContain('fill="none"');
      expect(result).toContain('fill="var(--_ah)"');
    });

    it('should apply font-size to the correct edge label using positional fallback', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="edgeLabels">
          <g class="edgeLabel"><text>L1</text></g>
          <g class="edgeLabel"><text>L2</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_C_0" data-ast="e:A&gt;C">
            <path d="M 5 75 L 95 75" fill="none"></path>
            <path class="marker" d="M95,75 L87,71 L87,79 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const styles = new Map();
      styles.set(1, { fontSize: '20px' });

      const result = applyEdgeFontStyles(svgString, styles);
      expect(result).toContain('font-size="20px">L2');
      expect(result).not.toContain('font-size="20px">L1');
    });

    it('should apply font-weight to the correct edge label', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="edgeLabels">
          <g class="edgeLabel"><text>L1</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const styles = new Map();
      styles.set(0, { fontWeight: 'bold' });

      const result = applyEdgeFontStyles(svgString, styles);
      expect(result).toContain('font-weight="bold"');
    });

    it('should use geometric matching to map edges when parsedEdges is provided', () => {
      // SVG with edges in specific order
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node" id="A" transform="translate(0,0)"><rect width="10" height="10"/></g>
          <g class="node" id="B" transform="translate(100,0)"><rect width="10" height="10"/></g>
        </g>
        <g class="edgeLabels">
          <g class="edgeLabel"><text>Edge 1</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const parsedEdges = [{ source: 'A', target: 'B', label: 'Edge 1' }];
      const styles = new Map();
      styles.set(0, { stroke: '#ff0000' });

      const result = applyEdgeFontStyles(svgString, styles, parsedEdges);
      expect(result).toContain('stroke="#ff0000"');
    });

    it('should not apply styles to wrong labels when edges are reordered', () => {
      // Mock SVG where visual order (edgePaths) doesn't match logical order
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node" id="A" transform="translate(0,0)"><rect/></g>
          <g class="node" id="B" transform="translate(100,0)"><rect/></g>
          <g class="node" id="C" transform="translate(0,100)"><rect/></g>
        </g>
        <g class="edgeLabels">
          <g class="edgeLabel"><text>A-C</text></g>
          <g class="edgeLabel"><text>A-B</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_C_0" data-ast="e:A&gt;C">
            <path d="M 0 5 L 0 95" fill="none"></path>
            <path class="marker" d="M0,95 L-4,87 L4,87 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 0 L 95 0" fill="none"></path>
            <path class="marker" d="M95,0 L87,-4 L87,4 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const parsedEdges = [
        { source: 'A', target: 'B', label: 'A-B' }, // Index 0
        { source: 'A', target: 'C', label: 'A-C' }, // Index 1
      ];

      const styles = new Map();
      styles.set(0, { fontSize: '20px' }); // Style A-B

      const result = applyEdgeFontStyles(svgString, styles, parsedEdges);
      // Matching should find that SVG edge 1 (A-B) matches parsed edge 0
      expect(result).toContain('font-size="20px">A-B');
      expect(result).not.toContain('font-size="20px">A-C');
    });

    it('should use label text to disambiguate edges sharing a node', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node" id="A" transform="translate(0,0)"><rect/></g>
          <g class="node" id="B" transform="translate(100,0)"><rect/></g>
        </g>
        <g class="edgeLabels">
          <g class="edgeLabel"><text>Label X</text></g>
          <g class="edgeLabel"><text>Label Y</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_1" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const parsedEdges = [
        { source: 'A', target: 'B', label: 'Label X' }, // Index 0
        { source: 'A', target: 'B', label: 'Label Y' }, // Index 1
      ];

      const styles = new Map();
      styles.set(1, { stroke: '#00ff00' }); // Style Label Y

      const result = applyEdgeFontStyles(svgString, styles, parsedEdges);
      // Should match by text content even if geometry is identical
      const parser = new DOMParser();
      const doc = parser.parseFromString(result, 'image/svg+xml');
      const paths = doc.querySelectorAll('.edgePaths g.flowchart-link > path:not(.marker)');
      const labels = doc.querySelectorAll('.edgeLabel text');

      // Find path with green stroke
      let styledPathIdx = -1;
      paths.forEach((p, i) => {
        if (p.getAttribute('stroke') === '#00ff00') styledPathIdx = i;
      });

      expect(styledPathIdx).toBe(1);
      expect(labels[styledPathIdx].textContent).toBe('Label Y');
    });

    it('should enforce one-to-one mapping so no two SVG edges map to same parsed edge', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node" id="A" transform="translate(0,0)"><rect/></g>
          <g class="node" id="B" transform="translate(100,0)"><rect/></g>
        </g>
        <g class="edgeLabels">
          <g class="edgeLabel"><text>Same</text></g>
          <g class="edgeLabel"><text>Same</text></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_1" data-ast="e:A&gt;B">
            <path d="M 5 5 L 95 5" fill="none"></path>
            <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"></path>
          </g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const parsedEdges = [
        { source: 'A', target: 'B', label: 'Same' },
        { source: 'A', target: 'B', label: 'Same' },
      ];

      const styles = new Map();
      styles.set(0, { stroke: '#ff0000' });
      styles.set(1, { stroke: '#0000ff' });

      const result = applyEdgeFontStyles(svgString, styles, parsedEdges);
      expect(result).toContain('stroke="#ff0000"');
      expect(result).toContain('stroke="#0000ff"');
    });
  });

  describe('applyNodeFontStyles', () => {
    it('should apply styles to nodes by ID', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="node" id="node-A-1"><text>A</text></g>
        <g class="node" id="node-B-2"><text>B</text></g>
      </svg>`.replace(/>\s+</g, '><');

      const styles = new Map();
      styles.set('node-A-1', { fontSize: '20px', fontWeight: 'bold', color: '#ff0000' });

      const result = applyNodeFontStyles(svgString, styles);
      expect(result).toContain('font-size="20px"');
      expect(result).toContain('font-weight="bold"');
      expect(result).toContain('fill="#ff0000"');
      expect(result).toContain('>A<');
      expect(result).not.toContain('font-size="20px">B');
    });

    it('should support simple ID matching for flowchart nodes', () => {
      // Mermaid often generates IDs like "flowchart-A-123"
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="node" id="my-flowchart-A-123"><text>A</text></g>
      </svg>`.replace(/>\s+</g, '><');

      const styles = new Map();
      styles.set('A', { fontSize: '20px' });

      const result = applyNodeFontStyles(svgString, styles);
      expect(result).toContain('font-size="20px"');
    });

    it('should style foreignObject content for Mermaid 11+', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="node" id="A">
          <foreignObject>
            <div style="color: black;">A Label</div>
          </foreignObject>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const styles = new Map();
      styles.set('A', { color: '#00ff00' });

      const result = applyNodeFontStyles(svgString, styles);
      expect(result).toContain('color: rgb(0, 255, 0)'); // JSDOM might convert hex to rgb in style
    });
  });

  describe('v13 edge groups with foreignObject labels, comma paths and wide nodes', () => {
    it('maps linkStyle 0 to labeled edge 0 (not stolen by later unlabeled edges) on htmlLabels + comma paths + wide nodes', () => {
      const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
        <g class="nodes">
          <g class="node default" data-id="DIST1" data-ast="n:DIST1" transform="translate(500,100)"><rect x="-100" y="-20" width="200" height="40"/></g>
          <g class="node default" data-id="RMS1" data-ast="n:RMS1" transform="translate(100,300)"><rect x="-40" y="-20" width="80" height="40"/></g>
          <g class="node default" data-id="FMON" data-ast="n:FMON" transform="translate(800,100)"><rect x="-40" y="-20" width="80" height="40"/></g>
          <g class="node default" data-id="FW" data-ast="n:FW" transform="translate(800,300)"><rect x="-40" y="-20" width="80" height="40"/></g>
        </g>
        <g class="edgePaths">
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_DIST1_RMS1_0" data-ast="e:DIST1&gt;RMS1">
            <path d="M400,100L100,280" fill="none" style="stroke:#bbbbbb"/>
            <path class="marker" d="M100,280 L108,272 L112,284 Z" fill="var(--_ah)" stroke="none"/>
          </g>
          <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_FMON_FW_0" data-ast="e:FMON&gt;FW">
            <path d="M800,120L800,280" fill="none" style="stroke:#bbbbbb"/>
            <path class="marker" d="M800,280 L792,272 L808,272 Z" fill="var(--_ah)" stroke="none"/>
          </g>
        </g>
        <g class="edgeLabels">
          <g class="edgeLabel" data-id="L_DIST1_RMS1_0"><foreignObject width="100" height="24"><div xmlns="http://www.w3.org/1999/xhtml" class="labelBkg"><span><p>D01 : 44 / RMS_01 : 25</p></span></div></foreignObject></g>
          <g class="edgeLabel" data-id="L_FMON_FW_0"><foreignObject width="0" height="0"><div xmlns="http://www.w3.org/1999/xhtml" class="labelBkg"><span></span></div></foreignObject></g>
        </g>
      </svg>`.replace(/>\s+</g, '><');

      const parsedEdges = [
        { source: 'DIST1', target: 'RMS1', label: '"D01 : 44 / RMS_01 : 25"' },
        { source: 'FMON', target: 'FW', label: '' },
      ];
      const styles = new Map<
        number | 'default',
        { stroke?: string; color?: string; strokeWidth?: string }
      >([
        ['default', { stroke: '#bbbbbb', color: '#dddddd', strokeWidth: '1px' }],
        [0, { stroke: '#959595', color: '#c99732', strokeWidth: '1.8px' }],
      ]);

      const result = applyEdgeFontStyles(svgString, styles, parsedEdges);
      const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
      const paths = doc.querySelectorAll('.edgePaths g.flowchart-link > path:not(.marker)');
      const markers = doc.querySelectorAll('.edgePaths g.flowchart-link > path.marker');
      expect(paths.length).toBe(2);
      expect(markers.length).toBe(2);
      expect(paths[0].getAttribute('stroke')).toBe('#959595');
      expect(paths[0].getAttribute('stroke-width')).toBe('1.8px');
      expect(markers[0].getAttribute('fill')).toBe('#959595');
      expect(markers[0].getAttribute('stroke')).toBe('none');
      expect(paths[1].getAttribute('stroke')).toBe('#bbbbbb');
      expect(markers[1].getAttribute('fill')).toBe('#bbbbbb');
      expect(markers[1].getAttribute('stroke')).toBe('none');

      // Final cleanup must insert a semicolon before fill: none !important
      expect(paths[1].getAttribute('style')).toContain('; fill: none !important;');

      // Label text color must follow linkStyle color on foreignObject spans
      const firstLabelSpan = doc.querySelectorAll('.edgeLabel span')[0] as HTMLElement;
      expect(firstLabelSpan.style.color).toBe('rgb(201, 151, 50)');

      // Idempotency: running twice keeps the same inline arrowhead colors
      const second = applyEdgeFontStyles(result, styles, parsedEdges);
      const doc2 = new DOMParser().parseFromString(second, 'image/svg+xml');
      const markers2 = doc2.querySelectorAll('.edgePaths g.flowchart-link > path.marker');
      expect(markers2[0].getAttribute('fill')).toBe('#959595');
      expect(markers2[0].getAttribute('stroke')).toBe('none');
    });
  });
});

// ===== 39-04 (ICON-03, UI-SPEC Surface 4, preserved invariant): the
// label-fix loop must cover mermaid 12.3's special-shape groups exactly like
// rect nodes — no skip, no double-process. Measured live DOM (39-04 probe):
// img/icon nodes emit <g class="image-shape default"> / <g class="icon-shape
// default"> carrying NO `node` class, so the plain .node query skipped them;
// the widened query also stays single-visit (querySelectorAll dedupes
// elements matching several alternatives).
// DEFERRED TO PHASE 55 (tracked gap, Phase 52 WR-04): v13 media labels render
// as <image> with no .image-shape group, so this 39-04 special-shape label
// parity suite stays skipped until Phase 55 re-bases it on the v13 group and
// label selectors and removes the skip. Tracked in 52-VALIDATION.md and
// tests/goldens/README.md. Do not weaken the assertions meanwhile.
describe.skip('39-04 special-shape label parity', () => {
  /** One rect + one image-shape + one icon-shape node, SVG-text labels (the
   * htmlLabels:false form the loop actually transforms). */
  const MEDIA_FIXTURE = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
    <g class="node default" id="flowchart-A-1">
      <rect width="100" height="50" x="0" y="0"/>
      <g class="label" transform="translate(10, 10)"><text><tspan>Rect</tspan></text></g>
    </g>
    <g class="image-shape default" id="flowchart-I-2">
      <rect width="100" height="50" x="0" y="0"/>
      <image />
      <g class="label" transform="translate(12, 14)"><text><tspan>Photo</tspan></text></g>
    </g>
    <g class="icon-shape default" id="flowchart-N-3">
      <rect width="100" height="50" x="0" y="0"/>
      <path />
      <g class="label" transform="translate(14, 16)"><text><tspan>IconNode</tspan></text></g>
    </g>
  </svg>`.replace(/>\s+</g, '><');

  it('the label-fix loop transforms .image-shape and .icon-shape labels exactly like the rect node', () => {
    const result = fixDiagramLabels(MEDIA_FIXTURE);

    // The rect node keeps its pre-existing transform...
    expect(result).toContain('text-anchor="middle"');
    // ...and the special-shape label groups lost their offsets the same way
    // (the loop entered them — no skip).
    expect(result).not.toContain('transform="translate(10, 10)"');
    expect(result).not.toContain('transform="translate(12, 14)"');
    expect(result).not.toContain('transform="translate(14, 16)"');
    // All three label texts survive.
    expect(result).toContain('Rect');
    expect(result).toContain('Photo');
    expect(result).toContain('IconNode');
    // The special-shape groups themselves survive (no structural damage).
    expect(result).toContain('image-shape');
    expect(result).toContain('icon-shape');
  });

  it('no double-process: a second run is attribute-stable on the mixed fixture', () => {
    const once = fixDiagramLabels(MEDIA_FIXTURE);
    const twice = fixDiagramLabels(once);
    expect(twice).toBe(once);
  });

  it('the widened query enumerates each special-shape group exactly once', () => {
    const doc = new DOMParser().parseFromString(MEDIA_FIXTURE, 'image/svg+xml');
    const groups = doc.querySelectorAll('.node, .icon-shape, .image-shape');
    // 3 nodes — querySelectorAll dedupes, and the measured classes are
    // disjoint from `node`, so no element can be visited twice.
    expect(groups).toHaveLength(3);
    const ids = Array.from(groups).map(g => g.id);
    expect(ids).toEqual(['flowchart-A-1', 'flowchart-I-2', 'flowchart-N-3']);
  });

  it('live render oracle: a data-URI img node enumerates under the production selector form and label-fixes without skipping', async () => {
    // The 39-01 oracle fixture idiom (decode polyfill lives in the global
    // vitest setup). This pins the selector against what mermaid 12.3
    // ACTUALLY emits — never an assumed group form.
    const proto = (globalThis as unknown as { SVGElement?: { prototype: Record<string, unknown> } })
      .SVGElement?.prototype;
    if (proto && typeof proto.getComputedTextLength !== 'function') {
      proto.getComputedTextLength = function getComputedTextLength(this: SVGElement): number {
        return (this.textContent ?? '').length * 8;
      };
    }
    const { initMermaid } = await import('@/lib/mermaid/core');
    initMermaid('light');
    const { renderDiagram } = await import('@/lib/mermaid/core');
    const { parseDiagram } = await import('@/lib/mermaid/codeUtils');
    const { postProcessDiagramSvg } = await import('../svgPostProcessing');

    const TINY_PNG_URI =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const SRC = `flowchart TD\nA@{ img: "${TINY_PNG_URI}", label: "Photo", constraint: "on" }`;
    let host: HTMLElement | null = null;
    try {
      const { svg, error } = await renderDiagram(SRC, 'p39_04_postproc_oracle');
      expect(error).toBeNull();
      expect(svg).not.toBe('');

      // The production selector form (identical to both canvas sites) finds
      // the img group, and the unchanged id regex extracts the node id.
      host = document.createElement('div');
      host.innerHTML = svg;
      document.body.appendChild(host);
      const svgEl = host.querySelector('svg');
      expect(svgEl).not.toBeNull();
      const groups = svgEl!.querySelectorAll('g.node, g.nodeLabel, g.icon-shape, g.image-shape');
      expect(groups).toHaveLength(1);
      const idMatch = groups[0].id.match(/flowchart-([A-Za-z0-9_-]+)-\d+$/);
      expect(idMatch?.[1]).toBe('A');

      // The label-fix pipeline runs the img group through fixNodeLabels
      // without skipping it: the group and its label content survive.
      const parsed = parseDiagram(SRC);
      const processed = postProcessDiagramSvg(svg, parsed);
      expect(processed).toContain('image-shape');
      const pDoc = new DOMParser().parseFromString(processed, 'image/svg+xml');
      const pGroup = pDoc.querySelector('.image-shape');
      expect(pGroup?.id).toBe(groups[0].id);
      expect(pGroup?.querySelector('span, div, p, text')?.textContent).toContain('Photo');
    } finally {
      host?.remove();
      document.getElementById('p39_04_postproc_oracle')?.remove();
      document.getElementById('dp39_04_postproc_oracle')?.remove();
    }
  });
});

// ===== 40-03 EDGE-04 (UI-SPEC Surface 7 item 3): the z-order re-append block
// keeps g.edge-step-badges LAST — above node groups, edge paths, and edge
// labels. Mermaid appends the badges layer to the flowchart root as a sibling
// of the edge groups (research-verified dist contract), so without the
// extension the block's re-appends strand the badges beneath the layers it
// manages. The E8 error row rides the same fixture: a missing badges layer
// renders nothing — no crash surface, no new container.
describe('badges z-order (40-03 EDGE-04 Surface 7 backstop)', () => {
  /** Adversarial v13 DOM order: badges FIRST and layers shuffled, so the
   * re-append must actively move every layer to clusters, nodes, edgePaths,
   * edgeLabels, g.edge-step-badges LAST. */
  const BADGES_FIRST_FIXTURE =
    `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart" data-mermaid-version="13.0.0">
    <g class="edge-step-badges"><g class="edge-step-badge" data-step="1">1</g></g>
    <g class="edgeLabels"><g class="edgeLabel" data-id="L_A_B_0"><text>label</text></g></g>
    <g class="edgePaths"><g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B"><path d="M0,0L10,10" fill="none"/><path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"/></g></g>
    <g class="nodes"><g class="node default" data-id="A" data-ast="n:A"><rect width="10" height="10"/><text>A</text></g></g>
    <g class="clusters"><g class="cluster" data-id="S1" data-ast="s:S1"><rect width="20" height="20"/></g></g>
  </svg>`.replace(/>\s+</g, '><');

  const NO_BADGES_FIXTURE =
    `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart" data-mermaid-version="13.0.0">
    <g class="edgeLabels"><g class="edgeLabel" data-id="L_A_B_0"><text>label</text></g></g>
    <g class="edgePaths"><g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B"><path d="M0,0L10,10" fill="none"/><path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"/></g></g>
    <g class="nodes"><g class="node default" data-id="A" data-ast="n:A"><rect width="10" height="10"/><text>A</text></g></g>
  </svg>`.replace(/>\s+</g, '><');

  it('the root child order is clusters, nodes, edgePaths, edgeLabels, g.edge-step-badges LAST', () => {
    const result = fixDiagramLabels(BADGES_FIRST_FIXTURE);
    const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
    const root = doc.querySelector('svg');
    expect(root).not.toBeNull();
    const order = Array.from(root!.children).map(el => el.getAttribute('class'));
    expect(order).toEqual(['clusters', 'nodes', 'edgePaths', 'edgeLabels', 'edge-step-badges']);
    // The badges layer survives verbatim — content is never touched.
    expect(doc.querySelector('g.edge-step-badge')?.textContent).toBe('1');
  });

  it('a fixture with no badges layer processes unchanged (no error, no new container)', () => {
    const result = fixDiagramLabels(NO_BADGES_FIXTURE);
    const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
    // The absent layer renders nothing: no badges container is fabricated.
    expect(doc.querySelector('g.edge-step-badges')).toBeNull();
    // The block's original consumers still applied (re-append ran).
    const order = Array.from(doc.querySelector('svg')!.children).map(el =>
      el.getAttribute('class')
    );
    expect(order).toEqual(['nodes', 'edgePaths', 'edgeLabels']);
  });
});

describe('v13 node labels, font resolution and multi-line tspans', () => {
  it('resolves the root --_ff chain and font-family attribute to a literal stack', () => {
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" style="--_ff:var(--mermaid-fontFamily,Arimo, Arial, sans-serif);--_fs:var(--mermaid-fontSize,14px);" font-family="var(--_ff)" font-size="var(--_fs)"><g class="nodes"><g class="node default" data-id="A"><rect width="10" height="10"/><text>A</text></g></g></svg>`,
      'image/svg+xml'
    );
    expect(resolveSvgFontFamily(doc.querySelector('svg')!)).toBe('Arimo, Arial, sans-serif');
  });

  it('keeps positioned multi-line tspan y coordinates after fixDiagramLabels', () => {
    const svgString =
      `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart" data-mermaid-version="13.0.0">` +
      `<g class="nodes"><g class="node default" data-id="A" data-ast="n:A" transform="translate(96.05,28.05)">` +
      `<rect x="-50" y="-38.4" width="100" height="76.8"/>` +
      `<text text-anchor="middle"><tspan x="0" y="-3.92">Line1</tspan><tspan x="0" y="14.48">Line2</tspan></text>` +
      `</g></g></svg>`;
    const result = fixDiagramLabels(svgString);
    const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
    const tspans = Array.from(doc.querySelectorAll('.node text tspan'));
    expect(tspans).toHaveLength(2);
    expect(tspans[0].getAttribute('y')).toBe('-3.92');
    expect(tspans[1].getAttribute('y')).toBe('14.48');
    // Absolute tspan y values keep their alphabetic-baseline meaning: the parent
    // must not gain dominant-baseline="central" (which would shift the block).
    const text = doc.querySelector('.node text');
    expect(text?.getAttribute('dominant-baseline')).toBeNull();
  });

  it('keeps real mermaid 13 multi-line node labels off dominant-baseline="central"', async () => {
    const { initMermaid, renderDiagram } = await import('@/lib/mermaid/core');
    initMermaid('light', 'base', null);
    const id = 'p52_wr02_multiline';
    const { svg, error } = await renderDiagram(
      'flowchart TD\n  A["Line1<br/>Line2<br/>Line3"]',
      id
    );
    try {
      if (error && !error.includes('getBBox')) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      const sourceDoc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const sourceYs = Array.from(
        sourceDoc.querySelectorAll('g.node[data-id="A"] text tspan')
      ).map(t => t.getAttribute('y'));
      expect(sourceYs).toHaveLength(3);

      const doc = new DOMParser().parseFromString(fixDiagramLabels(svg), 'image/svg+xml');
      const text = doc.querySelector('g.node[data-id="A"] text');
      expect(text?.getAttribute('dominant-baseline')).toBeNull();
      expect(Array.from(text?.querySelectorAll('tspan') ?? []).map(t => t.getAttribute('y'))).toEqual(
        sourceYs
      );
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('centers a v13 node label that has no g.label wrapper', () => {
    const svgString =
      `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart" data-mermaid-version="13.0.0">` +
      `<g class="nodes"><g class="node default" data-id="A" data-ast="n:A" transform="translate(108,91.4)">` +
      `<rect x="-50" y="-25" width="100" height="50"/>` +
      `<text x="0" y="5.28" text-anchor="middle">Start</text>` +
      `</g></g></svg>`;
    const result = fixDiagramLabels(svgString);
    const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
    const text = doc.querySelector('.node text');
    expect(text).not.toBeNull();
    expect(text!.getAttribute('text-anchor')).toBe('middle');
    expect(text!.getAttribute('dominant-baseline')).toBe('central');
    expect(text!.getAttribute('x')).toBe('0');
    expect(text!.getAttribute('y')).toBeNull();
  });
});

// ===== 40-03 EDGE-03/04 (UI-SPEC Surface 7, source-pin pattern from 40-02):
// byte-level source pins over the file text — NOT DOM probes.
// 1. No edge-path selector of the shape `.edgePaths path` WITHOUT the
//    flowchart-link class, EXCEPT the documented cross-family marker-color
//    sync (the :487 selector that must also cover sequence message lines —
//    the 40-02 refinement of this same contract; the step-decoration hazard
//    it fences only exists for edge IDENTITY/selection selectors).
// 2. `.edge-step-highlight` appears nowhere as a re-styling target — the app
//    never restyles step decorations (mermaid owns placement, pointer-events,
//    and reduced-motion).
describe('selector-scope source pins (40-03 Surface 7)', () => {
  const SOURCE = readFileSync('src/utils/svgPostProcessing.ts', 'utf8');

  it('routes flowchart edge selection through collectFlowchartEdgePaths (no bare .edgePaths path selectors)', () => {
    const re = /\.edgePaths\s+path/g;
    expect(SOURCE.match(re)).toBeNull();
    // Positive control: the shared v13 collector is the edge-selection entry point.
    expect(SOURCE).toContain('collectFlowchartEdgePaths');
    expect(SOURCE).toContain('messageLine0');
  });

  it('zero .edge-step-highlight style writes (the app never restyles step decorations)', () => {
    expect(SOURCE).not.toContain('edge-step-highlight');
    expect(SOURCE).not.toContain('edge-step-dot');
  });

  it('FIX-06 covers .icon-shape and .image-shape nodes in node font styling and geometric edge matching', () => {
    const svgString = `<svg xmlns="http://www.w3.org/2000/svg">
      <g class="nodes">
        <g class="icon-shape" id="flowchart-ICON1-0" transform="translate(0,0)"><text>Cloud</text></g>
        <g class="image-shape" id="flowchart-IMG1-1" transform="translate(100,0)"><text>Photo</text></g>
      </g>
      <g class="edgeLabels"><g class="edgeLabel"><text>Link</text></g></g>
      <g class="edgePaths">
        <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_ICON1_IMG1_0" data-ast="e:ICON1&gt;IMG1">
          <path d="M 5 5 L 95 5" fill="none"/>
          <path class="marker" d="M95,5 L87,1 L87,9 Z" fill="var(--_ah)" stroke="none"/>
        </g>
      </g>
    </svg>`.replace(/>\s+</g, '><');

    const nodeStyles = new Map([
      ['ICON1', { fontSize: '22px' }],
      ['IMG1', { fontWeight: 'bold' }],
    ]);
    const styledNodes = applyNodeFontStyles(svgString, nodeStyles);
    expect(styledNodes).toContain('font-size: 22px');
    expect(styledNodes).toContain('font-weight: bold');

    const edgeStyles = new Map([[0, { stroke: '#00aaff' }]]);
    const styledEdges = applyEdgeFontStyles(svgString, edgeStyles, [
      { source: 'ICON1', target: 'IMG1', label: 'Link' },
    ]);
    expect(styledEdges).toContain('stroke="#00aaff"');
  });
});

// ===== 52 WR-04: the deferred 39-04 suite names its owner (Phase 55).
// Scoped to the rationale block right above describe.skip.
describe('Phase 55 ownership pin — deferred 39-04 suite (52 WR-04)', () => {
  it('the 39-04 skip rationale names Phase 55 and the v13 <image> difference', () => {
    const src = readFileSync(resolve(__dirname, 'svgPostProcessing.test.ts'), 'utf8').replace(
      /\r\n/g,
      '\n'
    );
    const pos = src.indexOf("describe.skip('39-04 special-shape label parity'");
    expect(pos).toBeGreaterThan(0);
    const blockStart = src.lastIndexOf('\n\n', pos);
    const rationale = src.slice(blockStart + 2, pos);
    expect(rationale).toContain('Phase 55');
    expect(rationale).toContain('WR-04');
    expect(rationale).toContain('<image>');
    expect(rationale).toContain('tracked gap');
  });
});
