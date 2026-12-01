import express from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { assertProductionReady, config, isEmailDomainAllowed } from './config.mjs';
import {
  addMinutes,
  db,
  newId,
  nowIso,
  pendingProfileFor,
  publicUser,
  randomToken,
  setSetting,
  setting,
  sha256,
} from './db.mjs';
import {
  clearCookie,
  createSession,
  currentUser,
  destroyAllSessions,
  destroySession,
  rateLimiter,
  requireActive,
  requireAdmin,
  requireAuth,
  requireCsrf,
  sessionPayload,
} from './auth.mjs';
import { sendPasswordResetEmail, sendVerificationEmail } from './mail.mjs';
import { evaluate, recordHits } from './filter.mjs';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(currentUser);

// A seeded admin must choose a new password before using the rest of the API.
const BEFORE_PASSWORD_CHANGE = new Set([
  '/api/auth/session',
  '/api/auth/logout',
  '/api/auth/logout-all',
  '/api/account/password',
]);
app.use((req, res, next) => {
  if (!req.user?.must_change_password || BEFORE_PASSWORD_CHANGE.has(req.path)) return next();
  return res.status(403).json({
    error: 'Set a new password before continuing.',
    code: 'PASSWORD_CHANGE_REQUIRED',
  });
});

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(180)
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Enter a valid email address.');

const commonPasswords = new Set([
  'password', 'password1', 'password123', '1234567890', '12345678', '123456789',
  'qwertyuiop', 'qwerty123', 'letmein123', 'welcome123', 'iloveyou', 'admin123',
  'administrator', 'philosophy', 'lantern123', 'msuiit123', 'changeme', 'football',
  'baseball', 'sunshine', 'princess', 'dragon123', 'monkey123', 'abc123456',
]);

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 10) {
    return 'Use at least 10 characters.';
  }
  if (password.length > 200) return 'Keep the password under 200 characters.';
  if (commonPasswords.has(password.toLowerCase())) {
    return 'That password is too common. Choose something less predictable.';
  }
  return null;
}

function parseBody(schema, req, res) {
  const parsed = schema.safeParse(req.body ?? {});
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  res.status(400).json({
    error: issue?.message ?? 'Please check the information you entered.',
    code: 'INVALID_INPUT',
    field: issue?.path?.join('.') ?? null,
  });
  return null;
}

function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
}

function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function issueToken(userId, kind, ttlMinutes) {
  const token = randomToken();
  db.prepare('DELETE FROM tokens WHERE user_id = ? AND kind = ? AND used_at IS NULL').run(userId, kind);
  db.prepare(
    `INSERT INTO tokens (id, user_id, kind, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(newId('tok'), userId, kind, sha256(token), addMinutes(ttlMinutes), nowIso());
  return token;
}

function consumeToken(raw, kind) {
  if (!raw || typeof raw !== 'string') return null;
  const row = db
    .prepare('SELECT * FROM tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL')
    .get(sha256(raw), kind);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  db.prepare('UPDATE tokens SET used_at = ? WHERE id = ?').run(nowIso(), row.id);
  return row;
}

function profileModeration(text, contentType, actor) {
  const result = evaluate(text);
  if (result.matches.length) {
    recordHits({
      userId: actor?.id,
      userName: actor?.name,
      contentType,
      text,
      result,
    });
  }
  return result;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: nowIso() });
});

/* ------------------------------------------------------------------ */
/* Authentication                                                      */
/* ------------------------------------------------------------------ */

app.get('/api/auth/session', (req, res) => {
  res.json(sessionPayload(req, res));
});

app.post(
  '/api/auth/signup',
  requireCsrf,
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 6 }),
  asyncRoute(async (req, res) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(2).max(80),
        email: emailSchema,
        password: z.string(),
        confirmPassword: z.string(),
        roleRequest: z.enum(['student', 'faculty']),
        yearLevel: z.string().trim().max(40).optional().default(''),
        program: z.string().trim().max(120).optional().default(''),
        department: z.string().trim().max(120).optional().default('Philosophy'),
        terms: z.literal(true),
      }),
      req,
      res,
    );
    if (!body) return;

    if (!isEmailDomainAllowed(body.email)) {
      return res.status(400).json({
        error: `Use your school email (${config.allowedDomains.map((domain) => `@${domain}`).join(' or ')}).`,
        code: 'EMAIL_DOMAIN',
      });
    }
    if (body.password !== body.confirmPassword) {
      return res.status(400).json({ error: 'The passwords do not match.', code: 'PASSWORD_MISMATCH' });
    }
    const problem = passwordProblem(body.password);
    if (problem) return res.status(400).json({ error: problem, code: 'WEAK_PASSWORD' });
    if (findUserByEmail(body.email)) {
      return res.status(409).json({
        error: 'That email is already registered. Try signing in instead.',
        code: 'EMAIL_IN_USE',
      });
    }
    if (body.roleRequest === 'student' && !body.yearLevel) {
      return res.status(400).json({ error: 'Choose your year level.', code: 'YEAR_REQUIRED' });
    }
    if (body.roleRequest === 'faculty' && !body.department) {
      return res.status(400).json({ error: 'Enter your department or program.', code: 'DEPARTMENT_REQUIRED' });
    }

    const nameCheck = profileModeration(body.name, 'name', null);
    if (nameCheck.action === 'block') {
      return res.status(422).json({
        error: 'That display name contains language the community guidelines do not allow. Please revise it.',
        code: 'NAME_BLOCKED',
      });
    }
    if (nameCheck.action === 'flag') {
      return res.status(422).json({
        error: 'That display name needs moderator review, so it cannot be used at signup. Please choose a different name.',
        code: 'NAME_FLAGGED',
      });
    }
    const displayName = nameCheck.action === 'mask' ? nameCheck.maskedText : body.name;
    const hash = await argon2.hash(body.password, { type: argon2.argon2id });
    const now = nowIso();
    const id = newId('usr');
    db.prepare(
      `INSERT INTO users
        (id, email, password_hash, name, bio, role, requested_role, status, program, department,
         year_level, terms_accepted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', ?, ?, 'pending_verification', ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      body.email,
      hash,
      displayName,
      body.roleRequest,
      body.roleRequest,
      body.program || null,
      body.department || 'Philosophy',
      body.yearLevel || null,
      now,
      now,
      now,
    );

    const token = issueToken(id, 'verify', 24 * 60);
    try {
      await sendVerificationEmail({ email: body.email, name: displayName }, token);
    } catch (error) {
      console.error('[signup] verification email failed:', error.message);
    }

    res.status(201).json({
      message:
        'Check your school inbox for a verification link. It expires in 24 hours. The link is also printed to the server console in development.',
      requiresVerification: true,
    });
  }),
);

app.post(
  '/api/auth/resend-verification',
  requireCsrf,
  rateLimiter({ windowMs: 15 * 60 * 1000, max: 4 }),
  asyncRoute(async (req, res) => {
    const body = parseBody(z.object({ email: emailSchema }), req, res);
    if (!body) return;
    const user = findUserByEmail(body.email);
    if (user && !user.email_verified_at) {
      const token = issueToken(user.id, 'verify', 24 * 60);
      try {
        await sendVerificationEmail(user, token);
      } catch (error) {
        console.error('[resend] verification email failed:', error.message);
      }
    }
    res.json({ message: 'If that address needs verification, a fresh link is on its way.' });
  }),
);

app.post(
  '/api/auth/verify-email',
  requireCsrf,
  asyncRoute(async (req, res) => {
    const body = parseBody(z.object({ token: z.string().min(10) }), req, res);
    if (!body) return;
    const row = consumeToken(body.token, 'verify');
    if (!row) {
      return res.status(400).json({
        error: 'This verification link is invalid or has expired. Request a new one from the sign-in page.',
        code: 'TOKEN_INVALID',
      });
    }
    const user = findUserById(row.user_id);
    if (!user) return res.status(400).json({ error: 'Account not found.', code: 'TOKEN_INVALID' });
    const now = nowIso();
    const status = user.role === 'student' ? 'active' : 'pending_approval';
    db.prepare(
      `UPDATE users SET email_verified_at = ?, status = ?, requested_role = ?, updated_at = ? WHERE id = ?`,
    ).run(now, status, user.requested_role ?? user.role, now, user.id);
    createSession(req, res, user.id, false);
    const fresh = findUserById(user.id);
    res.json({
      ...sessionPayload(req, res),
      user: publicUser(fresh),
      message:
        fresh.role === 'student'
          ? 'Your email is verified. Welcome to LANTERN.'
          : 'Your email is verified. A department administrator will review your faculty request.',
    });
  }),
);

app.post(
  '/api/auth/login',
  requireCsrf,
  rateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    key: (req) => `${req.ip}:${String(req.body?.email ?? '').toLowerCase()}`,
  }),
  asyncRoute(async (req, res) => {
    const body = parseBody(
      z.object({
        email: emailSchema,
        password: z.string().min(1).max(200),
        remember: z.boolean().optional().default(false),
      }),
      req,
      res,
    );
    if (!body) return;
    const user = findUserByEmail(body.email);
    const dummy = '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRzb21lc2FsdA$RdescudvJCsgt3ub+b+dWRWJTmaaJObG';
    let valid = false;
    try {
      valid = await argon2.verify(user?.password_hash ?? dummy, body.password);
    } catch {
      valid = false;
    }
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
    }
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      return res.status(429).json({
        error: 'Too many failed attempts. Try again in 15 minutes or reset your password.',
        code: 'ACCOUNT_LOCKED',
      });
    }
    if (!valid) {
      const attempts = user.failed_attempts + 1;
      const lock = attempts >= 5 ? addMinutes(15) : null;
      db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
        attempts,
        lock,
        user.id,
      );
      return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'This account is unavailable. Contact the department.', code: 'SUSPENDED' });
    }
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(user.id);
    createSession(req, res, user.id, body.remember);
    res.json({ ...sessionPayload(req, res), user: publicUser(user) });
  }),
);

app.post('/api/auth/logout', requireCsrf, (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/logout-all', requireCsrf, requireAuth, (req, res) => {
  destroyAllSessions(req.user.id);
  clearCookie(res, config.sessionCookie);
  res.json({ ok: true });
});

app.post(
  '/api/auth/forgot-password',
  requireCsrf,
  rateLimiter({ windowMs: 15 * 60 * 1000, max: 5 }),
  asyncRoute(async (req, res) => {
    const body = parseBody(z.object({ email: emailSchema }), req, res);
    if (!body) return;
    const user = findUserByEmail(body.email);
    if (user && user.status !== 'suspended') {
      const token = issueToken(user.id, 'reset', 30);
      try {
        await sendPasswordResetEmail(user, token);
      } catch (error) {
        console.error('[reset] email failed:', error.message);
      }
    }
    res.json({
      message: 'If that email belongs to an account, a single-use reset link is on its way. It expires in 30 minutes.',
    });
  }),
);

app.post(
  '/api/auth/reset-password',
  requireCsrf,
  rateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }),
  asyncRoute(async (req, res) => {
    const body = parseBody(
      z.object({ token: z.string().min(10), password: z.string(), confirmPassword: z.string() }),
      req,
      res,
    );
    if (!body) return;
    if (body.password !== body.confirmPassword) {
      return res.status(400).json({ error: 'The passwords do not match.', code: 'PASSWORD_MISMATCH' });
    }
    const problem = passwordProblem(body.password);
    if (problem) return res.status(400).json({ error: problem, code: 'WEAK_PASSWORD' });
    const row = consumeToken(body.token, 'reset');
    if (!row) {
      return res.status(400).json({
        error: 'This reset link is invalid or has expired. Request a new one.',
        code: 'TOKEN_INVALID',
      });
    }
    const hash = await argon2.hash(body.password, { type: argon2.argon2id });
    db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?').run(
      hash,
      nowIso(),
      row.user_id,
    );
    destroyAllSessions(row.user_id);
    createSession(req, res, row.user_id, false);
    const user = findUserById(row.user_id);
    res.json({ ...sessionPayload(req, res), user: publicUser(user), message: 'Your password has been reset.' });
  }),
);

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

app.patch(
  '/api/account',
  requireCsrf,
  requireAuth,
  (req, res) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(2).max(80),
        bio: z.string().trim().max(600).optional().default(''),
      }),
      req,
      res,
    );
    if (!body) return;
    const nameCheck = profileModeration(body.name, 'name', req.user);
    if (nameCheck.action === 'block') {
      return res.status(422).json({
        error: 'That display name contains language the community guidelines do not allow.',
        code: 'NAME_BLOCKED',
      });
    }
    const bioCheck = profileModeration(body.bio, 'bio', req.user);
    if (bioCheck.action === 'block') {
      return res.status(422).json({
        error: 'That bio contains language the community guidelines do not allow. Please revise it.',
        code: 'BIO_BLOCKED',
      });
    }
    if (nameCheck.action === 'flag' || bioCheck.action === 'flag') {
      const now = nowIso();
      db.prepare("UPDATE profile_reviews SET status = 'superseded' WHERE user_id = ? AND status = 'pending'").run(
        req.user.id,
      );
      db.prepare(
        `INSERT INTO profile_reviews (id, user_id, name, bio, status, created_at)
         VALUES (?, ?, ?, ?, 'pending', ?)`,
      ).run(newId('pr'), req.user.id, body.name, body.bio, now);
      return res.status(202).json({
        pendingReview: true,
        user: publicUser(findUserById(req.user.id)),
        pendingProfile: pendingProfileFor(req.user.id),
        message:
          'Your profile change was sent for moderator review because it contains flagged language. Your current name and bio stay visible until a moderator approves the change.',
      });
    }
    const name = nameCheck.action === 'mask' ? nameCheck.maskedText : body.name;
    const bio = bioCheck.action === 'mask' ? bioCheck.maskedText : body.bio;
    db.prepare('UPDATE users SET name = ?, bio = ?, updated_at = ? WHERE id = ?').run(
      name,
      bio,
      nowIso(),
      req.user.id,
    );
    res.json({ user: publicUser(findUserById(req.user.id)) });
  },
);

app.post(
  '/api/account/password',
  requireCsrf,
  requireAuth,
  asyncRoute(async (req, res) => {
    const body = parseBody(
      z.object({
        currentPassword: z.string().min(1).max(200),
        newPassword: z.string(),
        confirmPassword: z.string(),
      }),
      req,
      res,
    );
    if (!body) return;
    const user = findUserById(req.user.id);
    const valid = await argon2.verify(user.password_hash, body.currentPassword).catch(() => false);
    if (!valid) {
      return res.status(401).json({ error: 'Your current password is not correct.', code: 'INVALID_PASSWORD' });
    }
    if (body.newPassword !== body.confirmPassword) {
      return res.status(400).json({ error: 'The new passwords do not match.', code: 'PASSWORD_MISMATCH' });
    }
    const problem = passwordProblem(body.newPassword);
    if (problem) return res.status(400).json({ error: problem, code: 'WEAK_PASSWORD' });
    const hash = await argon2.hash(body.newPassword, { type: argon2.argon2id });
    db.prepare(
      'UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?',
    ).run(hash, nowIso(), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(user.id, req.sessionId);
    res.json({
      user: publicUser(findUserById(user.id)),
      message: 'Your password has been changed. Other devices were signed out.',
    });
  }),
);

app.delete(
  '/api/account',
  requireCsrf,
  requireAuth,
  asyncRoute(async (req, res) => {
    const body = parseBody(
      z.object({ password: z.string().min(1).max(200), confirm: z.literal(true) }),
      req,
      res,
    );
    if (!body) return;
    const user = findUserById(req.user.id);
    const valid = await argon2.verify(user.password_hash, body.password).catch(() => false);
    if (!valid) {
      return res.status(401).json({ error: 'Your password is not correct.', code: 'INVALID_PASSWORD' });
    }
    if (user.role === 'admin') {
      const admins = db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND status = 'active'")
        .get();
      if (admins.count <= 1) {
        return res.status(400).json({
          error: 'Keep at least one active administrator. Promote another admin before deleting this account.',
          code: 'LAST_ADMIN',
        });
      }
    }
    db.prepare("UPDATE posts SET author_name = 'Former member', author_id = NULL WHERE author_id = ?").run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    clearCookie(res, config.sessionCookie);
    res.json({ ok: true, message: 'Your account has been deleted.' });
  }),
);

/* ------------------------------------------------------------------ */
/* Discussions                                                         */
/* ------------------------------------------------------------------ */

function threadFor(scopeType, scopeId) {
  return db
    .prepare('SELECT * FROM threads WHERE scope_type = ? AND scope_id = ?')
    .get(scopeType, scopeId);
}

function postsFor(threadId, viewerId) {
  return db
    .prepare(
      `SELECT id, thread_id, parent_id, author_id, author_name, author_role, body, status, created_at,
              (SELECT COUNT(*) FROM post_lights l WHERE l.post_id = posts.id) AS light_count,
              EXISTS(SELECT 1 FROM post_lights l WHERE l.post_id = posts.id AND l.user_id = ?) AS lit_by_me
       FROM posts
       WHERE thread_id = ?
         AND (status IN ('visible','masked') OR (status = 'flagged' AND author_id = ?))
       ORDER BY created_at ASC`,
    )
    .all(viewerId, threadId, viewerId)
    .map((post) => ({
      id: post.id,
      threadId: post.thread_id,
      parentId: post.parent_id,
      authorId: post.author_id,
      authorName: post.author_name,
      authorRole: post.author_role,
      body: post.body,
      status: post.status,
      lightCount: Number(post.light_count),
      litByMe: Boolean(post.lit_by_me),
      createdAt: post.created_at,
    }));
}

app.get('/api/discussions/:scopeType/:scopeId', requireAuth, (req, res) => {
  const { scopeType, scopeId } = req.params;
  if (!['thesis', 'assignment'].includes(scopeType)) {
    return res.status(400).json({ error: 'Unknown discussion type.', code: 'SCOPE_INVALID' });
  }
  const thread = threadFor(scopeType, scopeId);
  res.json({
    thread: thread
      ? {
          id: thread.id,
          scopeType: thread.scope_type,
          scopeId: thread.scope_id,
          title: thread.title,
          createdAt: thread.created_at,
        }
      : null,
    posts: thread ? postsFor(thread.id, req.user.id) : [],
  });
});

app.post(
  '/api/discussions/:scopeType/:scopeId/posts',
  requireCsrf,
  requireActive,
  (req, res) => {
    const { scopeType, scopeId } = req.params;
    if (!['thesis', 'assignment'].includes(scopeType)) {
      return res.status(400).json({ error: 'Unknown discussion type.', code: 'SCOPE_INVALID' });
    }
    const body = parseBody(
      z.object({
        body: z.string().trim().min(2).max(4000),
        parentId: z.string().max(80).optional().nullable(),
        title: z.string().trim().max(140).optional().default('Discussion'),
      }),
      req,
      res,
    );
    if (!body) return;
    let thread = threadFor(scopeType, scopeId);
    if (!thread) {
      const id = newId('th');
      db.prepare(
        `INSERT INTO threads (id, scope_type, scope_id, title, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(id, scopeType, scopeId, body.title || 'Discussion', req.user.id, nowIso());
      thread = threadFor(scopeType, scopeId);
    }
    if (body.parentId) {
      const parent = db.prepare('SELECT id, thread_id FROM posts WHERE id = ?').get(body.parentId);
      if (!parent || parent.thread_id !== thread.id) {
        return res.status(400).json({ error: 'That reply target is no longer available.', code: 'PARENT_INVALID' });
      }
    }

    const result = evaluate(body.body);
    recordHits({
      userId: req.user.id,
      userName: req.user.name,
      contentType: 'discussion',
      text: body.body,
      result,
    });

    if (result.action === 'block') {
      return res.status(422).json({
        error:
          'Your comment was not posted because it contains language the community guidelines do not allow. Please revise it and try again.',
        code: 'CONTENT_BLOCKED',
        matches: result.matches.map((match) => match.phrase),
      });
    }

    const status = result.action === 'flag' ? 'flagged' : result.action === 'mask' ? 'masked' : 'visible';
    const finalBody = result.action === 'mask' ? result.maskedText : body.body;
    const id = newId('post');
    const now = nowIso();
    db.prepare(
      `INSERT INTO posts (id, thread_id, parent_id, author_id, author_name, author_role, body, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      thread.id,
      body.parentId ?? null,
      req.user.id,
      req.user.name,
      req.user.role,
      finalBody,
      status,
      now,
      now,
    );
    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    res.status(201).json({
      post: {
        id: post.id,
        threadId: post.thread_id,
        parentId: post.parent_id,
        authorId: post.author_id,
        authorName: post.author_name,
        authorRole: post.author_role,
        body: post.body,
        status: post.status,
        lightCount: 0,
        litByMe: false,
        createdAt: post.created_at,
      },
      moderation: status,
      message:
        status === 'flagged'
          ? 'Your comment is saved and will appear once a moderator reviews it.'
          : status === 'masked'
            ? 'Your comment was posted with some wording masked to meet the community guidelines.'
            : null,
    });
  },
);

app.post(
  '/api/discussions/posts/:id/light',
  requireCsrf,
  requireActive,
  (req, res) => {
    const post = db.prepare('SELECT id, status FROM posts WHERE id = ?').get(req.params.id);
    if (!post || !['visible', 'masked'].includes(post.status)) {
      return res.status(404).json({ error: 'Comment not found.', code: 'NOT_FOUND' });
    }
    const existing = db
      .prepare('SELECT 1 FROM post_lights WHERE post_id = ? AND user_id = ?')
      .get(post.id, req.user.id);
    if (existing) {
      db.prepare('DELETE FROM post_lights WHERE post_id = ? AND user_id = ?').run(post.id, req.user.id);
    } else {
      db.prepare('INSERT INTO post_lights (post_id, user_id, created_at) VALUES (?, ?, ?)').run(
        post.id,
        req.user.id,
        nowIso(),
      );
    }
    const { count } = db
      .prepare('SELECT COUNT(*) AS count FROM post_lights WHERE post_id = ?')
      .get(post.id);
    res.json({ lit: !existing, lightCount: count });
  },
);

app.post(
  '/api/moderation/scan',
  requireCsrf,
  requireActive,
  (req, res) => {
    const body = parseBody(
      z.object({ text: z.string().min(1).max(8000), contentType: z.string().max(40).optional() }),
      req,
      res,
    );
    if (!body) return;
    if (setting('scanSharedJournal', false) !== true) {
      return res.json({ enabled: false, action: 'none', maskedText: body.text, matches: [] });
    }
    const result = evaluate(body.text);
    recordHits({
      userId: req.user.id,
      userName: req.user.name,
      contentType: body.contentType ?? 'shared_journal',
      text: body.text,
      result,
    });
    res.json({
      enabled: true,
      action: result.action,
      maskedText: result.maskedText,
      matches: result.matches.map((match) => ({ phrase: match.phrase, action: match.action })),
    });
  },
);

/* ------------------------------------------------------------------ */
/* Administration                                                      */
/* ------------------------------------------------------------------ */

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at ASC').all();
  res.json({ users: rows.map(publicUser) });
});

app.patch(
  '/api/admin/users/:id',
  requireCsrf,
  requireAdmin,
  (req, res) => {
    if (req.params.id === req.user.id) {
      return res.status(400).json({
        error: 'Use your own account settings to change your name or password; you cannot change your own role or status here.',
        code: 'SELF_CHANGE',
      });
    }
    const body = parseBody(
      z.object({
        role: z.enum(['student', 'faculty', 'admin']).optional(),
        status: z.enum(['pending_verification', 'pending_approval', 'active', 'suspended']).optional(),
      }),
      req,
      res,
    );
    if (!body) return;
    if (!body.role && !body.status) {
      return res.status(400).json({ error: 'Choose a role or status to change.', code: 'NOTHING_TO_CHANGE' });
    }
    const target = findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Account not found.', code: 'NOT_FOUND' });
    if (target.role === 'admin') {
      const admins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND status = 'active'").get();
      if (admins.count <= 1 && (body.role && body.role !== 'admin')) {
        return res.status(400).json({ error: 'Keep at least one active administrator.', code: 'LAST_ADMIN' });
      }
    }
    if (body.status === 'active' && !target.email_verified_at) {
      return res.status(400).json({
        error: 'This account has not verified its email yet, so it cannot be approved.',
        code: 'EMAIL_UNVERIFIED',
      });
    }
    const now = nowIso();
    const role = body.role ?? target.role;
    const status = body.status ?? target.status;
    db.prepare(
      `UPDATE users SET role = ?, status = ?, requested_role = ?, updated_at = ? WHERE id = ?`,
    ).run(role, status, role, now, target.id);
    if (status === 'suspended') destroyAllSessions(target.id);
    res.json({ user: publicUser(findUserById(target.id)) });
  },
);

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const users = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const pending = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE status = 'pending_approval'")
    .get().count;
  const flagged = db.prepare("SELECT COUNT(*) AS count FROM posts WHERE status = 'flagged'").get().count;
  const hits = db.prepare('SELECT COUNT(*) AS count FROM filter_hits').get().count;
  const rules = db.prepare('SELECT COUNT(*) AS count FROM filter_rules').get().count;
  res.json({ users, pending, flagged, hits, rules });
});

function rulePayload(row) {
  return {
    id: row.id,
    phrase: row.phrase,
    matchType: row.match_type,
    severity: row.severity,
    action: row.action,
    enabled: Boolean(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

app.get('/api/admin/filters', requireAdmin, (req, res) => {
  const rules = db.prepare('SELECT * FROM filter_rules ORDER BY created_at ASC').all().map(rulePayload);
  const exceptions = db
    .prepare('SELECT * FROM filter_exceptions ORDER BY created_at ASC')
    .all()
    .map((row) => ({ id: row.id, phrase: row.phrase, note: row.note, createdAt: row.created_at }));
  res.json({
    rules,
    exceptions,
    settings: { scanSharedJournal: setting('scanSharedJournal', false) === true },
  });
});

const ruleSchema = z.object({
  phrase: z.string().trim().min(1).max(120),
  matchType: z.enum(['exact', 'contains', 'wildcard']),
  severity: z.enum(['low', 'medium', 'high']),
  action: z.enum(['block', 'flag', 'mask']),
  enabled: z.boolean().optional(),
});

app.post('/api/admin/filters', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(ruleSchema, req, res);
  if (!body) return;
  if (body.matchType === 'wildcard' && !/[*?]/.test(body.phrase)) {
    return res.status(400).json({
      error: 'A wildcard rule needs * or ? so it can match variations.',
      code: 'WILDCARD_REQUIRED',
    });
  }
  const duplicate = db
    .prepare('SELECT id FROM filter_rules WHERE phrase = ? COLLATE NOCASE AND match_type = ?')
    .get(body.phrase, body.matchType);
  if (duplicate) {
    return res.status(409).json({ error: 'That rule already exists.', code: 'DUPLICATE_RULE' });
  }
  const id = newId('rule');
  const now = nowIso();
  db.prepare(
    `INSERT INTO filter_rules (id, phrase, match_type, severity, action, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, body.phrase, body.matchType, body.severity, body.action, (body.enabled ?? true) ? 1 : 0, now, now);
  res.status(201).json({ rule: rulePayload(db.prepare('SELECT * FROM filter_rules WHERE id = ?').get(id)) });
});

app.patch('/api/admin/filters/:id', requireCsrf, requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM filter_rules WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Rule not found.', code: 'NOT_FOUND' });
  const body = parseBody(ruleSchema.partial(), req, res);
  if (!body) return;
  const next = {
    phrase: body.phrase ?? existing.phrase,
    matchType: body.matchType ?? existing.match_type,
    severity: body.severity ?? existing.severity,
    action: body.action ?? existing.action,
    enabled: body.enabled ?? Boolean(existing.enabled),
  };
  if (next.matchType === 'wildcard' && !/[*?]/.test(next.phrase)) {
    return res.status(400).json({
      error: 'A wildcard rule needs * or ? so it can match variations.',
      code: 'WILDCARD_REQUIRED',
    });
  }
  const duplicate = db
    .prepare('SELECT id FROM filter_rules WHERE phrase = ? COLLATE NOCASE AND match_type = ? AND id <> ?')
    .get(next.phrase, next.matchType, existing.id);
  if (duplicate) return res.status(409).json({ error: 'That rule already exists.', code: 'DUPLICATE_RULE' });
  db.prepare(
    `UPDATE filter_rules SET phrase = ?, match_type = ?, severity = ?, action = ?, enabled = ?, updated_at = ? WHERE id = ?`,
  ).run(next.phrase, next.matchType, next.severity, next.action, next.enabled ? 1 : 0, nowIso(), existing.id);
  res.json({ rule: rulePayload(db.prepare('SELECT * FROM filter_rules WHERE id = ?').get(existing.id)) });
});

app.delete('/api/admin/filters/:id', requireCsrf, requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM filter_rules WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Rule not found.', code: 'NOT_FOUND' });
  res.json({ ok: true });
});

app.post('/api/admin/filters/test', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(z.object({ text: z.string().min(1).max(4000) }), req, res);
  if (!body) return;
  const result = evaluate(body.text);
  res.json({
    action: result.action,
    maskedText: result.maskedText,
    matches: result.matches.map((match) => ({
      phrase: match.phrase,
      matchType: match.matchType,
      severity: match.severity,
      action: match.action,
      matched: match.matched,
    })),
  });
});

app.post('/api/admin/filters/import', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(z.object({ csv: z.string().min(1).max(500000) }), req, res);
  if (!body) return;
  const rows = parseCsv(body.csv);
  if (!rows.length) return res.status(400).json({ error: 'No rows found in that CSV.', code: 'EMPTY_CSV' });
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const hasHeader = header.includes('phrase');
  const data = hasHeader ? rows.slice(1) : rows;
  const index = (name, fallback) => (hasHeader ? header.indexOf(name) : fallback);
  const phraseAt = index('phrase', 0);
  const typeAt = index('match_type', 1);
  const severityAt = index('severity', 2);
  const actionAt = index('action', 3);
  const enabledAt = index('enabled', 4);

  let imported = 0;
  let skipped = 0;
  const insert = db.prepare(
    `INSERT INTO filter_rules (id, phrase, match_type, severity, action, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const row of data) {
    const phrase = (row[phraseAt] ?? '').trim();
    const matchType = (row[typeAt] ?? 'exact').trim().toLowerCase();
    const severity = (row[severityAt] ?? 'medium').trim().toLowerCase();
    const action = (row[actionAt] ?? 'flag').trim().toLowerCase();
    const enabledRaw = (row[enabledAt] ?? 'true').trim().toLowerCase();
    const enabled = !['false', '0', 'no', 'disabled'].includes(enabledRaw);
    if (
      !phrase ||
      !['exact', 'contains', 'wildcard'].includes(matchType) ||
      !['low', 'medium', 'high'].includes(severity) ||
      !['block', 'flag', 'mask'].includes(action)
    ) {
      skipped += 1;
      continue;
    }
    const duplicate = db
      .prepare('SELECT id FROM filter_rules WHERE phrase = ? COLLATE NOCASE AND match_type = ?')
      .get(phrase, matchType);
    if (duplicate) {
      skipped += 1;
      continue;
    }
    const now = nowIso();
    insert.run(newId('rule'), phrase, matchType, severity, action, enabled ? 1 : 0, now, now);
    imported += 1;
  }
  res.json({ imported, skipped, total: data.length });
});

app.get('/api/admin/filters/export', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM filter_rules ORDER BY created_at ASC').all();
  const lines = ['phrase,match_type,severity,action,enabled'];
  for (const row of rows) {
    lines.push(
      [row.phrase, row.match_type, row.severity, row.action, row.enabled ? 'true' : 'false']
        .map(csvCell)
        .join(','),
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="lantern-word-filter.csv"');
  res.send(lines.join('\n'));
});

app.post('/api/admin/filters/exceptions', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(
    z.object({ phrase: z.string().trim().min(1).max(120), note: z.string().trim().max(240).optional().default('') }),
    req,
    res,
  );
  if (!body) return;
  if (db.prepare('SELECT id FROM filter_exceptions WHERE phrase = ? COLLATE NOCASE').get(body.phrase)) {
    return res.status(409).json({ error: 'That exception already exists.', code: 'DUPLICATE_EXCEPTION' });
  }
  const id = newId('exc');
  db.prepare('INSERT INTO filter_exceptions (id, phrase, note, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    body.phrase,
    body.note,
    nowIso(),
  );
  res.status(201).json({ exception: { id, phrase: body.phrase, note: body.note } });
});

app.delete('/api/admin/filters/exceptions/:id', requireCsrf, requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM filter_exceptions WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Exception not found.', code: 'NOT_FOUND' });
  res.json({ ok: true });
});

app.get('/api/admin/filter-hits', requireAdmin, (req, res) => {
  const clauses = [];
  const params = [];
  const from = String(req.query.from ?? '').trim();
  const to = String(req.query.to ?? '').trim();
  const rule = String(req.query.rule ?? '').trim();
  const action = String(req.query.action ?? '').trim();
  if (from) {
    clauses.push('created_at >= ?');
    params.push(`${from}T00:00:00.000Z`);
  }
  if (to) {
    clauses.push('created_at <= ?');
    params.push(`${to}T23:59:59.999Z`);
  }
  if (rule) {
    clauses.push('(rule_id = ? OR rule_phrase = ?)');
    params.push(rule, rule);
  }
  if (action && ['block', 'flag', 'mask'].includes(action)) {
    clauses.push('action = ?');
    params.push(action);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM filter_hits ${where} ORDER BY created_at DESC LIMIT 200`)
    .all(...params);
  res.json({
    hits: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      userName: row.user_name,
      contentType: row.content_type,
      snippet: row.snippet,
      ruleId: row.rule_id,
      rulePhrase: row.rule_phrase,
      action: row.action,
      createdAt: row.created_at,
    })),
  });
});

app.patch('/api/admin/settings', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(z.object({ scanSharedJournal: z.boolean() }), req, res);
  if (!body) return;
  setSetting('scanSharedJournal', body.scanSharedJournal);
  res.json({ settings: { scanSharedJournal: body.scanSharedJournal } });
});

app.get('/api/admin/moderation', requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, t.scope_type, t.scope_id
       FROM posts p JOIN threads t ON t.id = p.thread_id
       WHERE p.status = 'flagged' ORDER BY p.created_at ASC`,
    )
    .all();
  const profiles = db
    .prepare(
      `SELECT r.id, r.user_id, r.name, r.bio, r.created_at, u.name AS current_name, u.bio AS current_bio
       FROM profile_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.status = 'pending' ORDER BY r.created_at ASC`,
    )
    .all();
  res.json({
    posts: rows.map((row) => ({
      id: row.id,
      threadId: row.thread_id,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      authorId: row.author_id,
      authorName: row.author_name,
      authorRole: row.author_role,
      body: row.body,
      status: row.status,
      createdAt: row.created_at,
    })),
    profiles: profiles.map((row) => ({
      id: row.id,
      userId: row.user_id,
      name: row.name,
      bio: row.bio,
      currentName: row.current_name,
      currentBio: row.current_bio,
      createdAt: row.created_at,
    })),
  });
});

app.post('/api/admin/moderation/:id', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(z.object({ decision: z.enum(['approve', 'remove']) }), req, res);
  if (!body) return;
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Comment not found.', code: 'NOT_FOUND' });
  if (post.status !== 'flagged') {
    return res.status(400).json({ error: 'That comment is not waiting for moderation.', code: 'NOT_FLAGGED' });
  }
  db.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?').run(
    body.decision === 'approve' ? 'visible' : 'removed',
    nowIso(),
    post.id,
  );
  res.json({ ok: true, status: body.decision === 'approve' ? 'visible' : 'removed' });
});

app.post('/api/admin/moderation/profiles/:id', requireCsrf, requireAdmin, (req, res) => {
  const body = parseBody(z.object({ decision: z.enum(['approve', 'reject']) }), req, res);
  if (!body) return;
  const review = db.prepare('SELECT * FROM profile_reviews WHERE id = ?').get(req.params.id);
  if (!review) return res.status(404).json({ error: 'Profile change not found.', code: 'NOT_FOUND' });
  if (review.status !== 'pending') {
    return res.status(400).json({ error: 'That profile change is not waiting for review.', code: 'NOT_PENDING' });
  }
  const target = findUserById(review.user_id);
  if (!target) return res.status(404).json({ error: 'Account not found.', code: 'NOT_FOUND' });
  const approved = body.decision === 'approve';
  if (approved) {
    db.prepare('UPDATE users SET name = ?, bio = ?, updated_at = ? WHERE id = ?').run(
      review.name,
      review.bio,
      nowIso(),
      review.user_id,
    );
  }
  db.prepare('UPDATE profile_reviews SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?').run(
    approved ? 'approved' : 'rejected',
    nowIso(),
    req.user.id,
    review.id,
  );
  res.json({ ok: true, status: approved ? 'approved' : 'rejected', user: publicUser(findUserById(review.user_id)) });
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const input = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((cell) => String(cell).trim().length));
}

app.use((req, res) => {
  res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
});

app.use((error, req, res, next) => {
  console.error('[api]', error);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: 'Something went wrong on the server.', code: 'SERVER_ERROR' });
});

assertProductionReady();

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[lantern-api] listening on http://0.0.0.0:${config.port}`);
  console.log(`[lantern-api] allowed origins: ${config.origins.join(', ')}`);
  console.log(`[lantern-api] allowed email domains: ${config.allowedDomains.join(', ')}`);
  if (!config.smtp.host) {
    console.log('[lantern-api] SMTP is not configured; account links are printed to this console in development.');
  }
});
