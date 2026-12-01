import type { Lens } from '../../data/lenses';
import type { MoodId } from '../../types/models';

export interface AiEntryContext {
  body: string;
  mood: MoodId;
  tags: string[];
  lens: Lens;
  prompt?: string;
  intention?: string;
  review?: string;
}

export interface AiReflection {
  text: string;
  provider: string;
}

export interface AiThemeResult {
  themes: string[];
  provider: string;
}

export interface AiProvider {
  id: 'rule' | 'local';
  label: string;
  description: string;
  requiresDownload: boolean;
  downloadSize?: string;
  /** True once the provider can respond without further setup. */
  isReady(): boolean;
  initialize?(onProgress: (message: string, progress: number) => void): Promise<void>;
  reflect(context: AiEntryContext): Promise<AiReflection>;
  detectThemes(text: string, fallbackTags?: string[]): Promise<AiThemeResult>;
}

export const AI_TONE_NOTE =
  'Reflections are generated on this device only. LANTERN does not offer medical or mental-health advice.';
