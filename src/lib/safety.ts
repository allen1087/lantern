/** Safety screening for reflections. Local only, never sent anywhere. */

const DISTRESS_PATTERNS: RegExp[] = [
  /\bsuicid/i,
  /\bkill(ing)? myself\b/i,
  /\bend (my|it all)\b/i,
  /\bwant to die\b/i,
  /\bbetter off dead\b/i,
  /\bself[- ]?harm/i,
  /\bhurt(ing)? myself\b/i,
  /\bcut(ting)? myself\b/i,
  /\bno reason to (live|go on)\b/i,
  /\bcan(no|')?t go on\b/i,
  /\bhopeless\b/i,
  /\bworthless\b/i,
  /\bnumb all the time\b/i,
  /\bpanic attack/i,
  /\bsevere(ly)? depress/i,
  /\bdon'?t want to be here anymore\b/i,
  /\bgiving up on (life|everything)\b/i,
];

export function suggestsDistress(text: string): boolean {
  if (!text || text.trim().length < 4) return false;
  return DISTRESS_PATTERNS.some((pattern) => pattern.test(text));
}

export const SUPPORT_NOTE = {
  title: 'A gentler response than analysis',
  body: 'What you wrote sounds heavy, and it deserves care rather than interpretation. You do not have to carry this alone. Consider reaching out to the MSU-IIT Guidance and Counseling Center through the Office of Student Affairs, or to a trusted adviser, friend, or family member today. A short conversation can be enough to begin.',
  footer:
    'If you are in immediate danger, please contact local emergency services (911) or go to the nearest emergency room. LANTERN is a reflection tool, not a counselling service.',
  actionLabel: 'Find campus support',
};

export const COUNSELING_DETAILS = [
  'MSU-IIT Guidance and Counseling Center — Office of Student Affairs, main campus',
  'Your class adviser or thesis adviser can help you arrange a confidential appointment',
  'Campus health services can connect you with counselling support',
];
