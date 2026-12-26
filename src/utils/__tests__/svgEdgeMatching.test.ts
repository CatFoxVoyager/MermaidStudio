import { describe, it, expect } from 'vitest';
import {
  buildSvgToParsedEdgeMap,
  collectFlowchartEdgePaths,
  extractSvgEdgeLabels,
  isCollapsedSubgraphGroup,
  resolveEdgeArrowheads,
} from '../svgEdgeMatching';
import { applyEdgeFontStyles } from '../svgPostProcessing';

/**
 * Mermaid 13 emits a g.edgeLabel[data-id] only for edges that carry a label
 * (sparse labels). Matching must be by data-id identity; positional fallback
 * stays legacy-only.
 */
const MIXED_LABEL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" data-mermaid-version="13.0.0">
  <g class="edgePaths">
    <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0">
      <path d="M10,50 C40,50 60,50 90,50" fill="none"></path>
      <path class="marker" d="M90,50 L82,46 L82,54 Z" fill="var(--_ah)" stroke="none"></path>
    </g>
    <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_B_C_0">
      <path d="M110,50 C140,50 160,50 190,50" fill="none"></path>
      <path class="marker" d="M190,50 L182,46 L182,54 Z" fill="var(--_ah)" stroke="none"></path>
    </g>
    <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_C_D_0">
      <path d="M210,50 C240,50 260,50 290,50" fill="none"></path>
      <path class="marker" d="M290,50 L282,46 L282,54 Z" fill="var(--_ah)" stroke="none"></path>
    </g>
  </g>
  <g class="edgeLabels">
    <g class="edgeLabel" data-id="L_B_C_0">
      <rect class="background" fill="var(--_feb)"></rect>
      <text fill="var(--_fel)">mid</text>
    </g>
  </g>
</svg>`;

const PARSED_EDGES = [
  { source: 'A', target: 'B', label: '' },
  { source: 'B', target: 'C', label: 'mid' },
  { source: 'C', target: 'D', label: '' },
];

function parseSvg(svg: string): Element {
  return new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('svg')!;
}

describe('v13 sparse edge labels (52 CR-02)', () => {
  it('extracts null for unlabelled edges instead of reusing the first label', () => {
    const svg = parseSvg(MIXED_LABEL_SVG);
    const paths = collectFlowchartEdgePaths(svg);
    expect(paths).toHaveLength(3);
    expect(extractSvgEdgeLabels(svg, paths)).toEqual([null, 'mid', null]);
  });

  it('maps svg edges to parsed edges by identity on mixed labelled/unlabelled flowcharts', () => {
    const svg = parseSvg(MIXED_LABEL_SVG);
    const map = buildSvgToParsedEdgeMap(svg, PARSED_EDGES);
    expect(Array.from(map.entries())).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  it('keeps the positional fallback for legacy label containers without data-id', () => {
    const legacySvg = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg">
      <g class="edgePaths">
        <g class="edge flowchart-link"><path d="M0,0 L10,0"></path></g>
        <g class="edge flowchart-link"><path d="M20,0 L30,0"></path></g>
      </g>
      <g class="edgeLabels">
        <g class="edgeLabel"><text>one</text></g>
        <g class="edgeLabel"><text>two</text></g>
      </g>
    </svg>`);
    expect(extractSvgEdgeLabels(legacySvg, collectFlowchartEdgePaths(legacySvg))).toEqual([
      'one',
      'two',
    ]);
  });

  it('styles the label only for the edge that owns it in a mixed flowchart', () => {
    const own = parseSvg(
      applyEdgeFontStyles(
        MIXED_LABEL_SVG,
        new Map([[1, { fill: '#123456', color: '#654321' }]]),
        PARSED_EDGES
      )
    ).querySelector('g.edgeLabel[data-id="L_B_C_0"]');
    const ownRects = Array.from(own?.querySelectorAll('rect') ?? []).map(r =>
      r.getAttribute('fill')
    );
    expect(ownRects).toContain('#123456');
    expect(own?.querySelector('text')?.getAttribute('fill')).toBe('#654321');

    // Styling an unlabelled edge must not fall back to the only label present.
    const other = parseSvg(
      applyEdgeFontStyles(
        MIXED_LABEL_SVG,
        new Map([[0, { fill: '#abcdef', color: '#fedcba' }]]),
        PARSED_EDGES
      )
    ).querySelector('g.edgeLabel[data-id="L_B_C_0"]');
    const otherRects = Array.from(other?.querySelectorAll('rect') ?? []).map(r =>
      r.getAttribute('fill')
    );
    expect(otherRects).not.toContain('#abcdef');
    expect(other?.querySelector('text')?.getAttribute('fill')).toBe('var(--_fel)');
  });
});

describe('v13 inline arrowhead paint semantics (52 WR-01)', () => {
  const ARROWHEAD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" data-mermaid-version="13.0.0">
    <g class="edgePaths">
      <g class="edge flowchart-link" data-id="L_A_B_0">
        <path d="M10,50 L90,50" fill="none" stroke="#000000"></path>
        <path class="marker" d="M90,50 L82,46 L82,54 Z" fill="var(--_ah)" stroke="none"></path>
        <path class="marker" d="M10,50 L18,46 L18,54 Z" fill="var(--_ah)" stroke="none"></path>
      </g>
      <g class="edge flowchart-link" data-id="L_A_C_0">
        <path d="M10,70 L90,70" fill="none" stroke="#000000"></path>
        <circle class="marker" r="4" fill="var(--_ah)" stroke="none"></circle>
      </g>
      <g class="edge flowchart-link" data-id="L_A_D_0">
        <path d="M10,90 L90,90" fill="none" stroke="#000000"></path>
        <path class="marker" d="M90,90 L82,86 L82,94 Z" stroke="var(--_ah)"></path>
      </g>
    </g>
  </svg>`;

  it('resolves every marker of an edge, including bidirectional siblings', () => {
    const svg = parseSvg(ARROWHEAD_SVG);
    const groups = Array.from(svg.querySelectorAll('g.flowchart-link'));
    expect(resolveEdgeArrowheads(groups[0])).toHaveLength(2);
    expect(resolveEdgeArrowheads(groups[1])).toHaveLength(1);
    expect(resolveEdgeArrowheads(groups[2])).toHaveLength(1);
    // Sequence-style sibling arrowheads off the message line.
    const seq = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg">
      <g><line class="messageLine0"></line><polygon class="arrowhead"></polygon></g>
    </svg>`);
    expect(resolveEdgeArrowheads(seq.querySelector('line'))).toHaveLength(1);
  });

  it('syncs every marker while preserving fill-only and stroke-only contracts', () => {
    const result = parseSvg(
      applyEdgeFontStyles(ARROWHEAD_SVG, new Map([['default', { stroke: '#ff0000' }]]))
    );
    const [bidirectional, circleEdge, crossEdge] = Array.from(
      result.querySelectorAll('g.flowchart-link')
    );
    const bidirectionalMarkers = Array.from(bidirectional.querySelectorAll('.marker'));
    expect(bidirectionalMarkers).toHaveLength(2);
    for (const marker of bidirectionalMarkers) {
      expect(marker.getAttribute('fill')).toBe('#ff0000');
      expect(marker.getAttribute('stroke')).toBe('none');
    }
    const circle = circleEdge.querySelector('circle.marker');
    expect(circle?.getAttribute('fill')).toBe('#ff0000');
    expect(circle?.getAttribute('stroke')).toBe('none');
    const cross = crossEdge.querySelector('path.marker');
    expect(cross?.getAttribute('fill')).toBeNull();
    expect(cross?.getAttribute('stroke')).toBe('#ff0000');
  });
});

describe('isCollapsedSubgraphGroup (v12 + v13 collapsed subgraph markers)', () => {
  const groupOf = (markup: string): Element => {
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,
      'image/svg+xml'
    );
    return doc.querySelector('svg > g')!;
  };

  it('recognizes the v13 `collapsed` token on g.node.cluster', () => {
    expect(
      isCollapsedSubgraphGroup(
        groupOf(
          '<g class="node cluster collapsed" data-id="sg1"><rect/><path class="collapsed-separator"/><g class="collapsed-indicator"/></g>'
        )
      )
    ).toBe(true);
  });

  it('keeps the v12 group and v12.3 child-rect markers', () => {
    expect(
      isCollapsedSubgraphGroup(groupOf('<g class="node default collapsed-group"><rect/></g>'))
    ).toBe(true);
    expect(
      isCollapsedSubgraphGroup(groupOf('<g class="node"><rect class="basic collapsed-group"/></g>'))
    ).toBe(true);
  });

  it('does not treat a regular node holding only separator/indicator classes as collapsed', () => {
    expect(
      isCollapsedSubgraphGroup(
        groupOf(
          '<g class="node default"><rect class="collapsed-separator"/><g class="collapsed-indicator"/></g>'
        )
      )
    ).toBe(false);
  });
});
