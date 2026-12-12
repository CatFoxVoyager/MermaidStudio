import prompts from './aiPrompts.json';

export type AIPromptKey = keyof Omit<typeof prompts, 'version'>;

/** Version of the prompt set; mirrored in the training data rows as `prompt_version`. */
export const PROMPT_VERSION: number = prompts.version;

/**
 * Render a prompt from the single source of truth (`aiPrompts.json`).
 *
 * Throws when a `{{placeholder}}` has no value: a prompt that silently reaches
 * the model with a hole in it is worse than a failed request.
 */
export function renderAIPrompt(key: AIPromptKey, values: Record<string, string> = {}): string {
  return (prompts[key] as string).replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`renderAIPrompt(${key}): missing value for ${match}`);
    }
    return value;
  });
}
