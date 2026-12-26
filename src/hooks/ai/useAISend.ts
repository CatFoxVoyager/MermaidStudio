import { useState, useCallback } from 'react';
import type { TFunction } from 'i18next';
import { callAI } from '@/services/ai/providers';
import { detectDiagramType } from '@/lib/mermaid/diagramType';
import { logger } from '@/utils/logger';
import { renderAIPrompt } from '@/constants/aiPrompts';
import type { AIMessage, DiagramType } from '@/types';

const log = logger.scope('AI Send');

function isMermaidStart(line: string, remainingLines?: string[]): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (detectDiagramType(trimmed) !== 'unknown') return true;
  if (/^class\s+\w+\s*\{/.test(trimmed)) return true;
  if (/^\w+\s*(-->|->|==>|\.\.>|--|---|-.->|x--x|o--o|<-->|~~~)\s*\w+/.test(trimmed)) return true;
  // Support unfenced YAML frontmatter blocks (`--- ... --- <diagramHeader>`)
  if (trimmed === '---' && remainingLines && remainingLines.length > 2) {
    const rest = remainingLines.join('\n');
    const closingIdx = rest.indexOf('\n---');
    if (closingIdx > -1 && detectDiagramType(rest) !== 'unknown') {
      return true;
    }
  }
  return false;
}

export function extractMermaidCode(text: string): string {
  let cleaned = text.trim();
  if (!cleaned) return cleaned;

  cleaned = cleaned.replace(/```(?:thinking|thought|reasoning)\n?[\s\S]*?\n?```/gi, '');
  cleaned = cleaned.replace(/```mermaid\n?([\s\S]*?)\n?```/g, '$1');
  cleaned = cleaned.replace(/```\n?([\s\S]*?)\n?```/g, '$1');
  cleaned = cleaned.trim();

  const lines = cleaned.split('\n');
  let codeStartIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (isMermaidStart(lines[i], lines.slice(i))) {
      codeStartIndex = i;
      break;
    }
  }

  if (codeStartIndex > 0) {
    return lines.slice(codeStartIndex).join('\n').trim();
  }

  return cleaned;
}

function wrapMermaidInFences(reply: string): string {
  const withoutThinking = reply.replace(/```(?:thinking|thought|reasoning)\n?[\s\S]*?\n?```/gi, '');
  const withoutThinkTags = withoutThinking.replace(/<\/?think\}>/gi, '');

  if (withoutThinkTags.includes('```')) return withoutThinkTags;

  const trimmed = withoutThinkTags.trim();
  if (!trimmed) return withoutThinkTags;

  const lines = trimmed.split('\n');

  let codeStartIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (isMermaidStart(lines[i], lines.slice(i))) {
      codeStartIndex = i;
      break;
    }
  }

  if (codeStartIndex === -1) return withoutThinking;

  const textBefore = lines.slice(0, codeStartIndex).join('\n').trim();
  let mermaidCode = lines.slice(codeStartIndex).join('\n').trim();

  if (
    /^class\s+\w+\s*\{/.test(lines[codeStartIndex].trim()) &&
    !mermaidCode.toLowerCase().startsWith('classdiagram')
  ) {
    mermaidCode = 'classDiagram\n' + mermaidCode;
  }

  let result = '';
  if (textBefore) result += textBefore + '\n\n';
  result += '```mermaid\n' + mermaidCode + '\n```';

  return result;
}

const HUMAN_DIAGRAM_LABELS: Record<DiagramType, string> = {
  flowchart: 'flowchart',
  sequence: 'sequence diagram',
  classDiagram: 'class diagram',
  stateDiagram: 'state diagram',
  erDiagram: 'entity relationship diagram',
  gantt: 'gantt chart',
  pie: 'pie chart',
  mindmap: 'mindmap',
  gitGraph: 'git graph',
  journey: 'user journey',
  quadrantChart: 'quadrant chart',
  requirementDiagram: 'requirement diagram',
  timeline: 'timeline',
  sankey: 'sankey diagram',
  xyChart: 'xy chart',
  packetDiagram: 'packet diagram',
  kanban: 'kanban board',
  architectureDiagram: 'architecture diagram',
  usecaseDiagram: 'use case diagram',
  zenuml: 'zenuml diagram',
  blockDiagram: 'block diagram',
  c4: 'c4 diagram',
  ishikawa: 'ishikawa diagram',
  radar: 'radar chart',
  treemap: 'treemap',
  eventmodeling: 'event modeling diagram',
  venn: 'venn diagram',
  treeView: 'tree view',
  wardley: 'wardley map',
  cynefin: 'cynefin chart',
  railroad: 'railroad diagram',
  swimlane: 'swimlane diagram',
  agentflow: 'agentflow diagram',
  json: 'json diagram',
  yaml: 'yaml diagram',
  unknown: 'diagram',
};

function detectDiagramTypeFromContent(content: string): string {
  return HUMAN_DIAGRAM_LABELS[detectDiagramType(content)] ?? 'diagram';
}

// Intent keywords for both UI languages: the model is multilingual, so the
// routing must understand French requests as well as English ones.
const EXPLANATION_WORDS = [
  'explain',
  'what does',
  'describe',
  'what is',
  'explique',
  'expliquer',
  'décris',
  'décrire',
  'raconte',
  'qu’est-ce',
  "qu'est-ce",
  'c’est quoi',
  "c'est quoi",
  'à quoi sert',
  'que fait',
];
const CREATION_WORDS = [
  'create',
  'generate',
  'make',
  'draw',
  'build',
  'crée',
  'créer',
  'génère',
  'générer',
  'fais',
  'dessine',
  'construis',
];
const MODIFICATION_WORDS = [
  'add',
  'remove',
  'change',
  'modify',
  'update',
  'convert',
  'simplify',
  'improve',
  'fix',
  'ajoute',
  'ajouter',
  'supprime',
  'supprimer',
  'retire',
  'enlève',
  'modifie',
  'modifier',
  'à jour',
  'transforme',
  'convertis',
  'simplifie',
  'améliore',
  'corrige',
  'répare',
];

function containsAny(text: string, words: string[]): boolean {
  return words.some(word => text.includes(word));
}

interface UseAISendParams {
  currentContent: string;
  messages: AIMessage[];
  addMessage: (role: AIMessage['role'], content: string) => AIMessage;
  previewError?: string | null;
}

export function useAISend({ currentContent, messages, addMessage, previewError }: UseAISendParams) {
  const [loading, setLoading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const send = useCallback(
    async (text: string, t: TFunction<'translation', undefined>) => {
      if (!text.trim() || loading) {
        return;
      }

      setLoading(true);
      setDownloadProgress(null);

      try {
        const hasDiagram = currentContent.trim().length > 0;
        const diagramType = detectDiagramTypeFromContent(currentContent);

        const lower = text.toLowerCase();
        const wantsExplanation = containsAny(lower, EXPLANATION_WORDS);
        const wantsCreation = containsAny(lower, CREATION_WORDS);
        const wantsModification = hasDiagram && containsAny(lower, MODIFICATION_WORDS);

        let systemPrompt: string;

        if (wantsExplanation) {
          systemPrompt =
            renderAIPrompt('explain') +
            (hasDiagram
              ? renderAIPrompt('explain_with_diagram', {
                  diagram: currentContent,
                  diagram_type: diagramType,
                })
              : '');
        } else if (wantsCreation && !wantsModification) {
          systemPrompt = renderAIPrompt('create');
        } else {
          systemPrompt =
            renderAIPrompt('modify') +
            (hasDiagram ? renderAIPrompt('modify_with_diagram', { diagram: currentContent }) : '');
        }

        const chatHistory = messages.slice(-6).map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));

        const allMessages = [
          { role: 'system' as const, content: systemPrompt },
          ...chatHistory,
          { role: 'user' as const, content: text },
        ];

        log.debug('Sending AI request', {
          hasDiagram,
          diagramType,
          contentLength: currentContent.length,
          userMessageLength: text.length,
          messageCount: allMessages.length,
        });

        const reply = await callAI(allMessages, progress => {
          setDownloadProgress(progress);
        });

        setDownloadProgress(null);

        log.debug('Received AI response', {
          replyLength: reply?.length ?? 0,
          replyPreview: reply?.substring(0, 100),
          isEmpty: !reply || reply.trim().length === 0,
        });

        if (!reply || reply.trim().length === 0) {
          log.warn('Empty response received');
          addMessage(
            'assistant',
            t('ai.errorPrefix', {
              msg: 'Empty response received from AI model. Please try again.',
            })
          );
        } else if (
          reply.includes('No response from') ||
          reply.includes('error') ||
          reply.includes('Error:')
        ) {
          log.warn('Error response:', reply);
          addMessage('assistant', t('ai.errorPrefix', { msg: reply }));
        } else {
          addMessage('assistant', wrapMermaidInFences(reply));
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Unknown error';
        log.error('Error:', e);
        const safeMsg = msg
          .replace(/api[_-]?key[^=]*=\s*\S+/gi, '[REDACTED]')
          .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
          .replace(/sk-[a-zA-Z0-9]{20,}/g, '[REDACTED_KEY]');
        addMessage('assistant', t('ai.errorPrefix', { msg: safeMsg }));
      } finally {
        setLoading(false);
      }
    },
    [currentContent, messages, addMessage, loading]
  );

  const sendFixRequest = useCallback(
    async (t: TFunction<'translation', undefined>) => {
      if (loading) {
        return;
      }

      setLoading(true);

      try {
        const hasDiagram = currentContent.trim().length > 0;
        const diagramType = detectDiagramTypeFromContent(currentContent);

        const systemPrompt =
          renderAIPrompt('fix') +
          (hasDiagram ? renderAIPrompt('fix_with_diagram', { diagram: currentContent }) : '');

        const userPrompt = previewError
          ? renderAIPrompt('fix_user_with_error', { error: previewError })
          : renderAIPrompt('fix_user_no_error');

        const allMessages = [
          { role: 'system' as const, content: systemPrompt },
          { role: 'user' as const, content: userPrompt },
        ];

        log.debug('Sending fix request', { hasDiagram, diagramType });

        const reply = await callAI(allMessages, progress => {
          setDownloadProgress(progress);
        });

        setDownloadProgress(null);

        log.debug('Received fix response', {
          replyLength: reply?.length ?? 0,
          replyPreview: reply?.substring(0, 100),
        });

        if (!reply || reply.trim().length === 0) {
          log.warn('Empty fix response');
          addMessage(
            'assistant',
            t('ai.errorPrefix', { msg: 'Empty response from AI model. Please try again.' })
          );
        } else if (
          (reply.includes('No issues found') || reply.includes('looks great')) &&
          !previewError
        ) {
          addMessage('assistant', reply);
        } else if (
          (reply.includes('No issues found') || reply.includes('looks great')) &&
          previewError
        ) {
          log.warn('AI ignored renderer error');
          addMessage(
            'assistant',
            `The AI couldn't automatically identify the issue, but the renderer still reports an error: "${previewError.split('\n')[0]}". Please check your syntax manually around that line.`
          );
        } else if (
          reply.includes('Error:') ||
          (reply.startsWith('Error') && !reply.includes('syntax error'))
        ) {
          log.warn('Error in fix response:', reply);
          addMessage('assistant', t('ai.errorPrefix', { msg: reply }));
        } else {
          addMessage('assistant', wrapMermaidInFences(reply));
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Unknown error';
        log.error('Fix request error:', e);
        const safeMsg = msg
          .replace(/api[_-]?key[^=]*=\s*\S+/gi, '[REDACTED]')
          .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
          .replace(/sk-[a-zA-Z0-9]{20,}/g, '[REDACTED_KEY]');
        addMessage('assistant', t('ai.errorPrefix', { msg: safeMsg }));
      } finally {
        setLoading(false);
      }
    },
    [currentContent, addMessage, loading, previewError]
  );

  return { send, sendFixRequest, loading, downloadProgress };
}
