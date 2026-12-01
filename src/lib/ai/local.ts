import type { AiEntryContext, AiProvider, AiReflection, AiThemeResult } from './types';
import { ruleBasedProvider } from './ruleBased';
import { suggestsDistress } from '../safety';

/**
 * Optional on-device language model using Transformers.js.
 *
 * The runtime and model weights are fetched only after the user explicitly
 * enables this in Settings. Everything is cached in the browser and inference
 * happens locally — no text ever leaves the device.
 */
const RUNTIME_URL = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';
const MODEL_ID = 'Xenova/LaMini-Flan-T5-77M';

type TextGenerator = (prompt: string, options: Record<string, unknown>) => Promise<unknown>;

let generatorPromise: Promise<TextGenerator> | null = null;
let ready = false;

async function loadGenerator(
  onProgress: (message: string, progress: number) => void,
): Promise<TextGenerator> {
  const runtime = (await import(/* @vite-ignore */ RUNTIME_URL)) as {
    pipeline: (task: string, model: string, options?: Record<string, unknown>) => Promise<unknown>;
    env: { allowLocalModels: boolean; backends?: { onnx?: { wasm?: { numThreads?: number } } } };
  };
  runtime.env.allowLocalModels = false;
  if (runtime.env.backends?.onnx?.wasm) {
    runtime.env.backends.onnx.wasm.numThreads = 1;
  }
  onProgress('Downloading the small language model (about 80 MB)…', 0.15);
  let lastReported = 0.15;
  const pipe = await runtime.pipeline('text2text-generation', MODEL_ID, {
    quantized: true,
    progress_callback: (event: { status?: string; progress?: number; file?: string }) => {
      if (event.status === 'progress' && typeof event.progress === 'number') {
        lastReported = 0.15 + (event.progress / 100) * 0.75;
        onProgress(`Downloading ${event.file ?? 'model files'}…`, lastReported);
      } else if (event.status === 'ready') {
        onProgress('Preparing the model…', 0.95);
      }
    },
  });
  onProgress('Model ready. Reflections will now run fully on this device.', 1);
  ready = true;
  return pipe as TextGenerator;
}

function readOutput(result: unknown): string {
  if (Array.isArray(result) && result.length > 0) {
    const first = result[0] as { generated_text?: string; summary_text?: string };
    return (first.generated_text ?? first.summary_text ?? '').trim();
  }
  if (typeof result === 'string') return result.trim();
  return '';
}

export class LocalModelProvider implements AiProvider {
  id = 'local' as const;
  label = 'On-device model';
  description =
    'A small instruction-tuned model (LaMini-Flan-T5-77M) that runs in your browser with WebAssembly. Downloaded once, then fully offline.';
  requiresDownload = true;
  downloadSize = '~80 MB';

  isReady(): boolean {
    return ready;
  }

  async initialize(onProgress: (message: string, progress: number) => void): Promise<void> {
    if (!generatorPromise) {
      generatorPromise = loadGenerator(onProgress).catch((error) => {
        generatorPromise = null;
        ready = false;
        throw error;
      });
    } else {
      await generatorPromise;
      onProgress('Model ready.', 1);
    }
  }

  private async generator(): Promise<TextGenerator> {
    if (!generatorPromise) {
      throw new Error('The on-device model has not been downloaded yet. Enable it in Settings.');
    }
    return generatorPromise;
  }

  async reflect(context: AiEntryContext): Promise<AiReflection> {
    const text = `${context.body}\n${context.intention ?? ''}\n${context.review ?? ''}`;
    if (suggestsDistress(text)) throw new Error('safety');
    let generate: TextGenerator;
    try {
      generate = await this.generator();
    } catch {
      const fallback = await ruleBasedProvider.reflect(context);
      return { ...fallback, provider: `${fallback.provider} (model unavailable)` };
    }
    const prompt = [
      'You are a kind philosophy reflection companion for a university student.',
      'Write three short sentences that notice one concrete detail and ask one gentle question.',
      'Never lecture, diagnose, or give medical or mental-health advice.',
      `The student is reflecting through ${context.lens.name}, which emphasises ${context.lens.summary}`,
      `Their mood is described as ${context.mood}. Tags: ${context.tags.join(', ') || 'none'}.`,
      `Their entry: "${text.slice(0, 900)}"`,
      'Reflection:',
    ].join(' ');
    try {
      const output = await generate(prompt, {
        max_new_tokens: 150,
        do_sample: false,
        temperature: 0.8,
      });
      const reflection = readOutput(output);
      if (!reflection || reflection.length < 20) throw new Error('empty');
      return { text: reflection, provider: this.label };
    } catch {
      const fallback = await ruleBasedProvider.reflect(context);
      return { ...fallback, provider: `${fallback.provider} (model fallback)` };
    }
  }

  async detectThemes(text: string, fallbackTags: string[] = []): Promise<AiThemeResult> {
    try {
      const generate = await this.generator();
      const output = await generate(
        `List three short themes present in this student reflection, separated by commas, lowercase. Reflection: "${text.slice(0, 700)}" Themes:`,
        { max_new_tokens: 40, do_sample: false },
      );
      const raw = readOutput(output)
        .split(/[,;\n]/)
        .map((item) => item.replace(/^[-\d.\s]+/, '').trim())
        .filter((item) => item.length > 2 && item.length < 40)
        .slice(0, 3);
      if (raw.length === 0) throw new Error('empty');
      return { themes: raw, provider: this.label };
    } catch {
      const fallback = await ruleBasedProvider.detectThemes(text, fallbackTags);
      return { ...fallback, provider: `${fallback.provider} (model fallback)` };
    }
  }
}

export const localModelProvider = new LocalModelProvider();
