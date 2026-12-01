import type { AiProvider } from './types';
import { ruleBasedProvider } from './ruleBased';
import { localModelProvider } from './local';

export function getProvider(mode: 'rule' | 'local'): AiProvider {
  return mode === 'local' ? localModelProvider : ruleBasedProvider;
}

export { ruleBasedProvider, localModelProvider };
export type { AiProvider, AiReflection, AiEntryContext, AiThemeResult } from './types';
export { AI_TONE_NOTE } from './types';
