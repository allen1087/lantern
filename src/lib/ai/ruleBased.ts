import { getLens } from '../../data/lenses';
import type { MoodId } from '../../types/models';
import type { AiEntryContext, AiProvider, AiReflection, AiThemeResult } from './types';
import { suggestsDistress } from '../safety';

const MOOD_OPENERS: Record<MoodId, string[]> = {
  grounded: ['There is a steadiness in what you wrote.', 'You sound settled today, even with the work still open.'],
  grateful: ['Gratitude shows up here without being forced.', 'Something was received today, and you noticed it.'],
  hopeful: ['Hope appears here as a practice rather than a mood.', 'You are looking forward without pretending the difficulty away.'],
  peaceful: ['There is quiet in this entry, and it seems earned.', 'You found a little room to breathe today.'],
  uncertain: ['Not knowing is doing real work in this entry.', 'You are holding an open question rather than rushing it closed.'],
  anxious: ['You named the worry plainly, which takes some care.', 'There is a lot of movement in this entry, and you are watching it rather than being carried by it.'],
  weary: ['Tiredness is part of this entry, and it does not need to be argued with.', 'You are writing from a low reserve today, and still writing.'],
  frustrated: ['The friction here is specific, not vague.', 'Something got under your skin, and you are looking at it closely.'],
};

const MOOD_NOTES: Record<MoodId, string> = {
  grounded: 'Grounded days are good days to notice which habits produced the steadiness.',
  grateful: 'Gratitude is easier to keep when you can name what made it possible.',
  hopeful: 'Hope tends to survive on small, repeatable actions more than on resolve.',
  peaceful: 'Quiet is worth protecting, even briefly, from the next urgent thing.',
  uncertain: 'Uncertainty is often a sign that a question is still genuinely open.',
  anxious: 'Anxiety narrows attention; naming one next step usually widens it again.',
  weary: 'Rest is part of the practice, not a failure of it.',
  frustrated: 'Frustration usually points at something you care about, which is worth noticing too.',
};

/** Themes recognised from wording plus tags, all computed locally. */
const THEME_LEXICON: Record<string, string[]> = {
  Relationships: [
    'friend', 'friends', 'classmate', 'groupmate', 'roommate', 'partner', 'conversation',
    'kaibigan', 'batchmate', 'orgmate',
  ],
  Family: ['family', 'mother', 'father', 'mama', 'papa', 'parent', 'sister', 'brother', 'lola', 'lolo', 'home'],
  Studies: [
    'class', 'thesis', 'exam', 'grade', 'professor', 'deadline', 'study', 'studies', 'academic',
    'defense', 'recitation', 'school', 'chapter', 'draft', 'requirement',
  ],
  'Self and identity': [
    'who i am', 'identity', 'myself', 'self-worth', 'comparison', 'impostor', 'belong',
    'version of me', 'worth',
  ],
  'Anxiety and worry': ['anxious', 'anxiety', 'nervous', 'worry', 'worried', 'overwhelm', 'dread', 'panic', 'afraid', 'fear'],
  'Rest and health': ['sleep', 'tired', 'weary', 'rest', 'exhausted', 'walk', 'breath', 'silence', 'quiet'],
  'Technology and attention': ['phone', 'algorithm', 'feed', 'scroll', 'screen', 'online', 'app', 'notification', 'social media'],
  'Justice and fairness': ['unfair', 'justice', 'fair', 'privilege', 'policy', 'rights', 'dignity', 'injustice', 'distribution'],
  'Faith and meaning': ['faith', 'god', 'prayer', 'meaning', 'spiritual', 'church', 'sacred', 'hope'],
  'Community and service': ['community', 'barangay', 'volunteer', 'service', 'pantry', 'neighbour', 'neighbor', 'campus'],
  Money: ['money', 'allowance', 'tuition', 'budget', 'expensive', 'afford', 'financial'],
  'Conflict and repair': ['argument', 'conflict', 'fight', 'misunderstanding', 'apology', 'apologise', 'apologize', 'tension'],
};

function hashString(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function pick<T>(items: T[], seed: number, offset = 0): T {
  return items[(seed + offset) % items.length];
}

function firstClause(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const candidate = sentences.find((s) => s.length > 24) ?? cleaned;
  return candidate.length > 150 ? `${candidate.slice(0, 147).trimEnd()}…` : candidate;
}

function themeHits(text: string): { theme: string; score: number }[] {
  const lower = ` ${text.toLowerCase()} `;
  return Object.entries(THEME_LEXICON)
    .map(([theme, words]) => ({
      theme,
      score: words.reduce((acc, word) => (lower.includes(word) ? acc + 1 : acc), 0),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);
}

export class RuleBasedProvider implements AiProvider {
  id = 'rule' as const;
  label = 'Offline templates';
  description =
    'Composes a short reflective note from your lens, mood and themes. Runs instantly with no download and no network.';
  requiresDownload = false;

  isReady(): boolean {
    return true;
  }

  async reflect(context: AiEntryContext): Promise<AiReflection> {
    if (suggestsDistress(`${context.body} ${context.review ?? ''}`)) {
      throw new Error('safety');
    }
    const lens = context.lens ?? getLens('stoicism');
    const seed = hashString(context.body + context.mood + context.lens.id);
    const opener = pick(MOOD_OPENERS[context.mood], seed);
    const focus = lens.prompts[seed % lens.prompts.length].focus;
    const clause = firstClause(context.body);
    const observations = [
      `You wrote that ${clause.charAt(0).toLowerCase()}${clause.slice(1)} Reading it through ${lens.name.toLowerCase()}, the thread worth following is ${focus}.`,
      `${lens.name} would not ask you to solve this today. It might ask you to notice how you are holding it — and your entry already begins that work.`,
      `The detail that stands out is this: “${clause}” In ${lens.name.toLowerCase()}, that is less a conclusion than a place to practise ${focus}.`,
    ];
    const question = lens.prompts[seed % lens.prompts.length].text;
    const closing = pick(
      [
        `One gentle question for tomorrow: ${question}`,
        `If you return to this tomorrow, you might start from: ${question}`,
        `No need to answer now. Carry this lightly: ${question}`,
      ],
      seed,
      3,
    );
    return {
      text: [opener, pick(observations, seed, 1), MOOD_NOTES[context.mood], closing].join(' '),
      provider: this.label,
    };
  }

  async detectThemes(text: string, fallbackTags: string[] = []): Promise<AiThemeResult> {
    const hits = themeHits(text).slice(0, 3).map((entry) => entry.theme);
    const tagThemes = fallbackTags.slice(0, 2);
    const themes = Array.from(new Set([...hits, ...tagThemes])).slice(0, 4);
    return { themes, provider: this.label };
  }
}

export const ruleBasedProvider = new RuleBasedProvider();
