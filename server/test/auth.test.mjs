import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import argon2 from 'argon2';

/**
 * Integration tests for the LANTERN API. The suite boots the real server on a
 * random port with a throwaway database, so it only needs the project's normal
 * dependencies (no test framework, no external services).
 */

const root = path.resolve(import.meta.dirname, '../..');
const PASSWORD = 'TestPass!2026';
const NEW_PASSWORD = 'FreshPass!2026';

const users = {
  student: { id: 'u_test_student', email: 'student@test.local', role: 'student' },
  admin: { id: 'u_test_admin', email: 'admin@test.local', role: 'admin' },
  lock: { id: 'u_test_lock', email: 'lock@test.local', role: 'student' },
  reset: { id: 'u_test_reset', email: 'reset@test.local', role: 'student' },
};

let child;
let db;
let dbPath;
let tempDir;
let baseUrl;
const logs = [];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // server is still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`API did not start.\n${logs.join('')}`);
}

function createJar() {
  const cookies = new Map();
  return {
    absorb(response) {
      for (const raw of response.headers.getSetCookie()) {
        const [pair] = raw.split(';');
        const index = pair.indexOf('=');
        const name = pair.slice(0, index).trim();
        const value = pair.slice(index + 1).trim();
        if (/max-age=0/i.test(raw)) cookies.delete(name);
        else cookies.set(name, value);
      }
    },
    cookieHeader() {
      return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    },
    get(name) {
      return cookies.get(name);
    },
  };
}

async function call(method, route, { jar, csrf, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (jar) headers.Cookie = jar.cookieHeader();
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (jar) jar.absorb(response);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON responses are reported through status/assertions
  }
  return { status: response.status, json, text };
}

async function newSession() {
  const jar = createJar();
  await call('GET', '/api/auth/session', { jar });
  return { jar, csrf: jar.get('lantern_csrf') };
}

async function signIn(user, password = PASSWORD) {
  const session = await newSession();
  const result = await call('POST', '/api/auth/login', {
    jar: session.jar,
    csrf: session.csrf,
    body: { email: user.email, password, remember: false },
  });
  return { ...session, csrf: session.jar.get('lantern_csrf'), result };
}

function issueResetToken(userId) {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  db.prepare(
    `INSERT INTO tokens (id, user_id, kind, token_hash, expires_at, created_at)
     VALUES (?, ?, 'reset', ?, ?, ?)`,
  ).run(
    `tok_test_${randomUUID()}`,
    userId,
    createHash('sha256').update(token).digest('hex'),
    new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
    now.toISOString(),
  );
  return token;
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lantern-test-'));
  dbPath = path.join(tempDir, 'test.db');
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;

  child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      DATABASE_PATH: dbPath,
      APP_ORIGIN: baseUrl,
      ALLOW_SEED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => logs.push(String(chunk)));
  child.stderr.on('data', (chunk) => logs.push(String(chunk)));

  await waitForHealth();

  db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO users
      (id, email, password_hash, name, bio, role, requested_role, status, email_verified_at,
       program, department, terms_accepted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?, 'active', ?, 'BS Philosophy', 'Philosophy', ?, ?, ?)`,
  );
  for (const user of Object.values(users)) {
    insert.run(
      user.id,
      user.email,
      hash,
      `Test ${user.role}`,
      user.role,
      user.role,
      now,
      now,
      now,
      now,
    );
  }
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  try {
    db?.close();
  } catch {
    // already closed
  }
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

test('five failed logins lock the account, even for the correct password', async () => {
  const { jar, csrf } = await newSession();
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const response = await call('POST', '/api/auth/login', {
      jar,
      csrf,
      body: { email: users.lock.email, password: 'WrongPass!2026', remember: false },
    });
    assert.equal(response.status, 401, `attempt ${attempt} should be rejected`);
    assert.equal(response.json.code, 'INVALID_CREDENTIALS');
  }

  const locked = await call('POST', '/api/auth/login', {
    jar,
    csrf,
    body: { email: users.lock.email, password: PASSWORD, remember: false },
  });
  assert.equal(locked.status, 429);
  assert.equal(locked.json.code, 'ACCOUNT_LOCKED');

  const row = db
    .prepare('SELECT failed_attempts, locked_until FROM users WHERE id = ?')
    .get(users.lock.id);
  assert.equal(row.failed_attempts, 5);
  assert.ok(row.locked_until, 'the account should carry a lock timestamp');
});

test('CSRF: a mutation without the matching token is rejected', async () => {
  const { jar, csrf } = await newSession();

  const missing = await call('POST', '/api/auth/login', {
    jar,
    body: { email: users.student.email, password: PASSWORD, remember: false },
  });
  assert.equal(missing.status, 403);
  assert.equal(missing.json.code, 'CSRF');

  const mismatch = await call('POST', '/api/auth/login', {
    jar,
    csrf: 'not-the-real-token',
    body: { email: users.student.email, password: PASSWORD, remember: false },
  });
  assert.equal(mismatch.status, 403);
  assert.equal(mismatch.json.code, 'CSRF');

  const accepted = await call('POST', '/api/auth/login', {
    jar,
    csrf,
    body: { email: users.student.email, password: PASSWORD, remember: false },
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.user.email, users.student.email);
});

test('a reset token works exactly once', async () => {
  const { jar, csrf } = await newSession();
  const token = issueResetToken(users.reset.id);

  const first = await call('POST', '/api/auth/reset-password', {
    jar,
    csrf,
    body: { token, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.user.email, users.reset.email);

  const second = await call('POST', '/api/auth/reset-password', {
    jar,
    csrf,
    body: { token, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
  });
  assert.equal(second.status, 400);
  assert.equal(second.json.code, 'TOKEN_INVALID');

  const signInWithNew = await signIn(users.reset, NEW_PASSWORD);
  assert.equal(signInWithNew.result.status, 200);
  assert.equal(signInWithNew.result.json.user.email, users.reset.email);
});

test('filter administration routes are admin-only', async () => {
  const anonymous = await call('GET', '/api/admin/filters');
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.json.code, 'AUTH_REQUIRED');

  const student = await signIn(users.student);
  assert.equal(student.result.status, 200);

  const studentRead = await call('GET', '/api/admin/filters', { jar: student.jar });
  assert.equal(studentRead.status, 403);
  assert.equal(studentRead.json.code, 'FORBIDDEN');

  const studentWrite = await call('POST', '/api/admin/filters', {
    jar: student.jar,
    csrf: student.csrf,
    body: { phrase: 'student-rule', matchType: 'exact', severity: 'low', action: 'mask' },
  });
  assert.equal(studentWrite.status, 403);
  assert.equal(studentWrite.json.code, 'FORBIDDEN');

  const admin = await signIn(users.admin);
  assert.equal(admin.result.status, 200);

  const adminRead = await call('GET', '/api/admin/filters', { jar: admin.jar });
  assert.equal(adminRead.status, 200);
  assert.ok(Array.isArray(adminRead.json.rules));

  const adminWrite = await call('POST', '/api/admin/filters', {
    jar: admin.jar,
    csrf: admin.csrf,
    body: { phrase: 'admin-rule', matchType: 'exact', severity: 'medium', action: 'flag' },
  });
  assert.equal(adminWrite.status, 201);
  assert.equal(adminWrite.json.rule.phrase, 'admin-rule');
  assert.equal(adminWrite.json.rule.action, 'flag');
});