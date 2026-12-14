import { logger } from '@/utils/logger';

const log = logger.scope('WebGPU MLC');

interface ModelConfig {
  id: string;
  label: string;
  description: string;
  maxTokens: number;
}

// The single in-browser model: a LoRA fine-tune of Google Gemma 4 E2B for
// Mermaid 12, converted to MLC q4f16_1 and hosted on the HF Hub. The WebGPU
// library is architecture code rather than weights, so the official MLC build
// for this model and quantization is reused; its embedded parameter schema id
// matches the manifest published with the weights (~2.8GB download, ~3.4GB of
// GPU memory).
const MODEL_ID = 'gemma-4-E2B-it-mermaid-q4f16_1-MLC';
const MODEL_BASE =
  'https://huggingface.co/SpongeBOB9684/gemma-4-E2B-it-mermaid-q4f16_1-MLC/resolve/main/';
const MODEL_LIB = MODEL_BASE + 'gemma4-q4f16_1-cs512-webgpu.wasm';

const MODEL: ModelConfig = {
  id: MODEL_ID,
  label: 'Gemma 4 E2B (MermaidStudio)',
  description:
    'Fine-tuned Gemma 4 E2B for Mermaid 12, running locally via WebGPU. ~2.8GB download, ~3.4GB of GPU memory.',
  maxTokens: 2048,
};

export function getModelConfig(): ModelConfig {
  return MODEL;
}

export type WebGPUProgressCallback = (progress: { progress: number; text: string }) => void;

let engine: any = null;
let isLoading = false;

export async function checkWebGPUSupport(): Promise<{ supported: boolean; reason?: string }> {
  if (!navigator.gpu) {
    return {
      supported: false,
      reason:
        'WebGPU is not available in this browser. Try Chrome 113+, Edge 113+, or Firefox 150+.',
    };
  }

  let adapter;
  try {
    adapter = await navigator.gpu.requestAdapter();
  } catch (e) {
    return {
      supported: false,
      reason: `WebGPU error: ${e instanceof Error ? e.message : 'Unknown'}`,
    };
  }

  if (!adapter) {
    return {
      supported: false,
      reason: 'No WebGPU adapter found. Your GPU may not support WebGPU.',
    };
  }

  if (adapter.isFallbackAdapter) {
    return {
      supported: false,
      reason:
        'Only a software (fallback) WebGPU adapter is available. In-browser AI needs a real hardware GPU adapter.',
    };
  }

  const features = adapter.features as Set<string>;
  if (!features.has('shader-f16')) {
    return {
      supported: false,
      reason: 'Your GPU does not support shader-f16, which is required for this model.',
    };
  }

  // The web-llm runtime (Apache TVM) requests a device with
  // maxStorageBuffersPerShaderStage=10. Many older / integrated GPUs only
  // expose 8 (the WebGPU guaranteed minimum), which crashes runtime init
  // with: "Cannot initialize runtime because of requested
  // maxStorageBuffersPerShaderStage exceeds limit. requested=10, limit=8."
  // (web-llm issue #662). Detect it up front so we don't download ~2.7GB
  // only to fail cryptically at init.
  const limits = adapter.limits;
  const MIN_STORAGE_BUFFERS_PER_STAGE = 10;
  if (limits.maxStorageBuffersPerShaderStage < MIN_STORAGE_BUFFERS_PER_STAGE) {
    return {
      supported: false,
      reason:
        `Your GPU's maxStorageBuffersPerShaderStage limit (${limits.maxStorageBuffersPerShaderStage}) is below the ` +
        `minimum (${MIN_STORAGE_BUFFERS_PER_STAGE}) required for in-browser AI. Update your browser and GPU ` +
        `drivers, or use a device with a more recent GPU.`,
    };
  }

  return { supported: true };
}

export function isModelLoaded(): boolean {
  return engine !== null;
}

export function isModelLoading(): boolean {
  return isLoading;
}

export async function unloadModel(): Promise<void> {
  if (engine) {
    try {
      engine.unload();
    } catch {
      /* engine may already be unloaded */
    }
    engine = null;
    log.info('Model unloaded, waiting for GPU cleanup...');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

export async function loadModel(onProgress?: WebGPUProgressCallback): Promise<void> {
  if (engine) {
    log.info('Model already loaded:', MODEL.id);
    return;
  }

  if (isLoading) {
    log.warn('Model is already loading');
    return;
  }

  const support = await checkWebGPUSupport();
  if (!support.supported) {
    throw new Error(support.reason ?? 'WebGPU not supported');
  }

  isLoading = true;

  try {
    const webllm = await import('@mlc-ai/web-llm');

    log.info('Loading model', MODEL.id);

    engine = await webllm.CreateMLCEngine(MODEL_ID, {
      appConfig: {
        ...webllm.prebuiltAppConfig,
        model_list: [
          {
            model: MODEL_BASE,
            model_id: MODEL_ID,
            model_lib: MODEL_LIB,
            model_manifest: 'mlc-model-manifest.json',
          },
        ],
      },
      initProgressCallback: (progress: { progress?: number; text?: string }) => {
        if (onProgress) {
          onProgress({
            progress: progress.progress ?? 0,
            text: progress.text ?? '',
          });
        }
      },
    });

    log.info('Model loaded successfully:', MODEL.id);
  } catch (error) {
    engine = null;
    log.error('Failed to load model:', error);
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('exceeds limit') || msg.includes('Cannot initialize runtime')) {
      throw new Error(
        'Your GPU does not meet the minimum WebGPU requirements for in-browser AI ' +
          '(a device limit is too low, e.g. maxStorageBuffersPerShaderStage). ' +
          'Update your browser and GPU drivers, or use a device with a more recent GPU.',
        { cause: error }
      );
    }
    throw error;
  } finally {
    isLoading = false;
  }
}

export function stripMermaidFences(text: string): string {
  let cleaned = text;

  cleaned = cleaned.replace(/```(?:thinking|thought|reasoning)\n?[\s\S]*?\n?```/gi, '');

  cleaned = cleaned.replace(/<thinking>[\s\S]*?<\/thinking>/gi, '');
  cleaned = cleaned.replace(/<\/?think\}>/gi, '');

  cleaned = cleaned.replace(/<\|think_start\|>[\s\S]*?<\|think_end\|>/g, '');

  cleaned = cleaned.replace(/```mermaid\n?([\s\S]*?)\n?```/g, '$1');
  cleaned = cleaned.replace(/```\n?([\s\S]*?)\n?```/g, '$1');

  const stopMarkers = [
    '<|im_start|>',
    '<|im_end|>',
    '<|think_start|>',
    '<|think_end|>',
    '<|tool_start|>',
    '<|tool_end|>',
    '\nUser:',
  ];

  let earliestIndex = cleaned.length;
  for (const marker of stopMarkers) {
    const index = cleaned.indexOf(marker);
    if (index !== -1 && index < earliestIndex && index > 5) {
      earliestIndex = index;
    }
  }
  cleaned = cleaned.substring(0, earliestIndex);

  cleaned = cleaned.replace(/<\|[\s\S]*?\|>/g, '');
  return cleaned.trim();
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function generate(
  messages: ChatMessage[],
  onProgress?: (progress: number) => void
): Promise<string> {
  if (!engine) {
    await loadModel(p => {
      if (onProgress) {
        onProgress(Math.round(p.progress * 100));
      }
    });
  }

  if (!engine) {
    throw new Error('WebGPU engine not initialized');
  }

  log.debug('Generating with WebGPU MLC', { model: MODEL.id, messageCount: messages.length });

  try {
    const reply = await engine.chat.completions.create({
      messages,
      temperature: 0.6,
      max_tokens: MODEL.maxTokens,
      frequency_penalty: 0.5,
      presence_penalty: 0.3,
      stream: true,
    });

    let fullText = '';
    for await (const chunk of reply) {
      const delta = chunk.choices[0]?.delta?.content || '';
      fullText += delta;
    }

    const cleaned = stripMermaidFences(fullText);
    log.debug('WebGPU MLC response', {
      length: cleaned.length,
      preview: cleaned.substring(0, 100),
    });

    return cleaned;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isRecoverable =
      msg.includes('VectorInt') ||
      msg.includes('BindingError') ||
      msg.includes('Context lost') ||
      msg.includes('Device was lost');

    if (isRecoverable) {
      log.warn('GPU error detected, unloading and retrying with fresh engine...', { error: msg });
      await unloadModel();

      if (!engine) {
        await loadModel(p => {
          if (onProgress) {
            onProgress(Math.round(p.progress * 100));
          }
        });
      }

      if (!engine) {
        throw new Error('WebGPU engine failed to reload after GPU error', { cause: error });
      }

      const reply = await engine.chat.completions.create({
        messages,
        temperature: 0.6,
        max_tokens: MODEL.maxTokens,
        frequency_penalty: 0.5,
        presence_penalty: 0.3,
        stream: true,
      });

      let fullText = '';
      for await (const chunk of reply) {
        const delta = chunk.choices[0]?.delta?.content || '';
        fullText += delta;
      }

      const cleaned = stripMermaidFences(fullText);
      log.debug('WebGPU MLC retry response', {
        length: cleaned.length,
        preview: cleaned.substring(0, 100),
      });

      return cleaned;
    }
    throw error;
  }
}

export function __resetInstance(): void {
  engine = null;
  isLoading = false;
}
