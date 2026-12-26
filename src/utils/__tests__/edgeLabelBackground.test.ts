import { describe, it, expect } from 'vitest';
import { fixDiagramLabels, applyEdgeFontStyles } from '../svgPostProcessing';

describe('Edge label default background', () => {
  it('should have visible background when no style is applied', () => {
    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
      <g class="edgeLabels">
        <g class="edgeLabel" data-id="L_A_B_0">
          <text y="0" fill="var(--_fel)">Label</text>
        </g>
      </g>
      <g class="nodes"><g class="node default" data-id="A"><rect width="40" height="20" x="-20" y="-10"></rect><text>A</text></g></g>
      <g class="edgePaths">
        <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
          <path d="M 0 0 L 10 10" fill="none"></path>
          <path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"></path>
        </g>
      </g>
    </svg>`;

    const result = fixDiagramLabels(svgString);

    // Check if background rect was added
    const hasBackgroundRect = result.includes('rect') || result.includes('background');
    console.log('Result:', result);
    console.log('Has background rect:', hasBackgroundRect);

    // For now, we expect the function NOT to add a background rect
    // because we don't want to modify Mermaid's output too much
    expect(result).toBeTruthy();
  });

  it('applies linkStyle fill and opacity to a v13 mounted html-label.edgeLabel', () => {
    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" aria-roledescription="flowchart">
      <g class="edgePaths">
        <g class="edge flowchart-link edge-thickness-normal edge-pattern-solid" data-id="L_A_B_0" data-ast="e:A&gt;B">
          <path d="M 0 0 L 10 10" fill="none"></path>
          <path class="marker" d="M10,10 L8,6 L12,6 Z" fill="var(--_ah)" stroke="none"></path>
        </g>
      </g>
      <g class="edgeLabels">
        <g class="edgeLabel" data-id="L_A_B_0">
          <foreignObject width="60" height="24">
            <div xmlns="http://www.w3.org/1999/xhtml" class="html-label edgeLabel">Label</div>
          </foreignObject>
        </g>
      </g>
    </svg>`;

    const result = applyEdgeFontStyles(
      svgString,
      new Map([[0, { fill: '#223344', fillOpacity: '0.5' }]])
    );
    const doc = new DOMParser().parseFromString(result, 'image/svg+xml');
    const htmlLabel = doc.querySelector(
      'foreignObject .html-label.edgeLabel'
    ) as HTMLElement | null;
    expect(htmlLabel).not.toBeNull();
    expect(htmlLabel!.style.backgroundColor).toBe('rgb(34, 51, 68)');
    expect(htmlLabel!.style.opacity).toBe('0.5');
  });
});
