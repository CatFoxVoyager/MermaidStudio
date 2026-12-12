import { describe, expect, it } from 'vitest';
import { PROMPT_VERSION, renderAIPrompt } from '../aiPrompts';

describe('renderAIPrompt', () => {
  it('ships the create prompt with the v12 rules and the example block', () => {
    const prompt = renderAIPrompt('create');
    expect(PROMPT_VERSION).toBeGreaterThanOrEqual(1);
    expect(prompt).toContain('Maximum 12 nodes');
    expect(prompt).toContain('@{ shape: cyl }');
    expect(prompt).toContain('```mermaid');
    expect(prompt).not.toContain('{{');
  });

  it('renders the diagram into the modify prompt only when provided', () => {
    expect(renderAIPrompt('modify')).not.toContain('Current diagram');
    expect(renderAIPrompt('modify_with_diagram', { diagram: 'flowchart TD\n  A --> B' })).toContain(
      '\nCurrent diagram:\nflowchart TD\n  A --> B'
    );
  });

  it('fails loudly when a placeholder is missing', () => {
    expect(() => renderAIPrompt('explain_with_diagram', { diagram: 'flowchart TD' })).toThrow(
      /diagram_type/
    );
  });

  it('builds the fix prompts with the real error text', () => {
    const withError = renderAIPrompt('fix_user_with_error', { error: 'Parse error on line 3' });
    expect(withError).toContain('ERROR MESSAGE:\nParse error on line 3');
    expect(renderAIPrompt('fix_user_no_error')).toContain('Check for syntax errors only');
  });
});
