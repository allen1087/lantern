import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.mjs';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK (role IN ('student','faculty','admin')),
    requested_role TEXT,
    status TEXT NOT NULL CHECK (status IN ('pending_verification','pending_approval','active','suspended')),
    email_verified_at TEXT,
    program TEXT,
    department TEXT NOT NULL DEFAULT 'Philosophy',
    year_level TEXT,
    adviser_id TEXT,
    terms_accepted_at TEXT,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('verify','reset')),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS tokens_user_kind ON tokens(user_id, kind);

  CREATE TABLE IF NOT EXISTS threads (
    id TEXT PRIMARY KEY,
    scope_type TEXT NOT NULL CHECK (scope_type IN ('thesis','assignment')),
    scope_id TEXT NOT NULL,
    title TEXT NOT NULL,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    UNIQUE (scope_type, scope_id)
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
    author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','masked','flagged','removed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS posts_thread ON posts(thread_id, created_at);
  CREATE INDEX IF NOT EXISTS posts_status ON posts(status, created_at);

  CREATE TABLE IF NOT EXISTS post_lights (
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS filter_rules (
    id TEXT PRIMARY KEY,
    phrase TEXT NOT NULL,
    match_type TEXT NOT NULL CHECK (match_type IN ('exact','contains','wildcard')),
    severity TEXT NOT NULL CHECK (severity IN ('low','medium','high')),
    action TEXT NOT NULL CHECK (action IN ('block','flag','mask')),
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS filter_exceptions (
    id TEXT PRIMARY KEY,
    phrase TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS filter_hits (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    user_name TEXT,
    content_type TEXT NOT NULL,
    snippet TEXT NOT NULL,
    rule_id TEXT,
    rule_phrase TEXT NOT NULL,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS filter_hits_created ON filter_hits(created_at);

  CREATE TABLE IF NOT EXISTS profile_reviews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    bio TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','superseded')),
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT
  );
  CREATE INDEX IF NOT EXISTS profile_reviews_status ON profile_reviews(status, created_at);

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Existing databases predate first-login password rotation.
const userColumns = db.prepare('PRAGMA table_info(users)').all();
if (!userColumns.some((column) => column.name === 'must_change_password')) {
  db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0');
}

export const nowIso = () => new Date().toISOString();
export const addDays = (days, from = new Date()) =>
  new Date(from.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
export const addMinutes = (minutes, from = new Date()) =>
  new Date(from.getTime() + minutes * 60 * 1000).toISOString();

export function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString('base64url')}`;
}

export function randomToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function setting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value);
  } catch {
    return fallback;
  }
}

export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, JSON.stringify(value));
  return value;
}

export function pendingProfileFor(userId) {
  const row = db
    .prepare(
      `SELECT id, name, bio, created_at FROM profile_reviews
       WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId);
  if (!row) return null;
  return { id: row.id, name: row.name, bio: row.bio, submittedAt: row.created_at };
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    bio: row.bio,
    role: row.role,
    requestedRole: row.requested_role,
    status: row.status,
    emailVerified: Boolean(row.email_verified_at),
    program: row.program,
    department: row.department,
    yearLevel: row.year_level,
    adviserId: row.adviser_id,
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
  };
}
