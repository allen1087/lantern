import argon2 from 'argon2';
import { config } from './config.mjs';
import { db, newId, nowIso, setting, setSetting } from './db.mjs';
import { STARTER_EXCEPTIONS, STARTER_RULES } from './filter.mjs';

const seedingAllowed = !config.isProduction || config.allowSeed;
if (!seedingAllowed) {
  console.error(
    'Refusing to seed: NODE_ENV=production requires ALLOW_SEED=true. No accounts or rules were created.',
  );
  process.exit(1);
}

const accounts = [
  {
    id: 'u_a1',
    email: config.seed.adminEmail,
    password: config.seed.adminPassword,
    name: 'Ma. Cristina Abellana',
    role: 'admin',
    program: null,
    department: 'Philosophy',
    yearLevel: null,
    env: 'SEED_ADMIN_PASSWORD',
  },
  {
    id: 'u_f1',
    email: config.seed.facultyEmail,
    password: config.seed.facultyPassword,
    name: 'Prof. Elias Marapao',
    role: 'faculty',
    program: null,
    department: 'Philosophy',
    yearLevel: null,
    env: 'SEED_FACULTY_PASSWORD',
  },
  {
    id: 'u_s1',
    email: config.seed.student1Email,
    password: config.seed.student1Password,
    name: 'Amara Villanueva',
    role: 'student',
    program: 'BS Philosophy IV',
    department: 'Philosophy',
    yearLevel: 'IV',
    env: 'SEED_STUDENT1_PASSWORD',
  },
  {
    id: 'u_s2',
    email: config.seed.student2Email,
    password: config.seed.student2Password,
    name: 'Kenji Sarmiento',
    role: 'student',
    program: 'BS Philosophy III',
    department: 'Philosophy',
    yearLevel: 'III',
    env: 'SEED_STUDENT2_PASSWORD',
  },
  {
    id: 'u_s4',
    email: 'gab_abundiente@my.iit.edu.ph',
    password: config.seed.studentPassword,
    name: 'Gabrielle Joyce Abundiente',
    role: 'student',
    program: 'BS Philosophy',
    department: 'Philosophy',
    yearLevel: 'II',
    adviserId: 'u_a4',
    env: 'SEED_STUDENT_PASSWORD',
  },
  {
    id: 'u_a4',
    email: 'allenabundiente@gmail.com',
    password: config.seed.adminPassword,
    name: 'Richard Allen Abundiente',
    role: 'admin',
    program: null,
    department: 'Philosophy',
    yearLevel: null,
    mustChangePassword: true,
    env: 'SEED_ADMIN_PASSWORD',
  },
];

const missing = accounts.filter((account) => !account.password).map((account) => account.env);
if (missing.length) {
  console.error(`Missing seed password environment variables: ${missing.join(', ')}.`);
  console.error('Set them in .env (never commit .env) and run npm run seed again.');
  process.exit(1);
}

for (const account of accounts) {
  if (account.password.length < 10) {
    console.warn(`[seed] ${account.env} is shorter than 10 characters; use a stronger value outside local testing.`);
  }
}

const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
let created = 0;
let skipped = 0;

for (const account of accounts) {
  const matches = db
    .prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE OR id = ?')
    .all(account.email, account.id);
  if (matches.length) {
    skipped += 1;
    continue;
  }
  const hash = await argon2.hash(account.password, { type: argon2.argon2id });
  const now = nowIso();
  db.prepare(
    `INSERT INTO users
      (id, email, password_hash, name, bio, role, requested_role, status, email_verified_at,
       program, department, year_level, adviser_id, must_change_password, terms_accepted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    account.id,
    account.email.toLowerCase(),
    hash,
    account.name,
    account.role,
    account.role,
    now,
    account.program,
    account.department,
    account.yearLevel,
    account.adviserId ?? null,
    account.mustChangePassword ? 1 : 0,
    now,
    now,
    now,
  );
  created += 1;
}

const rules = db.prepare('SELECT COUNT(*) AS count FROM filter_rules').get().count;
if (rules === 0) {
  const insert = db.prepare(
    `INSERT INTO filter_rules (id, phrase, match_type, severity, action, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const now = nowIso();
  for (const rule of STARTER_RULES) {
    insert.run(newId('rule'), rule.phrase, rule.matchType, rule.severity, rule.action, now, now);
  }
}

const exceptions = db.prepare('SELECT COUNT(*) AS count FROM filter_exceptions').get().count;
if (exceptions === 0) {
  const insert = db.prepare(
    'INSERT INTO filter_exceptions (id, phrase, note, created_at) VALUES (?, ?, ?, ?)',
  );
  const now = nowIso();
  for (const exception of STARTER_EXCEPTIONS) {
    insert.run(newId('exc'), exception.phrase, exception.note, now);
  }
}

// A small sample conversation so the new student's thesis thread is not empty.
const sampleThread = 'th_sample_attention';
if (db.prepare('SELECT id FROM users WHERE id = ?').get('u_s4')) {
  db.prepare(
    `INSERT OR IGNORE INTO threads (id, scope_type, scope_id, title, created_by, created_at)
     VALUES (?, 'thesis', 't_3', 'Discussion — Algorithmic Feeds and the Erosion of Deliberation', 'u_f1', ?)`,
  ).run(sampleThread, nowIso());
  const samplePosts = [
    {
      id: 'seed_post_gab_1',
      body: 'The point about attention as a trained habit stays with me. If a feed teaches scanning, then the ethical question is also about the kind of attention we practise together, not only what any one person chooses.',
      parentId: null,
    },
    {
      id: 'seed_post_gab_2',
      body: 'I keep returning to the lantern in the lobby as a counter-image: one small, steady light that asks for patience rather than speed. Maybe deliberation needs objects like that.',
      parentId: null,
    },
  ];
  for (const post of samplePosts) {
    db.prepare(
      `INSERT OR IGNORE INTO posts
        (id, thread_id, parent_id, author_id, author_name, author_role, body, status, created_at, updated_at)
       VALUES (?, ?, ?, 'u_s4', 'Gabrielle Joyce Abundiente', 'student', ?, 'visible', ?, ?)`,
    ).run(post.id, sampleThread, post.parentId, post.body, nowIso(), nowIso());
  }
}

if (setting('scanSharedJournal', null) === null) setSetting('scanSharedJournal', false);

console.log(
  `[seed] accounts: ${created} created, ${skipped} skipped (existing). Database previously had ${existing} account(s).`,
);
console.log(
  `[seed] word filter: ${db.prepare('SELECT COUNT(*) AS c FROM filter_rules').get().c} rules, ${db
    .prepare('SELECT COUNT(*) AS c FROM filter_exceptions').get().c} exceptions.`,
);
console.log('[seed] Seed passwords were read from environment variables and were not written to the database in plain text.');
