import { db, DEFAULT_SETTINGS, SEED_KEY, SETTINGS_KEY } from '../lib/db';
import type {
  Annotation,
  Area,
  Assignment,
  Bookmark,
  Entry,
  Post,
  ReviewComment,
  Submission,
  Thesis,
  Thread,
  User,
} from '../types/models';
import { addDays, isoDate, uid } from '../lib/utils';

export const SEED_VERSION = 'lantern-seed-1';

const today = isoDate();

/** Timestamp N days ago at a given local hour. */
function at(daysAgo: number, hour = 20, minute = 10): string {
  const [y, m, d] = addDays(today, -daysAgo).split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute).toISOString();
}

function future(daysAhead: number): string {
  return addDays(today, daysAhead);
}

const users: User[] = [
  {
    id: 'u_s1',
    name: 'Amara Villanueva',
    email: 'amara.villanueva@msu-iit.edu.ph',
    role: 'student',
    program: 'BS Philosophy IV',
    department: 'Philosophy',
    adviserId: 'u_f1',
    active: true,
    createdAt: '2022-08-01T08:00:00.000Z',
  },
  {
    id: 'u_s2',
    name: 'Kenji Sarmiento',
    email: 'kenji.sarmiento@msu-iit.edu.ph',
    role: 'student',
    program: 'BS Philosophy III',
    department: 'Philosophy',
    adviserId: 'u_f1',
    active: true,
    createdAt: '2023-08-01T08:00:00.000Z',
  },
  {
    id: 'u_s3',
    name: 'Liza Bacalso',
    email: 'liza.bacalso@msu-iit.edu.ph',
    role: 'student',
    program: 'BS Philosophy II',
    department: 'Philosophy',
    adviserId: 'u_f2',
    active: true,
    createdAt: '2024-08-01T08:00:00.000Z',
  },
  {
    id: 'u_f1',
    name: 'Prof. Elias Marapao',
    email: 'elias.marapao@msu-iit.edu.ph',
    role: 'faculty',
    title: 'Associate Professor',
    department: 'Philosophy',
    active: true,
    createdAt: '2011-06-01T08:00:00.000Z',
  },
  {
    id: 'u_f2',
    name: 'Prof. Teresa Lumactod',
    email: 'teresa.lumactod@msu-iit.edu.ph',
    role: 'faculty',
    title: 'Assistant Professor',
    department: 'Philosophy',
    active: true,
    createdAt: '2015-06-01T08:00:00.000Z',
  },
  {
    id: 'u_f3',
    name: 'Prof. Ramon Futalan',
    email: 'ramon.futalan@msu-iit.edu.ph',
    role: 'faculty',
    title: 'Professor',
    department: 'Philosophy',
    active: true,
    createdAt: '2004-06-01T08:00:00.000Z',
  },
  {
    id: 'u_a1',
    name: 'Ma. Cristina Abellana',
    email: 'cristina.abellana@msu-iit.edu.ph',
    role: 'admin',
    title: 'Department Chair',
    department: 'Philosophy',
    active: true,
    createdAt: '2008-06-01T08:00:00.000Z',
  },
  {
    id: 'u_a2',
    name: 'Jomar Tabilon',
    email: 'jomar.tabilon@msu-iit.edu.ph',
    role: 'admin',
    title: 'Records Officer',
    department: 'Philosophy',
    active: true,
    createdAt: '2019-06-01T08:00:00.000Z',
  },
  {
    id: 'u_a3',
    name: 'Grace Roa',
    email: 'grace.roa@msu-iit.edu.ph',
    role: 'admin',
    title: 'Repository Administrator',
    department: 'Philosophy',
    active: true,
    createdAt: '2021-06-01T08:00:00.000Z',
  },
  {
    id: 'u_s4',
    name: 'Gabrielle Joyce Abundiente',
    email: 'gab_abundiente@my.iit.edu.ph',
    role: 'student',
    program: 'BS Philosophy II',
    department: 'Philosophy',
    adviserId: 'u_a4',
    active: true,
    createdAt: '2025-08-01T08:00:00.000Z',
  },
  {
    id: 'u_a4',
    name: 'Richard Allen Abundiente',
    email: 'allenabundiente@gmail.com',
    role: 'admin',
    title: 'Department Administrator',
    department: 'Philosophy',
    active: true,
    createdAt: '2026-01-12T08:00:00.000Z',
  },
];

const areas: Area[] = [
  { id: 'ethics', name: 'Ethics', description: 'Moral theory, applied ethics, and the good life.' },
  { id: 'logic', name: 'Logic', description: 'Argument, inference, formal systems and their limits.' },
  { id: 'metaphysics', name: 'Metaphysics', description: 'Being, personhood, time, and reality.' },
  { id: 'epistemology', name: 'Epistemology', description: 'Knowledge, testimony, and epistemic justice.' },
  {
    id: 'political',
    name: 'Political Philosophy',
    description: 'Justice, recognition, governance, and community.',
  },
  {
    id: 'technology',
    name: 'Philosophy of Technology',
    description: 'Algorithms, mediation, and the digital lifeworld.',
  },
  { id: 'aesthetics', name: 'Aesthetics', description: 'Art, beauty, perception, and the contemplative image.' },
];

const theses: Thesis[] = [
  {
    id: 't_1',
    title: 'The Ethics of Care in Philippine Community Pantries: A Virtue-Ethical Reading',
    authorName: 'Liza Bacalso',
    authorId: 'u_s3',
    year: 2024,
    adviser: 'Prof. Teresa Lumactod',
    adviserId: 'u_f2',
    abstract:
      'Community pantries emerged during the pandemic as small acts of mutual aid. Reading them through Aristotle’s account of philia and the virtue of generosity, this thesis argues that care is not a sentiment but a practice — one that communities cultivate through shared habits rather than crisis alone. It closes with a proposal for how barangay-level initiatives might sustain that practice beyond emergency conditions.',
    keywords: ['care ethics', 'virtue ethics', 'community pantry', 'mutual aid', 'philia'],
    areaId: 'ethics',
    lens: 'virtue',
    status: 'published',
    access: 'public',
    course: 'Phil 195: Undergraduate Thesis',
    createdAt: '2023-11-02T09:00:00.000Z',
    submittedAt: '2024-03-12T09:00:00.000Z',
    publishedAt: '2024-06-18T09:00:00.000Z',
    updatedAt: '2024-06-18T09:00:00.000Z',
  },
  {
    id: 't_2',
    title: 'Reclaiming Loob: Interiority and Relational Personhood in Filipino Moral Life',
    authorName: 'Marisol T. Dapiton',
    year: 2021,
    adviser: 'Prof. Ramon Futalan',
    adviserId: 'u_f3',
    abstract:
      'This study retrieves the Filipino notion of loob as a resource for moral philosophy. Against readings that treat interiority as quietism, it argues that loob names a relational depth — the seat of obligation, kapwa, and deliberative conscience — that grounds public engagement. Placing loob in dialogue with the Confucian relational self clarifies how interiority and community co-constitute one another.',
    keywords: ['loob', 'kapwa', 'relational self', 'Confucianism', 'Filipino philosophy'],
    areaId: 'metaphysics',
    lens: 'confucianism',
    status: 'published',
    access: 'department',
    createdAt: '2020-10-05T09:00:00.000Z',
    submittedAt: '2021-03-01T09:00:00.000Z',
    publishedAt: '2021-07-09T09:00:00.000Z',
    updatedAt: '2021-07-09T09:00:00.000Z',
  },
  {
    id: 't_3',
    title: 'Algorithmic Feeds and the Erosion of Deliberation: A Kantian Critique',
    authorName: 'Kenji Sarmiento',
    authorId: 'u_s2',
    year: 2026,
    adviser: 'Prof. Elias Marapao',
    adviserId: 'u_f1',
    abstract:
      'Recommender systems do not merely show us content; they shape the conditions under which we form judgments. Drawing on Kant’s account of autonomy and public reason, this thesis argues that engagement-optimised feeds undermine the reciprocity required for moral deliberation. It proposes a set of design obligations grounded in respect for persons rather than in user consent alone.',
    keywords: ['algorithmic recommendation', 'autonomy', 'Kant', 'public reason', 'design ethics'],
    areaId: 'technology',
    lens: 'kantian',
    status: 'published',
    access: 'public',
    course: 'Phil 196: Thesis II',
    createdAt: '2025-06-11T09:00:00.000Z',
    submittedAt: '2026-03-20T09:00:00.000Z',
    publishedAt: '2026-08-02T09:00:00.000Z',
    updatedAt: '2026-08-02T09:00:00.000Z',
  },
  {
    id: 't_4',
    title: 'Stoic Resilience or Spiritual Bypass? Reading Epictetus in the Age of Burnout',
    authorName: 'Amara Villanueva',
    authorId: 'u_s1',
    year: 2023,
    adviser: 'Prof. Elias Marapao',
    adviserId: 'u_f1',
    abstract:
      'Stoicism is increasingly recruited by productivity culture as a technique for enduring overwork. This thesis distinguishes Epictetus’s discipline of judgment from contemporary “grindset” appropriations, arguing that the dichotomy of control is a claim about agency, not an instruction to tolerate unjust conditions. It offers criteria for telling resilience apart from avoidance.',
    keywords: ['Stoicism', 'burnout', 'Epictetus', 'resilience', 'spiritual bypass'],
    areaId: 'ethics',
    lens: 'stoicism',
    status: 'published',
    access: 'public',
    createdAt: '2022-09-14T09:00:00.000Z',
    submittedAt: '2023-03-15T09:00:00.000Z',
    publishedAt: '2023-07-21T09:00:00.000Z',
    updatedAt: '2023-07-21T09:00:00.000Z',
  },
  {
    id: 't_5',
    title: 'Dependent Origination and Ecological Responsibility: A Buddhist Response to Climate Anxiety',
    authorName: 'Anselmo C. Reyes',
    year: 2022,
    adviser: 'Prof. Teresa Lumactod',
    adviserId: 'u_f2',
    abstract:
      'Climate anxiety often oscillates between paralysis and frantic control. Through the Buddhist teaching of dependent origination (paticca-samuppada), this thesis reframes ecological responsibility as responsive presence rather than guilt-driven mastery. It argues that non-attachment, properly understood, sustains rather than weakens long-term environmental commitment.',
    keywords: ['Buddhism', 'dependent origination', 'climate anxiety', 'environmental ethics', 'non-attachment'],
    areaId: 'ethics',
    lens: 'buddhism',
    status: 'published',
    access: 'public',
    createdAt: '2021-08-19T09:00:00.000Z',
    submittedAt: '2022-03-04T09:00:00.000Z',
    publishedAt: '2022-06-30T09:00:00.000Z',
    updatedAt: '2022-06-30T09:00:00.000Z',
  },
  {
    id: 't_6',
    title: 'The Rigid Rule and the Living Case: Phronesis in Clinical Ethics Consultation',
    authorName: 'Iris Manalo',
    year: 2020,
    adviser: 'Prof. Ramon Futalan',
    adviserId: 'u_f3',
    abstract:
      'Clinical ethics committees often rely on principlism to resolve disagreement. This thesis argues that principles underdetermine judgment at the bedside, and that Aristotelian phronesis — practical wisdom cultivated through apprenticeship and narrative attention — is required to perceive what a case actually asks. It develops a modest account of how such wisdom might be taught.',
    keywords: ['phronesis', 'clinical ethics', 'principlism', 'practical wisdom', 'narrative ethics'],
    areaId: 'ethics',
    lens: 'virtue',
    status: 'published',
    access: 'embargoed',
    embargoUntil: '2027-06-30',
    createdAt: '2019-07-08T09:00:00.000Z',
    submittedAt: '2020-03-10T09:00:00.000Z',
    publishedAt: '2020-07-15T09:00:00.000Z',
    updatedAt: '2020-07-15T09:00:00.000Z',
  },
  {
    id: 't_7',
    title: 'Testimony, Epistemic Injustice, and the Student Voice in University Governance',
    authorName: 'Amara Villanueva',
    authorId: 'u_s1',
    year: 2026,
    adviser: 'Prof. Elias Marapao',
    adviserId: 'u_f1',
    abstract:
      'Student consultations are frequently treated as data-gathering rather than testimony. Using Miranda Fricker’s account of testimonial injustice, this study asks what is lost when students are heard as stakeholders but not as knowers. It proposes a testimonial model for department-level policy consultation.',
    keywords: ['epistemic injustice', 'testimony', 'student governance', 'Fricker', 'higher education'],
    areaId: 'epistemology',
    lens: 'virtue',
    status: 'under_review',
    access: 'public',
    course: 'Phil 196: Thesis II',
    createdAt: '2025-11-05T09:00:00.000Z',
    submittedAt: '2026-11-10T09:00:00.000Z',
    updatedAt: '2026-11-18T09:00:00.000Z',
  },
  {
    id: 't_8',
    title: 'The Ethical Limits of Formal Consistency: Kant, Frege, and the Grounding of Logic',
    authorName: 'Carlo Mendoza',
    year: 2019,
    adviser: 'Prof. Ramon Futalan',
    adviserId: 'u_f3',
    abstract:
      'Logical systems are often presented as ethically neutral. This thesis reconstructs the Kantian and Fregean grounds of formal consistency and argues that the demand for consistency is itself a normative commitment with moral entailments — particularly when consistency is used to silence disagreement.',
    keywords: ['logic', 'Kant', 'Frege', 'normativity', 'consistency'],
    areaId: 'logic',
    lens: 'kantian',
    status: 'published',
    access: 'public',
    createdAt: '2018-08-11T09:00:00.000Z',
    submittedAt: '2019-03-08T09:00:00.000Z',
    publishedAt: '2019-06-22T09:00:00.000Z',
    updatedAt: '2019-06-22T09:00:00.000Z',
  },
  {
    id: 't_9',
    title: 'Recognition and Redistribution in MSU-IIT Access Policies: A Political-Philosophical Inquiry',
    authorName: 'Kenji Sarmiento',
    authorId: 'u_s2',
    year: 2026,
    adviser: 'Prof. Elias Marapao',
    adviserId: 'u_f1',
    abstract:
      'Access programmes often answer distributive questions while leaving recognition unaddressed. Through Axel Honneth and Nancy Fraser, this thesis examines how scholarship policies can unintentionally misrecognise the students they serve. It argues for a two-dimensional account of access that treats dignity as a policy variable.',
    keywords: ['recognition', 'redistribution', 'higher education', 'Fraser', 'Honneth'],
    areaId: 'political',
    lens: 'kantian',
    status: 'submitted',
    access: 'public',
    course: 'Phil 196: Thesis II',
    createdAt: '2026-06-02T09:00:00.000Z',
    submittedAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
  },
  {
    id: 't_10',
    title: 'The Aesthetics of the Lantern: Light, Attention, and the Contemplative Life',
    authorName: 'Liza Bacalso',
    authorId: 'u_s3',
    year: 2026,
    adviser: 'Prof. Teresa Lumactod',
    adviserId: 'u_f2',
    abstract:
      'Why does a small light hold attention so completely? This essay reads the lantern as an aesthetic object that trains a particular kind of awareness — steady, unforced, and communal. Drawing on Buddhist accounts of attention and Kantian disinterestedness, it proposes that contemplative images teach the virtues of looking slowly.',
    keywords: ['aesthetics', 'attention', 'contemplation', 'Buddhism', 'Kant'],
    areaId: 'aesthetics',
    lens: 'buddhism',
    status: 'approved',
    access: 'department',
    course: 'Phil 196: Thesis II',
    createdAt: '2025-09-01T09:00:00.000Z',
    submittedAt: '2026-10-14T09:00:00.000Z',
    updatedAt: '2026-11-22T09:00:00.000Z',
  },
  {
    id: 't_11',
    title: 'Confucian Filial Piety as a Framework for Intergenerational Justice in the Philippines',
    authorName: 'Rowena Salazar',
    year: 2018,
    adviser: 'Prof. Ramon Futalan',
    adviserId: 'u_f3',
    abstract:
      'Filial piety is often reduced to deference. This thesis recovers the Analects’ account of filial responsibility as a practice of mutual moral formation, then asks whether it can ground obligations to future generations. It argues that Confucian role ethics offers a relational alternative to contractarian intergenerational justice.',
    keywords: ['Confucianism', 'filial piety', 'intergenerational justice', 'role ethics', 'family'],
    areaId: 'political',
    lens: 'confucianism',
    status: 'published',
    access: 'department',
    createdAt: '2017-08-04T09:00:00.000Z',
    submittedAt: '2018-03-06T09:00:00.000Z',
    publishedAt: '2018-06-28T09:00:00.000Z',
    updatedAt: '2018-06-28T09:00:00.000Z',
  },
  {
    id: 't_12',
    title: 'Moral Luck and Academic Merit: Rethinking Grading as Distributive Justice',
    authorName: 'Amara Villanueva',
    authorId: 'u_s1',
    year: 2026,
    adviser: 'Prof. Elias Marapao',
    adviserId: 'u_f1',
    abstract:
      'Grades are presented as measures of effort and ability. This thesis uses Bernard Williams and Thomas Nagel on moral luck to ask how much of academic achievement is genuinely attributable to the student. It explores whether a luck-egalitarian account of assessment is practicable in a philosophy department.',
    keywords: ['moral luck', 'grading', 'distributive justice', 'Nagel', 'assessment'],
    areaId: 'ethics',
    lens: 'virtue',
    status: 'draft',
    access: 'department',
    course: 'Phil 196: Thesis II',
    createdAt: '2026-10-20T09:00:00.000Z',
    updatedAt: '2026-11-24T09:00:00.000Z',
  },
];

interface EntrySeed {
  id: string;
  student: string;
  daysAgo: number;
  lens: Entry['lens'];
  title: string;
  body: string;
  mood: Entry['mood'];
  tags: string[];
  prompt: string;
  intention: string;
  review: string;
  shared?: boolean;
  assignmentId?: string;
  aiNote?: string;
  reframe?: { lens: Entry['lens']; text: string };
}

const entrySeeds: EntrySeed[] = [
  {
    id: 'e_1',
    student: 'u_s1',
    daysAgo: 0,
    lens: 'stoicism',
    title: 'The part that is mine',
    body: 'Our thesis defense schedule moved again, and I noticed how quickly I turned a timetable into a verdict about my whole semester. The part that is mine is the revision, not the calendar. I reread the section on testimonial injustice and found one paragraph that finally says what I meant. That small clarity is enough for today.',
    mood: 'grounded',
    tags: ['Studies', 'Hope', 'Discipline'],
    prompt: 'What is within my control today, and what am I willing to release?',
    intention: 'Give the second chapter one honest hour before checking messages.',
    review: 'I did the hour. I also spent twenty minutes worrying about the schedule, which is fine — attention wanders, it can come back.',
    aiNote:
      'You are separating what you can shape from what you cannot, without pretending the uncertainty is small. Perhaps the revision is also a way of keeping faith with the question rather than the deadline.',
  },
  {
    id: 'e_2',
    student: 'u_s1',
    daysAgo: 1,
    lens: 'buddhism',
    title: 'Second arrow, again',
    body: 'A classmate made a comment about my draft that stung. The first hurt was the comment. The second was the story I built around it — that I am behind, that everyone else already understands. I sat with the sting for a while instead of arguing with it in my head. By evening the comment looked like useful information from someone who had read closely.',
    mood: 'uncertain',
    tags: ['Studies', 'Relationships', 'Identity'],
    prompt: 'Where am I adding a second arrow to a first, ordinary pain?',
    intention: 'Listen to feedback before defending anything.',
    review: 'I still drafted a reply in my head. I did not send it. That counts as practice.',
    shared: true,
  },
  {
    id: 'e_3',
    student: 'u_s1',
    daysAgo: 2,
    lens: 'virtue',
    title: 'What a good reader would do',
    body: 'I keep asking whether my argument is good enough. Today I asked a different question: what would a careful reader do here? She would notice that my third section assumes what it is trying to prove. So I marked it, and the whole chapter became more honest. Character might be easier to practise in small reading habits than in big resolutions.',
    mood: 'hopeful',
    tags: ['Studies', 'Discipline', 'Hope'],
    prompt: 'What would a person I admire do here, and why?',
    intention: 'Read my own draft as if a stranger wrote it.',
    review: 'Stranger-reading worked. I found two more assumptions and one sentence I actually like.',
    shared: true,
  },
  {
    id: 'e_4',
    student: 'u_s1',
    daysAgo: 3,
    lens: 'kantian',
    title: 'Respect in a group chat',
    body: 'Our group chat turned a disagreement about citations into a contest of who cared more. I typed something sharp and deleted it. The question that helped was simple: does this message treat the person as someone whose reasons matter? I rewrote it as a question rather than a correction. The conversation cooled within minutes.',
    mood: 'peaceful',
    tags: ['Relationships', 'Conflict', 'Studies'],
    prompt: 'Where did I treat a person as a means only?',
    intention: 'Ask before correcting.',
    review: 'I asked. Kiko answered properly and we fixed the reference in five minutes.',
    shared: true,
    assignmentId: 'a_1',
  },
  {
    id: 'e_5',
    student: 'u_s1',
    daysAgo: 4,
    lens: 'confucianism',
    title: 'A call home',
    body: 'Mama asked whether I was eating. I almost gave the automatic answer. Instead I told her about the defense date and how nervous I am. She listened and then told me about her own first presentation at work. There is a kind of reassurance that only comes from being treated as a person inside a family rather than as a student with a deadline.',
    mood: 'grateful',
    tags: ['Family', 'Hope', 'Identity'],
    prompt: 'What does my family need from me that I have not yet offered?',
    intention: 'Call home without a reason.',
    review: 'No reason needed. She had been waiting for the call.',
  },
  {
    id: 'e_6',
    student: 'u_s1',
    daysAgo: 5,
    lens: 'stoicism',
    title: 'A quiet failure',
    body: 'I missed a deadline for a minor requirement. Nothing collapsed. I told myself the honest story: I misjudged the time, I apologised, I submitted it late. The drama I attached to it was heavier than the consequence. It is strange how much energy goes into rehearsing a disaster that never arrives.',
    mood: 'weary',
    tags: ['Studies', 'Anxiety', 'Rest'],
    prompt: 'Which impression am I treating as a fact?',
    intention: 'Tell the truth about what I did and move on.',
    review: 'I told the truth. Prof was kind. I slept earlier than usual.',
  },
  {
    id: 'e_7',
    student: 'u_s1',
    daysAgo: 6,
    lens: 'buddhism',
    title: 'Walking without headphones',
    body: 'I walked to the canteen without headphones and noticed how loud my head is. Not in a bad way — just busy. The breeze on the walkway was doing more for me than the podcast would have. I am learning that attention is not a project I have to complete; sometimes it is just returning to the next step.',
    mood: 'peaceful',
    tags: ['Rest', 'Gratitude', 'Studies'],
    prompt: 'What is present right now when I stop narrating?',
    intention: 'One walk without input.',
    review: 'Did it twice. The second time I forgot to notice. Also fine.',
  },
  {
    id: 'e_8',
    student: 'u_s1',
    daysAgo: 8,
    lens: 'virtue',
    title: 'The friend I am being',
    body: 'Ysa has been quiet all week. I kept meaning to ask and kept postponing it because I did not know what to say. Today I asked anyway. We talked for an hour, mostly about nothing. Aristotle says friendship is a shared life; I think it also means being reachable when you have no elegant words.',
    mood: 'grateful',
    tags: ['Relationships', 'Community', 'Gratitude'],
    prompt: 'What kind of friend am I being?',
    intention: 'Ask Ysa how she actually is.',
    review: 'Asked. Listened. Did not try to fix anything.',
  },
  {
    id: 'e_9',
    student: 'u_s1',
    daysAgo: 10,
    lens: 'kantian',
    title: 'A small dishonesty',
    body: 'I said I had read an article I had only skimmed. It was a small thing, said to avoid a longer conversation. Later I came back to it: I treated my classmate’s time as less important than my convenience. I sent a message clarifying what I had actually read. Being caught would not have bothered me as much as knowing does.',
    mood: 'anxious',
    tags: ['Studies', 'Identity', 'Relationships'],
    prompt: 'Which uncomfortable truth do I owe someone?',
    intention: 'Admit when I have only skimmed.',
    review: 'Admitted it. Nothing dramatic happened, which is the point.',
  },
  {
    id: 'e_10',
    student: 'u_s1',
    daysAgo: 13,
    lens: 'confucianism',
    title: 'Learning to receive corrections',
    body: 'My adviser returned my chapter with more marks than I expected. My first instinct was to explain. I remembered the Analects line about learning without thinking of food — not because it is noble, but because it names something true about being absorbed. I read the comments twice before answering. Two of them were exactly right.',
    mood: 'uncertain',
    tags: ['Studies', 'Identity', 'Discipline'],
    prompt: 'Which teacher or friend has been honest with me, and what did I do with their honesty?',
    intention: 'Read all comments before replying to any.',
    review: 'I read them twice. I still feel exposed, but the work is better.',
  },
  {
    id: 'e_11',
    student: 'u_s2',
    daysAgo: 1,
    lens: 'kantian',
    title: 'The feed that chose for me',
    body: 'I noticed I had been scrolling for forty minutes and could not remember choosing to start. The strange part is not the time; it is how the app seemed to know which version of me to flatter. If autonomy means giving myself a law, someone else has been writing parts of it. I deleted the app for a day. The quiet was uncomfortable, which is information.',
    mood: 'uncertain',
    tags: ['Technology', 'Identity', 'Anxiety'],
    prompt: 'Which rule am I following only because everyone else does?',
    intention: 'Keep the phone in my bag during thesis hours.',
    review: 'Kept it away for two hours. Then checked it immediately. Honest, at least.',
    shared: true,
  },
  {
    id: 'e_12',
    student: 'u_s2',
    daysAgo: 2,
    lens: 'stoicism',
    title: 'A defense I cannot rehearse',
    body: 'The panel might ask the question I am afraid of. I can prepare the argument, not the room. Tonight I wrote the three questions I least want to hear and answered each badly, out loud. It was humbling and useful. The fear did not disappear; it just became a smaller part of the preparation.',
    mood: 'anxious',
    tags: ['Studies', 'Anxiety', 'Future'],
    prompt: 'If I imagine today’s difficulty in advance, what would I want my response to be?',
    intention: 'Answer the worst question out loud before sleeping.',
    review: 'Answered it three times. It got less frightening by the third.',
  },
  {
    id: 'e_13',
    student: 'u_s2',
    daysAgo: 4,
    lens: 'virtue',
    title: 'Group work and fair shares',
    body: 'I did more than my share in the group paper and let everyone know it. Reading it back, the annoyance was not about workload; it was about wanting credit. Courage would have been naming the imbalance early. I sent a message tonight proposing how to split the last section, without the tone.',
    mood: 'frustrated',
    tags: ['Studies', 'Conflict', 'Relationships'],
    prompt: 'Where can I give someone their fair share?',
    intention: 'Name the division of work early.',
    review: 'Sent the message. Everyone agreed within an hour.',
    shared: true,
    assignmentId: 'a_1',
  },
  {
    id: 'e_14',
    student: 'u_s2',
    daysAgo: 7,
    lens: 'buddhism',
    title: 'Not every thought is news',
    body: 'A thought arrived that my thesis was worthless. I watched it instead of obeying it. Then I made coffee and edited one paragraph. By noon the thought had mostly gone. I am not sure it was ever an accurate report; it was weather.',
    mood: 'weary',
    tags: ['Studies', 'Anxiety', 'Discipline'],
    prompt: 'What would a beginner’s mind notice here?',
    intention: 'Edit one paragraph before judging the whole.',
    review: 'One paragraph turned into three. Weather passed.',
  },
  {
    id: 'e_15',
    student: 'u_s2',
    daysAgo: 9,
    lens: 'kantian',
    title: 'Respect in disagreement',
    body: 'I argued with my father about something political and found myself using the same dismissive line I hate from comment sections. Kant’s humanity formula is harder in a kitchen than in an essay. I apologised for the tone without conceding the argument. He noticed, and we actually kept talking.',
    mood: 'uncertain',
    tags: ['Family', 'Conflict', 'Justice'],
    prompt: 'Where did I fail to respect someone’s dignity, even quietly?',
    intention: 'Argue with reasons, not labels.',
    review: 'Tone repaired. Disagreement still there. Conversation still going.',
  },
  {
    id: 'e_16',
    student: 'u_s2',
    daysAgo: 12,
    lens: 'stoicism',
    title: 'The view from above',
    body: 'I tried the exercise on the way home: the city, the campus, the thousands of people each carrying a difficult day. My deadline got smaller without becoming unimportant. There is a kind of peace in scale that does not excuse me from the work. It just removes the spotlight.',
    mood: 'peaceful',
    tags: ['Hope', 'Rest', 'Identity'],
    prompt: 'What would Marcus Aurelius notice about this situation that I am missing?',
    intention: 'Walk home without rehearsing the day.',
    review: 'Looked at the sky. Forgot the deadline for ten minutes.',
  },
  {
    id: 'e_17',
    student: 'u_s3',
    daysAgo: 3,
    lens: 'virtue',
    title: 'Beginning again',
    body: 'I came back to my journal after two weeks. The gap used to feel like a failure. Reading the last entry, I noticed I had actually kept its intention without writing about it. Maybe the practice is not the streak but the returning.',
    mood: 'hopeful',
    tags: ['Identity', 'Hope', 'Discipline'],
    prompt: 'Which habit am I repeating out of character rather than choice?',
    intention: 'Write for five minutes, not for the perfect entry.',
    review: 'Five minutes became fifteen. Glad I returned.',
  },
  {
    id: 'e_18',
    student: 'u_s3',
    daysAgo: 6,
    lens: 'buddhism',
    title: 'The lantern in the lobby',
    body: 'Someone left a small lantern on the department table, unlit. I kept looking at it between classes. It reminded me of the thesis I want to write about attention. Beauty might be less about objects and more about the willingness to keep looking.',
    mood: 'peaceful',
    tags: ['Gratitude', 'Studies', 'Faith'],
    prompt: 'What is present right now when I stop narrating?',
    intention: 'Notice one object properly today.',
    review: 'The lantern. Its glass is slightly dusty. I still like it.',
    shared: true,
  },
  {
    id: 'e_19',
    student: 'u_s3',
    daysAgo: 11,
    lens: 'confucianism',
    title: 'Ritual as re-entry',
    body: 'I have been finding it hard to begin work. I made a small ritual: clear the desk, light nothing, open the same notebook, write the date. It sounds trivial, but the repetition tells my body this time is different. Confucius would probably say the form is doing some of the moral work.',
    mood: 'grounded',
    tags: ['Discipline', 'Rest', 'Studies'],
    prompt: 'What small ritual helped me feel rooted today?',
    intention: 'Rehearse the desk ritual at 7pm.',
    review: 'Did it. Wrote a page that might become a section.',
  },
  {
    id: 'e_20',
    student: 'u_s3',
    daysAgo: 14,
    lens: 'kantian',
    title: 'A rule I would not universalise',
    body: 'I was tempted to skip a consultation with the first-year students because my own reading was behind. If everyone did that, the consultation would quietly disappear. I went. It was not especially profound, but it was owed, and being owed is sometimes the whole point.',
    mood: 'weary',
    tags: ['Service', 'Community', 'Studies'],
    prompt: 'What maxim am I acting on, and could I will it for everyone?',
    intention: 'Honour the commitments I did not feel like keeping.',
    review: 'Went. Tired but steady. The first-years had good questions.',
  },
  {
    id: 'e_21',
    student: 'u_s4',
    daysAgo: 0,
    lens: 'buddhism',
    title: 'The lantern on the reading table',
    body: 'The power went out during evening reading, and someone set a small lantern on the long table. Nobody said much. We kept reading by it. I noticed that the light did not make the room brighter so much as it made a smaller room inside the room — one where attention could settle.',
    mood: 'peaceful',
    tags: ['Gratitude', 'Studies', 'Hope'],
    prompt: 'What helped my attention settle today?',
    intention: 'Read one essay without a second screen nearby.',
    review: 'Did it. The essay was slower than I expected, in a good way.',
    shared: true,
  },
  {
    id: 'e_22',
    student: 'u_s4',
    daysAgo: 2,
    lens: 'virtue',
    title: 'A question I did not ask',
    body: 'In class I let a confusing passage pass because I did not want to seem slow. Afterwards a classmate said she had not understood it either. The honest question would have helped both of us. Courage, it turns out, can be a small interruption rather than a large gesture.',
    mood: 'uncertain',
    tags: ['Studies', 'Identity', 'Relationships'],
    prompt: 'Where did fear keep me from a small honest act?',
    intention: 'Ask the question next time, even if my voice shakes.',
    review: 'I asked a smaller version of it in the next meeting. The room relaxed.',
  },
  {
    id: 'e_23',
    student: 'u_s4',
    daysAgo: 5,
    lens: 'stoicism',
    title: 'What the day actually held',
    body: 'I planned a perfect study day and the internet failed for two hours. Instead of fighting it, I copied the passage by hand. The day was not what I planned, but it held a slower kind of work. The part that was mine was the copying, and I did it well enough.',
    mood: 'grounded',
    tags: ['Discipline', 'Rest', 'Studies'],
    prompt: 'What is mine to do with the day I actually have?',
    intention: 'Keep one offline task ready for interruptions.',
    review: 'The copied passage is now the clearest part of my notes.',
  },
];

const assignments: Assignment[] = [
  {
    id: 'a_1',
    title: 'Attention, Algorithm, and Respect',
    description:
      'Reflect on one concrete moment this week when a platform shaped your attention or your judgment. Use the Kantian lens: name the maxim you were acting on, and ask whether it could be willed as a universal law. Bring one design obligation you would ask of the platform.',
    lens: 'kantian',
    course: 'Phil 120: Ethics',
    dueDate: future(5),
    createdBy: 'u_f1',
    createdByName: 'Prof. Elias Marapao',
    createdAt: at(9, 9, 0),
    status: 'open',
  },
  {
    id: 'a_2',
    title: 'An Evening Review in the Stoic Manner',
    description:
      'Before sleeping, write a short evening review in the style of Marcus Aurelius: what you did well, what you would do differently, and one thing that was not in your control. Keep it under 250 words. Warmth matters more than polish.',
    lens: 'stoicism',
    course: 'Phil 101: Introduction to Philosophy',
    dueDate: future(12),
    createdBy: 'u_f2',
    createdByName: 'Prof. Teresa Lumactod',
    createdAt: at(4, 10, 30),
    status: 'open',
  },
  {
    id: 'a_3',
    title: 'Ritual and Self-Cultivation',
    description:
      'Describe a small daily ritual you keep. Read it through the Confucian idea of li: what does the form make possible that intention alone could not? Submit a journal entry with the tag Ritual.',
    lens: 'confucianism',
    course: 'Phil 135: Confucian Ethics',
    dueDate: addDays(today, -3),
    createdBy: 'u_f1',
    createdByName: 'Prof. Elias Marapao',
    createdAt: at(20, 9, 0),
    status: 'closed',
  },
];

const entries: Entry[] = entrySeeds.map((seed) => ({
  id: seed.id,
  studentId: seed.student,
  date: addDays(today, -seed.daysAgo),
  lens: seed.lens,
  title: seed.title,
  body: seed.body,
  mood: seed.mood,
  tags: seed.tags,
  prompt: { lens: seed.lens, text: seed.prompt },
  morningIntention: seed.intention,
  eveningReview: seed.review,
  sharedWithAdviser: Boolean(seed.shared),
  assignmentId: seed.assignmentId,
  reframes: seed.reframe
    ? [
        {
          id: uid('rf'),
          lens: seed.reframe.lens,
          text: seed.reframe.text,
          provider: 'offline templates',
          createdAt: at(seed.daysAgo, 21, 0),
        },
      ]
    : [],
  aiNote: seed.aiNote
    ? { text: seed.aiNote, provider: 'Offline templates', createdAt: at(seed.daysAgo, 20, 40) }
    : undefined,
  createdAt: at(seed.daysAgo, 7, 45),
  updatedAt: at(seed.daysAgo, 21, 0),
}));

const submissions: Submission[] = [
  {
    id: 'sub_1',
    assignmentId: 'a_1',
    studentId: 'u_s1',
    studentName: 'Amara Villanueva',
    entryId: 'e_4',
    submittedAt: at(2, 18, 30),
    feedback: [
      {
        id: 'fb_1',
        authorId: 'u_f1',
        authorName: 'Prof. Elias Marapao',
        body: 'This is a strong application of the humanity formula to a small, concrete exchange. For revision, say more about what the rewritten message actually asked — the wording matters to your analysis. Overall: clear, honest, and appropriately modest.',
        createdAt: at(1, 9, 15),
      },
    ],
  },
  {
    id: 'sub_2',
    assignmentId: 'a_1',
    studentId: 'u_s2',
    studentName: 'Kenji Sarmiento',
    entryId: 'e_13',
    submittedAt: at(3, 20, 0),
    feedback: [],
  },
];

const reviewComments: ReviewComment[] = [
  {
    id: 'rc_1',
    thesisId: 't_7',
    authorId: 'u_f1',
    authorName: 'Prof. Elias Marapao',
    body: 'Chapter 2 is doing too much: testimonial injustice is introduced, applied, and critiqued in nine pages. Separate the reconstruction from your own position and the argument will breathe.',
    kind: 'comment',
    createdAt: at(12, 14, 20),
  },
  {
    id: 'rc_2',
    thesisId: 't_7',
    authorId: 'u_f1',
    authorName: 'Prof. Elias Marapao',
    body: 'The consultation framework in Chapter 4 is the contribution. Bring it forward in the introduction so the reader knows what is at stake.',
    kind: 'comment',
    createdAt: at(5, 16, 0),
  },
  {
    id: 'rc_3',
    thesisId: 't_9',
    authorId: 'u_f1',
    authorName: 'Prof. Elias Marapao',
    body: 'Honneth and Fraser are not simply complementary here; your own case suggests a tension between recognition and redistribution. Take a position, even a provisional one.',
    kind: 'comment',
    createdAt: at(7, 11, 0),
  },
  {
    id: 'rc_4',
    thesisId: 't_10',
    authorId: 'u_f2',
    authorName: 'Prof. Teresa Lumactod',
    body: 'Approved with minor editorial corrections. The reading of the lantern as a training in attention is genuinely original. Recommend publication in the department repository.',
    kind: 'decision',
    createdAt: at(7, 10, 0),
  },
];

const threads: Thread[] = [
  {
    id: 'th_1',
    scopeType: 'thesis',
    scopeId: 't_3',
    title: 'Discussion — Algorithmic Feeds and the Erosion of Deliberation',
    createdBy: 'u_f1',
    createdAt: at(15, 9, 0),
  },
  {
    id: 'th_2',
    scopeType: 'thesis',
    scopeId: 't_1',
    title: 'Discussion — The Ethics of Care in Community Pantries',
    createdBy: 'u_f2',
    createdAt: at(22, 9, 0),
  },
  {
    id: 'th_3',
    scopeType: 'assignment',
    scopeId: 'a_1',
    title: 'Assignment discussion — Attention, Algorithm, and Respect',
    createdBy: 'u_f1',
    createdAt: at(9, 9, 30),
  },
];

const posts: Post[] = [
  {
    id: 'p_1',
    threadId: 'th_1',
    authorId: 'u_f1',
    authorName: 'Prof. Elias Marapao',
    authorRole: 'faculty',
    body: 'A question for everyone reading: is consent sufficient to legitimise engagement-optimised design, or does autonomy require something more?',
    createdAt: at(15, 9, 10),
  },
  {
    id: 'p_2',
    threadId: 'th_1',
    parentId: 'p_1',
    authorId: 'u_s2',
    authorName: 'Kenji Sarmiento',
    authorRole: 'student',
    body: 'Consent feels thin when the alternative is exclusion from the social life of your batch. I argue for design obligations that do not depend on the user’s capacity to refuse.',
    createdAt: at(14, 20, 0),
  },
  {
    id: 'p_3',
    threadId: 'th_1',
    parentId: 'p_1',
    authorId: 'u_s3',
    authorName: 'Liza Bacalso',
    authorRole: 'student',
    body: 'This connects to the aesthetics paper — attention is trained by form, not only by choice. If the feed trains scanning, then the ethical question is also about what habits the interface cultivates.',
    createdAt: at(13, 18, 45),
  },
  {
    id: 'p_4',
    threadId: 'th_2',
    authorId: 'u_f2',
    authorName: 'Prof. Teresa Lumactod',
    authorRole: 'faculty',
    body: 'The paper claims care is a practice rather than a sentiment. What would count as evidence that a pantry has cultivated a practice and not only a moment of crisis solidarity?',
    createdAt: at(22, 10, 0),
  },
  {
    id: 'p_5',
    threadId: 'th_3',
    authorId: 'u_f1',
    authorName: 'Prof. Elias Marapao',
    authorRole: 'faculty',
    body: 'Reminder: choose one concrete moment, not a general observation about “social media”. Specificity is what makes the Kantian analysis work.',
    createdAt: at(9, 9, 25),
  },
  {
    id: 'p_6',
    threadId: 'th_3',
    parentId: 'p_5',
    authorId: 'u_s1',
    authorName: 'Amara Villanueva',
    authorRole: 'student',
    body: 'I wrote about a group chat instead of a feed. I hope that counts as concrete enough — the medium is smaller but the maxim is the same.',
    createdAt: at(2, 19, 0),
  },
];

const bookmarks: Bookmark[] = [
  { id: 'bm_1', userId: 'u_s1', thesisId: 't_2', createdAt: at(6, 21, 0) },
  { id: 'bm_2', userId: 'u_s1', thesisId: 't_5', createdAt: at(9, 8, 30) },
  { id: 'bm_3', userId: 'u_s2', thesisId: 't_4', createdAt: at(4, 22, 0) },
];

const annotations: Annotation[] = [
  {
    id: 'an_1',
    thesisId: 't_1',
    userId: 'u_s1',
    quote: 'care is not a sentiment but a practice',
    note: 'Useful for my own framing in Chapter 1 — contrasts with the ethics-of-care-as-disposition reading I was assuming.',
    createdAt: at(8, 15, 0),
  },
];

const settingRows = [
  { key: SETTINGS_KEY, value: { ...DEFAULT_SETTINGS } },
  { key: SEED_KEY, value: SEED_VERSION },
];

async function ensureSampleStudent(): Promise<void> {
  for (const id of ['u_s4', 'u_a4']) {
    const existing = await db.users.get(id);
    if (!existing) {
      const sample = users.find((candidate) => candidate.id === id);
      if (sample) await db.users.put(sample);
    }
  }
  const entriesForStudent = await db.entries.where('studentId').equals('u_s4').count();
  if (entriesForStudent === 0) {
    await db.entries.bulkPut(entries.filter((entry) => entry.studentId === 'u_s4'));
  }
}

export async function seedDatabase(): Promise<void> {
  const count = await db.users.count();
  if (count > 0) {
    await ensureSampleStudent();
    return;
  }
  await db.transaction(
    'rw',
    [
      db.users,
      db.entries,
      db.theses,
      db.areas,
      db.assignments,
      db.submissions,
      db.reviewComments,
      db.threads,
      db.posts,
      db.bookmarks,
      db.annotations,
      db.settings,
    ],
    async () => {
      await db.users.bulkPut(users);
      await db.areas.bulkPut(areas);
      await db.theses.bulkPut(theses);
      await db.assignments.bulkPut(assignments);
      await db.entries.bulkPut(entries);
      await db.submissions.bulkPut(submissions);
      await db.reviewComments.bulkPut(reviewComments);
      await db.threads.bulkPut(threads);
      await db.posts.bulkPut(posts);
      await db.bookmarks.bulkPut(bookmarks);
      await db.annotations.bulkPut(annotations);
      await db.settings.bulkPut(settingRows);
    },
  );
  await ensureSampleStudent();
}

export async function resetSampleData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.users,
      db.entries,
      db.theses,
      db.files,
      db.areas,
      db.assignments,
      db.submissions,
      db.reviewComments,
      db.threads,
      db.posts,
      db.bookmarks,
      db.annotations,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.users.clear(),
        db.entries.clear(),
        db.theses.clear(),
        db.files.clear(),
        db.areas.clear(),
        db.assignments.clear(),
        db.submissions.clear(),
        db.reviewComments.clear(),
        db.threads.clear(),
        db.posts.clear(),
        db.bookmarks.clear(),
        db.annotations.clear(),
        db.settings.clear(),
      ]);
    },
  );
  await seedDatabase();
}
