import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AdvancedStylePanel } from '../AdvancedStylePanel';

// Mock i18n (the panel-test idiom — EdgeStylePanel.test.tsx): a key map over
// only the labels these tests assert; everything else falls back to the key
// itself, and string second args (defaultValue) pass through.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallbackOrOpts?: unknown) => {
      const opts =
        typeof fallbackOrOpts === 'object' && fallbackOrOpts !== null
          ? (fallbackOrOpts as Record<string, unknown>)
          : undefined;
      if (key === 'advancedStyle.themeDefault' && opts?.theme) {
        return `Default (${String(opts.theme)})`;
      }
      const map: Record<string, string> = {
        // The 13 curve pill labels (40-01 key table, EN copy).
        'advancedStyle.curveSmooth': 'Smooth',
        'advancedStyle.curveBumpX': 'Bump X',
        'advancedStyle.curveBumpY': 'Bump Y',
        'advancedStyle.curveCardinal': 'Cardinal',
        'advancedStyle.curveCatmullRom': 'Catmull-Rom',
        'advancedStyle.curveStraight': 'Straight',
        'advancedStyle.curveMonotoneX': 'Monotone X',
        'advancedStyle.curveMonotoneY': 'Monotone Y',
        'advancedStyle.curveNatural': 'Natural',
        'advancedStyle.curveStep': 'Step',
        'advancedStyle.curveStepAfter': 'Step After',
        'advancedStyle.curveStepBefore': 'Step Before',
        'advancedStyle.curveRounded': 'Rounded',
        // The two new EDGE-04 rows.
        'advancedStyle.stepDuration': 'Step duration',
        'advancedStyle.markdownAutoWrap': 'Markdown auto-wrap',
        // Swimlane DIAG-03 controls.
        'advancedStyle.swimlaneLineHops': 'Line hops',
        'advancedStyle.swimlaneLineHopsArc': 'Arc',
        'advancedStyle.swimlaneLineHopsGap': 'Gap',
        'advancedStyle.swimlaneLineHopsOff': 'Off',
        'advancedStyle.swimlaneAutoOrder': 'Auto-order lanes',
        // Phase 44/51 THM-02/03/04 controls (v13 copy).
        'advancedStyle.fontFamily': 'Font Family',
        'advancedStyle.fontFamilyThemeDefault': 'Theme default',
        'advancedStyle.designTheme': 'Design Theme',
        'advancedStyle.themeDefault': 'Default ({{theme}})',
        'advancedStyle.themeCustomVars': 'Custom (themeVariables)',
        'advancedStyle.look': 'Visual Look',
        'advancedStyle.lookHandDrawn': 'Hand-Drawn',
        'advancedStyle.handDrawnSeed': 'Hand-Drawn Seed',
        'advancedStyle.useRecursiveFont': 'Use Recursive font',
        'advancedStyle.wardleyHandDrawnUnsupported': 'Mermaid Wardley maps do not support the Hand-Drawn look.',
        'advancedStyle.useGradient': 'Gradients',
        'advancedStyle.stepNumbers': 'Show step numbers',
        'advancedStyle.themeCSS': 'Custom CSS',
        'advancedStyle.themeCSSPlaceholder': ':root { --mermaid-primaryColor: #2563eb; }\n.node rect { rx: 8px; }',
        // Phase 53 53-06 grid options block.
        'advancedStyle.gridOptions': 'Grid options',
        'advancedStyle.gridColumns': 'Columns',
        'advancedStyle.gridColumnsAuto': 'Auto',
        'advancedStyle.gridRowGap': 'Row gap',
        'advancedStyle.gridColumnGap': 'Column gap',
        'advancedStyle.gridCellGap': 'Cell gap',
        'advancedStyle.gridHorizontalAlign': 'Horizontal alignment',
        'advancedStyle.gridVerticalAlign': 'Vertical alignment',
        'advancedStyle.gridAlignLeft': 'Left',
        'advancedStyle.gridAlignCenter': 'Center',
        'advancedStyle.gridAlignRight': 'Right',
        'advancedStyle.gridAlignTop': 'Top',
        'advancedStyle.gridAlignBottom': 'Bottom',
        // Phase 53 53-06 JSON/YAML options block.
        'advancedStyle.jsonYamlOptions': 'JSON / YAML options',
        'advancedStyle.jsonMaxValueWidth': 'Max value width',
        'advancedStyle.jsonCollapseDepth': 'Collapse depth',
      };
      return map[key] ?? (typeof fallbackOrOpts === 'string' ? fallbackOrOpts : key);
    },
  }),
}));

// Mock ColorPicker to avoid complex component rendering
vi.mock('@/components/visual/ColorPicker', () => ({
  ColorPicker: ({ label, value, onChange }: any) => (
    <div>
      <span>{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} data-testid={`color-picker-${label}`} />
    </div>
  ),
}));

const FLOWCHART_CONTENT = `flowchart TD
    A[Start] --> B[End]
`;
const SEQUENCE_CONTENT = `sequenceDiagram
    A->>B: hello
`;

// The 13 mermaid config-union curves in the dist-declared order (40-UI-SPEC
// Surface 4) with their EN labels from the 40-01 key table.
const CURVE_LABELS_IN_ORDER = [
  'Smooth',
  'Bump X',
  'Bump Y',
  'Cardinal',
  'Catmull-Rom',
  'Straight',
  'Monotone X',
  'Monotone Y',
  'Natural',
  'Step',
  'Step After',
  'Step Before',
  'Rounded',
];

const renderPanel = (
  currentContent: string,
  onContentChange = vi.fn(),
  theme: 'light' | 'dark' = 'light'
) => {
  const utils = render(
    <AdvancedStylePanel
      isOpen={true}
      onClose={() => {}}
      currentContent={currentContent}
      onContentChange={onContentChange}
      theme={theme}
    />
  );
  return { ...utils, onContentChange };
};

const lastAppliedContent = (onContentChange: ReturnType<typeof vi.fn>): string => {
  expect(onContentChange.mock.calls.length).toBeGreaterThan(0);
  return onContentChange.mock.calls[onContentChange.mock.calls.length - 1][0] as string;
};

describe('AdvancedStylePanel (40-03 EDGE-04)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders exactly the 13 curve pills in the dist union order with the active accent', () => {
    const { container } = renderPanel(FLOWCHART_CONTENT);

    // All 13 labels present in declared DOM order.
    const buttons = Array.from(container.querySelectorAll('button'));
    const curveLabelsSeen: string[] = [];
    for (const btn of buttons) {
      const text = btn.textContent?.trim();
      if (text && CURVE_LABELS_IN_ORDER.includes(text)) curveLabelsSeen.push(text);
    }
    expect(curveLabelsSeen).toEqual(CURVE_LABELS_IN_ORDER);

    // Active-state accent pattern unchanged: basis (Smooth) is the default,
    // every other pill carries the subtle border.
    const smooth = screen.getByRole('button', { name: 'Smooth' });
    expect(smooth.style.borderColor).toBe('var(--accent)');
    const bumpX = screen.getByRole('button', { name: 'Bump X' });
    expect(bumpX.style.borderColor).toBe('var(--border-subtle)');
  });

  it('clicking a new curve pill re-accents it and writes flowchart.curve into the frontmatter', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    fireEvent.click(screen.getByRole('button', { name: 'Rounded' }));
    const applied = lastAppliedContent(onContentChange);
    expect(applied).toMatch(/curve: 'rounded'/);
    expect(screen.getByRole('button', { name: 'Rounded' }).style.borderColor).toBe('var(--accent)');
    expect(screen.getByRole('button', { name: 'Smooth' }).style.borderColor).toBe('var(--border-subtle)');
  });

  it('stepDuration accepts positive decimals, writes to frontmatter, clears, and ignores <= 0', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    // Non-destructive mount: opening AdvancedStylePanel must NOT mutate the diagram before user edits.
    expect(onContentChange).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Step duration');
    fireEvent.change(input, { target: { value: '0.5' } });
    expect(lastAppliedContent(onContentChange)).toMatch(/stepDuration: 0\.5/);

    fireEvent.change(input, { target: { value: '2.5' } });
    expect(lastAppliedContent(onContentChange)).toMatch(/stepDuration: 2\.5/);

    fireEvent.change(input, { target: { value: '' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('stepDuration');

    // Non-positive values are ignored on commit.
    fireEvent.change(input, { target: { value: '0' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('stepDuration');
    fireEvent.change(input, { target: { value: '-1' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('stepDuration');
  });

  it('markdownAutoWrap defaults checked (true), toggling off writes root config false and back on writes true', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    // Untouched default: no key written until user toggles.
    expect(onContentChange).not.toHaveBeenCalled();

    const toggle = screen.getByLabelText('Markdown auto-wrap') as HTMLInputElement;
    expect(toggle.checked).toBe(true);

    fireEvent.click(toggle);
    expect(lastAppliedContent(onContentChange)).toMatch(/config:\n(?:[^\n]*\n)*?\s{2}markdownAutoWrap: false/);

    fireEvent.click(toggle);
    expect(lastAppliedContent(onContentChange)).toMatch(/config:\n(?:[^\n]*\n)*?\s{2}markdownAutoWrap: true/);
  });

  it('a non-flowchart (sequence) source renders Sequence controls and writes config.sequence', () => {
    const { onContentChange, queryByRole } = renderPanel(SEQUENCE_CONTENT);

    expect(queryByRole('button', { name: 'Smooth' })).toBeNull();
    expect(screen.queryByLabelText('Step duration')).toBeNull();
    expect(screen.queryByLabelText('Markdown auto-wrap')).toBeNull();

    const mirrorToggle = screen.getByLabelText('advancedStyle.mirrorActors') as HTMLInputElement;
    expect(mirrorToggle.checked).toBe(true);
    fireEvent.click(mirrorToggle);
    expect(lastAppliedContent(onContentChange)).toMatch(/sequence:\n[\s\S]*mirrorActors: false/);

    const actorMarginSlider = screen.getByLabelText('advancedStyle.actorMargin');
    fireEvent.change(actorMarginSlider, { target: { value: '90' } });
    expect(lastAppliedContent(onContentChange)).toMatch(/actorMargin: 90/);
    expect(lastAppliedContent(onContentChange)).not.toContain('flowchart:');
  });

  it('a Gantt source renders Gantt controls and writes config.gantt + top-level displayMode', () => {
    const ganttContent = `gantt\n  title Roadmap\n  section Dev\n  Build :a1, 2026-01-01, 5d`;
    const { onContentChange } = renderPanel(ganttContent);

    const barHeightSlider = screen.getByLabelText('advancedStyle.barHeight');
    fireEvent.change(barHeightSlider, { target: { value: '28' } });
    expect(lastAppliedContent(onContentChange)).toMatch(/gantt:\n[\s\S]*barHeight: 28/);

    const axisSelect = screen.getByLabelText('advancedStyle.axisFormat');
    fireEvent.change(axisSelect, { target: { value: '%H:%M' } });
    expect(lastAppliedContent(onContentChange)).toContain("axisFormat: '%H:%M'");

    const compactToggle = screen.getByLabelText('advancedStyle.compactDisplayMode') as HTMLInputElement;
    expect(compactToggle.checked).toBe(false);
    fireEvent.click(compactToggle);
    expect(lastAppliedContent(onContentChange)).toContain("displayMode: 'compact'");
  });

  it('clearing stepDuration in a controlled parent removes stepDuration from frontmatter (CR fix)', () => {
    let latestContent = FLOWCHART_CONTENT;
    function ControlledHost() {
      const [content, setContent] = useState(FLOWCHART_CONTENT);
      return (
        <AdvancedStylePanel
          isOpen={true}
          onClose={() => {}}
          currentContent={content}
          onContentChange={next => {
            latestContent = next;
            setContent(next);
          }}
          theme="light"
        />
      );
    }

    render(<ControlledHost />);
    const input = screen.getByLabelText('Step duration');
    fireEvent.change(input, { target: { value: '400' } });
    expect(latestContent).toMatch(/stepDuration: 400/);

    fireEvent.change(input, { target: { value: '' } });
    expect(latestContent).not.toContain('stepDuration');
  });
});

describe('AdvancedStylePanel Swimlane config (41-01 DIAG-03)', () => {
  const SWIMLANE_CONTENT = `swimlane-beta
  subgraph LaneA
    A[Step 1]
  end
  subgraph LaneB
    B[Step 2]
  end
  A --> B
`;

  it('renders Line hops segmented controls (Arc/Gap/Off) and Auto-order lanes toggle for swimlane', () => {
    renderPanel(SWIMLANE_CONTENT);

    const arcBtn = screen.getByRole('button', { name: 'Arc' });
    const gapBtn = screen.getByRole('button', { name: 'Gap' });
    const offBtn = screen.getByRole('button', { name: 'Off' });
    expect(arcBtn.getAttribute('aria-pressed')).toBe('true');
    expect(gapBtn.getAttribute('aria-pressed')).toBe('false');
    expect(offBtn.getAttribute('aria-pressed')).toBe('false');

    const autoOrderToggle = screen.getByLabelText('Auto-order lanes') as HTMLInputElement;
    expect(autoOrderToggle.checked).toBe(false);

    // Suppresses generic noOptions notice because swimlane has config controls
    expect(screen.queryByText(/advancedStyle\.noOptions/)).toBeNull();
    // Does not render flowchart controls
    expect(screen.queryByRole('button', { name: 'Smooth' })).toBeNull();
  });

  it('writes config.swimlane.lineHops and config.swimlane.automaticLaneOrdering into frontmatter', () => {
    const { onContentChange } = renderPanel(SWIMLANE_CONTENT);

    fireEvent.click(screen.getByRole('button', { name: 'Gap' }));
    expect(lastAppliedContent(onContentChange)).toMatch(/swimlane:\n[\s\S]*lineHops: 'gap'/);

    fireEvent.click(screen.getByRole('button', { name: 'Off' }));
    expect(lastAppliedContent(onContentChange)).toMatch(/swimlane:\n[\s\S]*lineHops: false/);

    fireEvent.click(screen.getByLabelText('Auto-order lanes'));
    expect(lastAppliedContent(onContentChange)).toMatch(/automaticLaneOrdering: true/);
  });

  it('does not render Swimlane controls on flowchart or sequence diagrams', () => {
    const { unmount } = renderPanel(FLOWCHART_CONTENT);
    expect(screen.queryByText('Line hops')).toBeNull();
    expect(screen.queryByLabelText('Auto-order lanes')).toBeNull();
    unmount();

    renderPanel(SEQUENCE_CONTENT);
    expect(screen.queryByText('Line hops')).toBeNull();
    expect(screen.queryByLabelText('Auto-order lanes')).toBeNull();
  });
});

describe('AdvancedStylePanel Phase 44/51 THM-02/03/04 controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers a Theme default font option that clears an authored fontFamily', () => {
    const contentWithFont = `---
config:
  themeVariables:
    fontFamily: 'Inter, system-ui, sans-serif'
---
flowchart TD
    A[Start] --> B[End]
`;
    const { onContentChange } = renderPanel(contentWithFont);

    const fontSelect = screen.getByLabelText('Font Family') as HTMLSelectElement;
    expect(fontSelect.value).toBe('Inter, system-ui, sans-serif');
    expect(fontSelect.options[0].value).toBe('');
    expect(fontSelect.options[0].textContent).toBe('Theme default');

    fireEvent.change(fontSelect, { target: { value: '' } });
    const applied = lastAppliedContent(onContentChange);
    expect(applied).not.toContain('fontFamily');
    expect(applied).not.toContain('themeVariables');
    expect(fontSelect.value).toBe('');
  });

  it('shows Theme default when no font is authored and writes Inter on explicit selection', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    const fontSelect = screen.getByLabelText('Font Family') as HTMLSelectElement;
    expect(fontSelect.value).toBe('');
    expect(fontSelect.options[0].textContent).toBe('Theme default');

    fireEvent.change(fontSelect, { target: { value: 'Inter, system-ui, sans-serif' } });
    expect(lastAppliedContent(onContentChange)).toContain(
      "fontFamily: 'Inter, system-ui, sans-serif'"
    );
    expect(fontSelect.value).toBe('Inter, system-ui, sans-serif');
  });

  it('renders a Hand-Drawn toggle with aria-pressed instead of Neo and Classic buttons', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    expect(screen.queryByRole('button', { name: 'Neo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Classic' })).toBeNull();

    const toggle = screen.getByRole('button', { name: 'Hand-Drawn' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggle);
    const applied = lastAppliedContent(onContentChange);
    expect(applied).toContain('handDrawn: true');
    expect(applied).not.toMatch(/\blook\s*:/);
    expect(screen.getByRole('button', { name: 'Hand-Drawn' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Hand-Drawn' }));
    expect(lastAppliedContent(onContentChange)).not.toMatch(/\bhandDrawn\s*:/);
    expect(screen.getByRole('button', { name: 'Hand-Drawn' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('reveals the seed and Recursive shortcut only while hand-drawn is active', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    expect(screen.queryByLabelText('Hand-Drawn Seed')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use Recursive font' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hand-Drawn' }));

    const seedInput = screen.getByLabelText('Hand-Drawn Seed');
    fireEvent.change(seedInput, { target: { value: '7' } });
    expect(lastAppliedContent(onContentChange)).toContain('handDrawnSeed: 7');

    fireEvent.click(screen.getByRole('button', { name: 'Use Recursive font' }));
    expect(lastAppliedContent(onContentChange)).toContain("fontFamily: 'Recursive, sans-serif'");
  });

  it('keeps the Gradients toggle visible for every theme and writes useGradient', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    const gradToggle = screen.getByLabelText('Gradients') as HTMLInputElement;
    expect(gradToggle.checked).toBe(true);
    fireEvent.click(gradToggle);
    expect(lastAppliedContent(onContentChange)).toContain('useGradient: false');

    const themeSelect = screen.getByLabelText('Design Theme') as HTMLSelectElement;
    fireEvent.change(themeSelect, { target: { value: 'forest' } });
    expect(screen.getByLabelText('Gradients')).toBeTruthy();
  });

  it('shows the v13 default theme pair in the theme select default option', () => {
    const light = renderPanel(FLOWCHART_CONTENT);
    const lightSelect = screen.getByLabelText('Design Theme') as HTMLSelectElement;
    expect(lightSelect.options[0].textContent).toBe('Default (default)');
    light.unmount();

    renderPanel(FLOWCHART_CONTENT, vi.fn(), 'dark');
    const darkSelect = screen.getByLabelText('Design Theme') as HTMLSelectElement;
    expect(darkSelect.options[0].textContent).toBe('Default (dark)');
  });

  it('disables the Hand-Drawn toggle on Wardley maps with explanatory notice', () => {
    renderPanel(`wardley-beta\n  anchor User [0.95, 0.5]\n  component App [0.7, 0.5]`);
    const handDrawnBtn = screen.getByRole('button', { name: 'Hand-Drawn' }) as HTMLButtonElement;
    expect(handDrawnBtn.disabled).toBe(true);
    expect(handDrawnBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Mermaid Wardley maps do not support the Hand-Drawn look.')).toBeTruthy();
    expect(screen.queryByLabelText('Hand-Drawn Seed')).toBeNull();
  });

  it('toggles flowchart.stepNumbers and writes custom themeCSS as a sibling', () => {
    const { onContentChange } = renderPanel(FLOWCHART_CONTENT);

    const stepToggle = screen.getByLabelText('Show step numbers') as HTMLInputElement;
    expect(stepToggle.checked).toBe(false);
    fireEvent.click(stepToggle);
    expect(lastAppliedContent(onContentChange)).toMatch(/flowchart:\n[\s\S]*stepNumbers: true/);

    const cssInput = screen.getByLabelText('Custom CSS');
    expect(cssInput.getAttribute('placeholder')).toContain('--mermaid-');
    fireEvent.change(cssInput, { target: { value: '.node rect { rx: 8px; }' } });
    const applied = lastAppliedContent(onContentChange);
    expect(applied).toMatch(/^---\nthemeCSS: '\.node rect \{ rx: 8px; \}'\n/);
    expect(applied).not.toMatch(/^\s{2}themeCSS:/m);
  });
});

describe('AdvancedStylePanel Phase 45 LAY-01/02/03 layout controls', () => {
  it('exposes all 7 ELK algorithms and ELK sub-options on classDiagram and writes config.elk', () => {
    const classSrc = `classDiagram\n  Animal <|-- Dog`;
    const { onContentChange } = renderPanel(classSrc);

    const layoutSelect = screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement;
    const optionValues = Array.from(layoutSelect.options).map(o => o.value);
    expect(optionValues).toEqual([
      'dagre',
      'elk',
      'elk.stress',
      'elk.force',
      'elk.mrtree',
      'elk.sporeOverlap',
      'elk.box',
      'elk.rectpacking',
      'grid',
    ]);

    fireEvent.change(layoutSelect, { target: { value: 'grid' } });
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'grid'");
    expect(screen.queryByLabelText('advancedStyle.elkMergeEdges')).toBeNull();

    fireEvent.change(layoutSelect, { target: { value: 'elk.rectpacking' } });
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'elk.rectpacking'");

    fireEvent.click(screen.getByLabelText('advancedStyle.elkMergeEdges'));
    expect(lastAppliedContent(onContentChange)).toContain('mergeEdges: true');

    fireEvent.change(screen.getByLabelText('advancedStyle.elkPreset'), { target: { value: 'modelOrder' } });
    expect(lastAppliedContent(onContentChange)).toContain("preset: 'modelOrder'");

    fireEvent.change(screen.getByLabelText('advancedStyle.elkNodePlacementStrategy'), {
      target: { value: 'NETWORK_SIMPLEX' },
    });
    expect(lastAppliedContent(onContentChange)).toContain("nodePlacementStrategy: 'NETWORK_SIMPLEX'");

    fireEvent.change(screen.getByLabelText('advancedStyle.elkNodePlacementAlignment'), {
      target: { value: 'LEFTUP' },
    });
    expect(lastAppliedContent(onContentChange)).toContain("nodePlacementAlignment: 'LEFTUP'");
  });

  it('never exposes ELK layout engine selector on swimlane diagrams', () => {
    renderPanel(`swimlane-beta\n  subgraph A\n    N1[Step]\n  end`);
    expect(screen.queryByLabelText('advancedStyle.layoutEngine')).toBeNull();
  });

  it('exposes Tidy Tree layout toggle on Mindmap diagrams', () => {
    const { onContentChange } = renderPanel(`mindmap\n  root((Root))\n    Child A`);
    fireEvent.click(screen.getByRole('button', { name: 'advancedStyle.layoutTidyTree' }));
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'tidy-tree'");
  });

  it('offers no grid choice on journey diagrams (no effect there)', () => {
    renderPanel(`journey\n  title T\n  section S\n    Task: 5: Me`);
    const select = screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement;
    const values = Array.from(select.options).map(o => o.value);
    expect(values).toContain('dagre');
    expect(values).not.toContain('grid');
  });

  it('shows four mindmap layout buttons with default pressed when no layout key', () => {
    renderPanel(`mindmap\n  root((Root))\n    Child A`);
    for (const key of ['layoutMindmapDefault', 'layoutTree', 'layoutTidyTree', 'layoutGrid']) {
      expect(screen.getByRole('button', { name: 'advancedStyle.' + key })).toBeTruthy();
    }
    expect(
      screen.getByRole('button', { name: 'advancedStyle.layoutMindmapDefault' }).getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('writes tree and grid for a mindmap and clears the key with the default button', () => {
    const { onContentChange } = renderPanel(`mindmap\n  root((Root))\n    Child A`);
    fireEvent.click(screen.getByRole('button', { name: 'advancedStyle.layoutTree' }));
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'tree'");
    fireEvent.click(screen.getByRole('button', { name: 'advancedStyle.layoutGrid' }));
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'grid'");
    fireEvent.click(screen.getByRole('button', { name: 'advancedStyle.layoutMindmapDefault' }));
    expect(lastAppliedContent(onContentChange)).not.toContain('layout:');
  });

  it('shows tree pressed for a legacy cose-bilkent mindmap', () => {
    renderPanel("---\nconfig:\n  layout: 'cose-bilkent'\n---\nmindmap\n  root((Root))\n    A");
    expect(
      screen.getByRole('button', { name: 'advancedStyle.layoutTree' }).getAttribute('aria-pressed')
    ).toBe('true');
  });
});

describe('AdvancedStylePanel Phase 53 53-06 grid layout sub-options (FEAT-05)', () => {
  const GRID_FLOW = "---\nconfig:\n  layout: 'grid'\n---\nflowchart TD\n  A-->B";

  it('hides the grid options block for dagre and shows it when layoutEngine is grid', () => {
    const first = renderPanel(FLOWCHART_CONTENT);
    expect(screen.queryByText('Grid options')).toBeNull();
    expect(screen.queryByLabelText('Columns')).toBeNull();
    first.unmount();

    renderPanel(GRID_FLOW);
    expect(screen.getByText('Grid options')).toBeTruthy();
    expect(screen.getByLabelText('Columns')).toBeTruthy();
  });

  it('renders the six controls with labels and placeholders and Center active when unset', () => {
    renderPanel(GRID_FLOW);
    expect((screen.getByLabelText('Columns') as HTMLInputElement).placeholder).toBe('Auto');
    expect((screen.getByLabelText('Row gap') as HTMLInputElement).placeholder).toBe('50');
    expect((screen.getByLabelText('Column gap') as HTMLInputElement).placeholder).toBe('50');
    expect((screen.getByLabelText('Cell gap') as HTMLInputElement).placeholder).toBe('20');
    expect(screen.getByText('Horizontal alignment')).toBeTruthy();
    expect(screen.getByText('Vertical alignment')).toBeTruthy();
    const centers = screen.getAllByRole('button', { name: 'Center' });
    expect(centers).toHaveLength(2);
    centers.forEach(btn => expect(btn.getAttribute('aria-pressed')).toBe('true'));
  });

  it('writes columns and gaps through applyStyleToContent', () => {
    const { onContentChange } = renderPanel(GRID_FLOW);
    fireEvent.change(screen.getByLabelText('Columns'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Row gap'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Column gap'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Cell gap'), { target: { value: '10' } });
    const content = lastAppliedContent(onContentChange);
    expect(content).toContain('columns: 3');
    expect(content).toContain('rowGap: 40');
    expect(content).toContain('columnGap: 30');
    expect(content).toContain('cellGap: 10');
  });

  it('clearing a gap deletes its key', () => {
    const source =
      "---\nconfig:\n  layout: 'grid'\n  grid:\n    rowGap: 40\n---\nflowchart TD\n  A-->B";
    const { onContentChange } = renderPanel(source);
    const rowGap = screen.getByLabelText('Row gap') as HTMLInputElement;
    expect(rowGap.value).toBe('40');
    fireEvent.change(rowGap, { target: { value: '' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('rowGap');
    expect((screen.getByLabelText('Row gap') as HTMLInputElement).value).toBe('');
  });

  it('entering 0 for columns clears the value (Auto)', () => {
    const source =
      "---\nconfig:\n  layout: 'grid'\n  grid:\n    columns: 3\n---\nflowchart TD\n  A-->B";
    const { onContentChange } = renderPanel(source);
    const columns = screen.getByLabelText('Columns') as HTMLInputElement;
    expect(columns.value).toBe('3');
    fireEvent.change(columns, { target: { value: '0' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('columns:');
    expect((screen.getByLabelText('Columns') as HTMLInputElement).value).toBe('');
  });

  it('ignores negative and non-integer grid input on commit', () => {
    const { onContentChange } = renderPanel(GRID_FLOW);
    fireEvent.change(screen.getByLabelText('Row gap'), { target: { value: '-5' } });
    fireEvent.change(screen.getByLabelText('Columns'), { target: { value: '2.5' } });
    expect(onContentChange).not.toHaveBeenCalled();
  });

  it('clicking Right or Bottom writes the alignment with Center active when unset', () => {
    const { onContentChange } = renderPanel(GRID_FLOW);
    const centers = screen.getAllByRole('button', { name: 'Center' });
    expect(centers).toHaveLength(2);
    centers.forEach(btn => expect(btn.getAttribute('aria-pressed')).toBe('true'));

    fireEvent.click(screen.getByRole('button', { name: 'Right' }));
    expect(lastAppliedContent(onContentChange)).toContain("horizontalAlign: 'right'");
    expect(screen.getByRole('button', { name: 'Right' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Bottom' }));
    expect(lastAppliedContent(onContentChange)).toContain("verticalAlign: 'bottom'");
    expect(screen.getByRole('button', { name: 'Bottom' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('AdvancedStylePanel Phase 53 53-06 JSON/YAML layout selector (FEAT-03/05)', () => {
  const JSON_CONTENT = 'json\n{\n  "name": "MermaidStudio"\n}';
  const YAML_CONTENT = 'yaml\nservice: web-app\nport: 8080';

  it.each([
    ['json', JSON_CONTENT],
    ['yaml', YAML_CONTENT],
  ])('%s renders Dagre and Grid layout options only (no ELK)', (_name, content) => {
    renderPanel(content);
    const layoutSelect = screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement;
    const optionValues = Array.from(layoutSelect.options).map(o => o.value);
    expect(optionValues).toEqual(['dagre', 'grid']);
    expect(optionValues.some(v => v.startsWith('elk'))).toBe(false);
  });

  it('selecting Grid writes config.layout grid and reveals the grid options block', () => {
    const { onContentChange } = renderPanel(JSON_CONTENT);
    const layoutSelect = screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement;
    expect(layoutSelect.value).toBe('dagre');
    fireEvent.change(layoutSelect, { target: { value: 'grid' } });
    expect(lastAppliedContent(onContentChange)).toContain("layout: 'grid'");
    expect(screen.getByText('Grid options')).toBeTruthy();
  });

  it('starting from layout grid, selecting Dagre removes config.layout and falls back to Dagre', () => {
    const source =
      '---\nconfig:\n  layout: \'grid\'\n---\njson\n{\n  "name": "MermaidStudio"\n}';
    const { onContentChange } = renderPanel(source);
    const layoutSelect = screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement;
    expect(layoutSelect.value).toBe('grid');
    fireEvent.change(layoutSelect, { target: { value: 'dagre' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('layout:');
    expect(
      (screen.getByLabelText('advancedStyle.layoutEngine') as HTMLSelectElement).value
    ).toBe('dagre');
  });

  it('JSON content renders neither the theme-only card nor the style-keyword hint card', () => {
    renderPanel(JSON_CONTENT);
    expect(screen.queryByText(/support styling through/)).toBeNull();
    expect(screen.queryByText('advancedStyle.noOptions')).toBeNull();
    expect(screen.queryByText(/keyword for individual elements/)).toBeNull();
  });

  it('mindmap renders only its existing picker and no layoutEngine select', () => {
    renderPanel('mindmap\n  root((Root))\n    Child A');
    expect(screen.queryByLabelText('advancedStyle.layoutEngine')).toBeNull();
    expect(screen.getByRole('button', { name: 'advancedStyle.layoutMindmapDefault' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'advancedStyle.layoutGrid' })).toBeTruthy();
  });
});

describe('AdvancedStylePanel Phase 53 53-06 JSON/YAML options block (FEAT-03)', () => {
  const JSON_CONTENT = 'json\n{\n  "name": "MermaidStudio"\n}';
  const YAML_CONTENT = 'yaml\nservice: web-app\nport: 8080';

  it.each([
    ['json', JSON_CONTENT],
    ['yaml', YAML_CONTENT],
  ])('%s renders the JSON / YAML options block', (_name, content) => {
    renderPanel(content);
    expect(screen.getByText('JSON / YAML options')).toBeTruthy();
    expect(screen.getByLabelText('Max value width')).toBeTruthy();
    expect(screen.getByLabelText('Collapse depth')).toBeTruthy();
  });

  it('is absent for flowchart content', () => {
    renderPanel(FLOWCHART_CONTENT);
    expect(screen.queryByText('JSON / YAML options')).toBeNull();
    expect(screen.queryByLabelText('Max value width')).toBeNull();
  });

  it('max value width has placeholder 300 and both rows write config.json synchronously', () => {
    const { onContentChange } = renderPanel(JSON_CONTENT);
    const width = screen.getByLabelText('Max value width') as HTMLInputElement;
    const depth = screen.getByLabelText('Collapse depth') as HTMLInputElement;
    expect(width.placeholder).toBe('300');
    expect(depth.placeholder).toBe('');

    fireEvent.change(width, { target: { value: '240' } });
    expect(onContentChange).toHaveBeenCalledTimes(1);
    fireEvent.change(depth, { target: { value: '2' } });
    expect(onContentChange).toHaveBeenCalledTimes(2);
    const content = lastAppliedContent(onContentChange);
    expect(content).toContain('json:');
    expect(content).toContain('maxValueWidth: 240');
    expect(content).toContain('collapseDepth: 2');
    expect(width.disabled).toBe(false);
    expect(depth.disabled).toBe(false);
  });

  it('clearing a field deletes its config.json key', () => {
    const source = '---\nconfig:\n  json:\n    maxValueWidth: 240\n---\njson\n{"a": 1}';
    const { onContentChange } = renderPanel(source);
    const width = screen.getByLabelText('Max value width') as HTMLInputElement;
    expect(width.value).toBe('240');
    fireEvent.change(width, { target: { value: '' } });
    expect(lastAppliedContent(onContentChange)).not.toContain('maxValueWidth');
  });

  it('ignores negative values and fractional collapse depth', () => {
    const { onContentChange } = renderPanel(JSON_CONTENT);
    fireEvent.change(screen.getByLabelText('Max value width'), { target: { value: '-5' } });
    fireEvent.change(screen.getByLabelText('Collapse depth'), { target: { value: '2.5' } });
    expect(onContentChange).not.toHaveBeenCalled();
  });
});


