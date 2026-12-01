import type { LensId, MoodId } from '../types/models';

export interface Lens {
  id: LensId;
  name: string;
  tradition: string;
  tagline: string;
  summary: string;
  practice: string;
  accent: string;
  prompts: { text: string; focus: string }[];
}

export const LENSES: Lens[] = [
  {
    id: 'stoicism',
    name: 'Stoicism',
    tradition: 'Greco-Roman',
    tagline: 'Attend to what is yours to shape.',
    summary:
      'Stoicism teaches that judgments, not events, shape most of our distress. It practises attention to what is genuinely ours to control, the careful examination of first impressions, and a calm, socially useful response to difficulty.',
    practice: 'Morning intention, evening review, and the view from above.',
    accent: '#8FB9A8',
    prompts: [
      { text: 'What is within my control today, and what am I willing to release?', focus: 'dichotomy of control' },
      { text: 'Which impression am I treating as a fact?', focus: 'assent' },
      { text: 'If I imagine today’s difficulty in advance, what would I want my response to be?', focus: 'premeditatio malorum' },
      { text: 'Where did I act from character rather than from mood?', focus: 'virtue as habit' },
      { text: 'Whose good did my work serve today?', focus: 'justice and cosmopolitanism' },
      { text: 'What would Marcus Aurelius notice about this situation that I am missing?', focus: 'the view from above' },
      { text: 'Which small comfort am I avoiding, and what might I learn by doing without it?', focus: 'voluntary discomfort' },
      { text: 'What would it mean to love this moment as it is?', focus: 'amor fati' },
      { text: 'How might I speak to a friend facing exactly what I am facing?', focus: 'self-command' },
      { text: 'What am I postponing because I am waiting to feel ready?', focus: 'action over feeling' },
      { text: 'What did I do today that was genuinely mine to do well?', focus: 'the good use of impressions' },
      { text: 'Which opinion about me have I borrowed without examining it?', focus: 'judgment' },
      { text: 'Where is my attention right now, and where do I want it to be?', focus: 'prosoche' },
      { text: 'What does remembering that time is limited clarify for me?', focus: 'memento mori' },
      { text: 'What is one thing I did today that deserves to be carried into tomorrow?', focus: 'evening review' },
    ],
  },
  {
    id: 'confucianism',
    name: 'Confucianism',
    tradition: 'Classical Chinese',
    tagline: 'Become a person through your relationships.',
    summary:
      'Confucianism frames the ethical life as self-cultivation within relationships. Through ritual propriety (li), reciprocity (shu), and humaneness (ren), we become exemplary persons who help the family and the community flourish.',
    practice: 'Ritual attention, reciprocity, and learning in community.',
    accent: '#C9A227',
    prompts: [
      { text: 'Who in my family or community shaped the person I was today?', focus: 'filial reverence' },
      { text: 'Where did I practise reciprocity — treating another as I would want to be treated?', focus: 'shu' },
      { text: 'What small ritual helped me feel rooted today?', focus: 'li' },
      { text: 'Where did I act as an exemplary person would, even when no one was watching?', focus: 'junzi' },
      { text: 'Which relationship needs patient tending rather than correction?', focus: 'harmony' },
      { text: 'What did I learn from someone older or younger than me this week?', focus: 'learning in community' },
      { text: 'Where did I speak carelessly, and what would a fitting word have been?', focus: 'rectification of names' },
      { text: 'What does my family need from me that I have not yet offered?', focus: 'family as root' },
      { text: 'Where was I trying to win rather than to be humane?', focus: 'ren' },
      { text: 'Which habit is quietly shaping my character?', focus: 'self-cultivation' },
      { text: 'How can I make my room more hospitable to the person I am trying to become?', focus: 'environment' },
      { text: 'Which teacher or friend has been honest with me, and what did I do with their honesty?', focus: 'friendship' },
      { text: 'Where can I choose the steady middle instead of the extreme?', focus: 'zhongyong' },
      { text: 'What would it mean to keep my promises carefully this week?', focus: 'trustworthiness' },
      { text: 'Which communal occasion drew me out of myself?', focus: 'participation' },
    ],
  },
  {
    id: 'buddhism',
    name: 'Buddhism',
    tradition: 'South & East Asian',
    tagline: 'Meet this moment without adding to it.',
    summary:
      'Buddhism analyses experience as impermanent and interdependent. Through mindful awareness, kindness, and non-attachment, it invites us to meet difficulty without adding regret about the past or craving for the future.',
    practice: 'Mindful attention, loving-kindness, and letting go.',
    accent: '#E0A97B',
    prompts: [
      { text: 'What is present right now when I stop narrating?', focus: 'mindfulness' },
      { text: 'Which feeling have I been holding onto, and how does it sit in my body?', focus: 'vedana' },
      { text: 'Where am I adding a second arrow to a first, ordinary pain?', focus: 'the second arrow' },
      { text: 'What might soften if I remembered it is temporary?', focus: 'anicca' },
      { text: 'Who is difficult for me right now, and what would metta look like toward them?', focus: 'loving-kindness' },
      { text: 'Which expectation is causing more suffering than the situation itself?', focus: 'attachment' },
      { text: 'What would I do differently if striving were not the point?', focus: 'the middle way' },
      { text: 'Whose kindness have I overlooked this week?', focus: 'gratitude' },
      { text: 'What am I willing to put down, just for today?', focus: 'letting go' },
      { text: 'How did I speak about someone who was not there to answer?', focus: 'right speech' },
      { text: 'What arose and passed today that I once thought would last?', focus: 'impermanence' },
      { text: 'Where am I comparing myself, and what does comparison miss?', focus: 'contentment' },
      { text: 'What would a beginner’s mind notice here?', focus: 'beginner’s mind' },
      { text: 'How can I be patient with a process I cannot rush?', focus: 'patience' },
      { text: 'What is one way I can give without expecting a return?', focus: 'dana' },
    ],
  },
  {
    id: 'kantian',
    name: 'Kantian Ethics',
    tradition: 'Enlightenment',
    tagline: 'Act so that humanity is always an end.',
    summary:
      'Kantian ethics grounds morality in duty and dignity: act only on maxims you could will as universal law, and treat humanity in every person as an end, never merely as a means. Moral worth lies in acting from duty, not from reward.',
    practice: 'Universalizability, respect for persons, and moral courage.',
    accent: '#9FB4D8',
    prompts: [
      { text: 'What maxim am I acting on, and could I will it for everyone?', focus: 'universalizability' },
      { text: 'Where did I treat a person as a means only?', focus: 'the humanity formula' },
      { text: 'What am I doing because it is right, rather than because it feels good?', focus: 'duty' },
      { text: 'Where did I expect a reward for doing the good thing?', focus: 'moral worth' },
      { text: 'What truth am I tempted to bend, and why?', focus: 'honesty' },
      { text: 'How does my plan respect the freedom of others?', focus: 'autonomy' },
      { text: 'Which duty to myself have I neglected — developing my talents or my own wellbeing?', focus: 'imperfect duties' },
      { text: 'Where did my feelings need to be trained rather than obeyed?', focus: 'inclination and duty' },
      { text: 'What would a kingdom of ends look like in my study group?', focus: 'kingdom of ends' },
      { text: 'Which rule am I following only because everyone else does?', focus: 'enlightenment' },
      { text: 'Where did I fail to respect someone’s dignity, even quietly?', focus: 'dignity' },
      { text: 'What is the difference between legality and morality in this situation?', focus: 'setting an example' },
      { text: 'Which uncomfortable truth do I owe someone?', focus: 'candour' },
      { text: 'What am I afraid of feeling if I act morally?', focus: 'moral courage' },
      { text: 'Who is included in my “we”, and who am I leaving out?', focus: 'universal respect' },
    ],
  },
  {
    id: 'virtue',
    name: 'Virtue Ethics',
    tradition: 'Aristotelian',
    tagline: 'Ask who you are becoming.',
    summary:
      'Virtue ethics asks who we are becoming. Aristotle places flourishing (eudaimonia) in settled habits of courage, temperance, and justice, guided by practical wisdom (phronesis) that reads each particular situation well.',
    practice: 'The golden mean, role models, and habituation.',
    accent: '#D8B4A0',
    prompts: [
      { text: 'Which virtue did today ask of me, and was I equal to it?', focus: 'eudaimonia' },
      { text: 'Where is the golden mean between excess and deficiency in this situation?', focus: 'the mean' },
      { text: 'What would a person I admire do here, and why?', focus: 'role models' },
      { text: 'Which habit am I repeating out of character rather than choice?', focus: 'habituation' },
      { text: 'What does practical wisdom tell me to notice that a rule cannot?', focus: 'phronesis' },
      { text: 'What does this role — student, friend, child — call for from me?', focus: 'role ethics' },
      { text: 'Where was I reckless rather than courageous?', focus: 'courage' },
      { text: 'What am I over-indulging, and what would temperance look like?', focus: 'temperance' },
      { text: 'What kind of friend am I being?', focus: 'philia' },
      { text: 'Which anger is appropriate, and how should it be expressed?', focus: 'anger' },
      { text: 'What small good am I avoiding because it is tedious?', focus: 'perseverance' },
      { text: 'How is my present struggle connected to the person I am becoming?', focus: 'telos' },
      { text: 'Where can I give someone their fair share?', focus: 'justice' },
      { text: 'Which pleasure is worth choosing, and which is merely available?', focus: 'pleasure' },
      { text: 'What did I do today that I would be proud to repeat?', focus: 'the examined life' },
    ],
  },
];

export const LENS_MAP: Record<LensId, Lens> = LENSES.reduce(
  (acc, lens) => ({ ...acc, [lens.id]: lens }),
  {} as Record<LensId, Lens>,
);

export function getLens(id: LensId): Lens {
  return LENS_MAP[id] ?? LENSES[0];
}

/** Deterministic daily prompt rotation per lens (at least 15 prompts each). */
export function promptForDate(lens: LensId, iso: string): { text: string; focus: string } {
  const prompts = getLens(lens).prompts;
  const [y, m, d] = iso.split('-').map(Number);
  const dayIndex = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
  return prompts[Math.abs(dayIndex) % prompts.length];
}

export const MOODS: { id: MoodId; label: string; glyph: string; color: string }[] = [
  { id: 'grounded', label: 'Grounded', glyph: '◇', color: '#8FB9A8' },
  { id: 'grateful', label: 'Grateful', glyph: '✧', color: '#E3C55F' },
  { id: 'hopeful', label: 'Hopeful', glyph: '↑', color: '#9FD3B4' },
  { id: 'peaceful', label: 'Peaceful', glyph: '≈', color: '#9FB4D8' },
  { id: 'uncertain', label: 'Uncertain', glyph: '?', color: '#C9B8E0' },
  { id: 'anxious', label: 'Anxious', glyph: '∿', color: '#E0A97B' },
  { id: 'weary', label: 'Weary', glyph: '↓', color: '#A8B6CE' },
  { id: 'frustrated', label: 'Frustrated', glyph: '✕', color: '#D89A8A' },
];

export const MOOD_MAP: Record<MoodId, { label: string; glyph: string; color: string }> =
  MOODS.reduce(
    (acc, mood) => ({ ...acc, [mood.id]: mood }),
    {} as Record<MoodId, { label: string; glyph: string; color: string }>,
  );

export const TAG_SUGGESTIONS = [
  'Relationships',
  'Family',
  'Studies',
  'Identity',
  'Anxiety',
  'Gratitude',
  'Future',
  'Community',
  'Rest',
  'Technology',
  'Faith',
  'Justice',
  'Money',
  'Loss',
  'Joy',
  'Conflict',
  'Service',
  'Loneliness',
  'Hope',
  'Discipline',
];
