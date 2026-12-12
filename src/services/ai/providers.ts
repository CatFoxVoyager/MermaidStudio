import { logger } from '@/utils/logger';
import {
  generate,
  checkWebGPUSupport,
  isModelLoaded,
  isModelLoading,
  loadModel,
  unloadModel,
  getModelConfig,
  type ChatMessage,
} from './WebGPUMLCProvider';

const log = logger.scope('AI');

export type { ChatMessage } from './WebGPUMLCProvider';
export {
  checkWebGPUSupport,
  isModelLoaded,
  isModelLoading,
  loadModel,
  unloadModel,
  getModelConfig,
};

export async function callAI(
  messages: ChatMessage[],
  onProgress?: (progress: number) => void
): Promise<string> {
  log.debug('Using WebGPU MLC', { messageCount: messages.length });
  return generate(messages, onProgress);
}

export async function testConnection(): Promise<{ ok: boolean; message: string }> {
  const support = await checkWebGPUSupport();
  if (!support.supported) {
    return { ok: false, message: support.reason ?? 'WebGPU not supported' };
  }

  return { ok: true, message: 'WebGPU supported. Ready to load model.' };
}
