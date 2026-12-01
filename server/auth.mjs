import crypto from 'node:crypto';
import { config, isAllowedOrigin } from './config.mjs';
import { addDays, db, nowIso, pendingProfileFor, publicUser, randomToken, sha256 } from './db.mjs';

const IDLE_MS = config.sessionIdleDays * 24 * 60 * 60 * 1000;

function parseCookies(req) {
  const header = req.headers.cookie ?? '';
  const jar = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    jar[key] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return jar;
}

function cookie(req, res, name, value, { maxAge, httpOnly }) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'SameSite=Lax',
  ];
  if (httpOnly) parts.push('HttpOnly');
  if (config.secureCookies) parts.push('Secure');
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.floor(maxAge / 1000)}`);
  res.append('Set-Cookie', parts.join('; '));
}

export function clearCookie(res, name) {
  res.append(
    'Set-Cookie',
    `${name}=; Path=/; Max-Age=0; SameSite=Lax${config.secureCookies ? '; Secure' : ''}${name === config.sessionCookie ? '; HttpOnly' : ''}`,
  );
}

export function ensureCsrf(req, res) {
  const jar = parseCookies(req);
  let token = jar[config.csrfCookie];
  if (!token || token.length < 24) {
    token = randomToken();
    cookie(req, res, config.csrfCookie, token, { httpOnly: false, maxAge: config.rememberDays * 86400000 });
  }
  return token;
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * Double-submit CSRF plus an Origin check. Auth endpoints are included because
 * the CSRF cookie is issued by GET /api/auth/session before any form is shown.
 */
export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({ error: 'Request origin not allowed.', code: 'ORIGIN_REJECTED' });
  }
  const jar = parseCookies(req);
  const header = req.headers['x-csrf-token'];
  if (!jar[config.csrfCookie] || !header || !safeEqual(jar[config.csrfCookie], header)) {
    return res.status(403).json({ error: 'Your session security token expired. Refresh and try again.', code: 'CSRF' });
  }
  next();
}

export function createSession(req, res, userId, remember = false) {
  const token = randomToken();
  const id = sha256(token);
  const created = nowIso();
  const expires = addDays(config.sessionIdleDays);
  db.prepare(
    `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, created, created, expires, req.ip ?? '', req.headers['user-agent'] ?? '');
  const maxAge = remember ? config.rememberDays * 86400000 : undefined;
  cookie(req, res, config.sessionCookie, token, { httpOnly: true, maxAge });
  ensureCsrf(req, res);
  return { id, token, expires };
}

export function destroySession(req, res) {
  const jar = parseCookies(req);
  const token = jar[config.sessionCookie];
  if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
  clearCookie(res, config.sessionCookie);
}

export function destroyAllSessions(userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function loadSession(req) {
  const jar = parseCookies(req);
  const token = jar[config.sessionCookie];
  if (!token) return null;
  const id = sha256(token);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, u.*
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .get(id);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return null;
  }
  if (row.status === 'suspended') {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return null;
  }
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (Date.now() - lastSeen > IDLE_MS) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return null;
  }
  const now = nowIso();
  db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?').run(
    now,
    addDays(config.sessionIdleDays),
    id,
  );
  return { sessionId: id, user: row };
}

export function currentUser(req, res, next) {
  const loaded = loadSession(req);
  req.user = loaded?.user ?? null;
  req.sessionId = loaded?.sessionId ?? null;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' });
  next();
}

export function requireActive(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' });
  if (!req.user.email_verified_at) {
    return res.status(403).json({
      error: 'Verify your school email before posting or sharing.',
      code: 'EMAIL_UNVERIFIED',
    });
  }
  if (req.user.status !== 'active') {
    return res.status(403).json({
      error:
        req.user.status === 'pending_approval'
          ? 'Your faculty account is waiting for department approval.'
          : 'This account is not able to post right now.',
      code: 'ACCOUNT_NOT_ACTIVE',
    });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' });
  if (req.user.role !== 'admin' || req.user.status !== 'active') {
    return res.status(403).json({ error: 'Administrator access is required.', code: 'FORBIDDEN' });
  }
  next();
}

export function sessionPayload(req, res) {
  const csrfToken = ensureCsrf(req, res);
  return {
    user: publicUser(req.user),
    pendingProfile: req.user ? pendingProfileFor(req.user.id) : null,
    csrfToken,
    sessionExpiresInDays: config.sessionIdleDays,
  };
}

export function rateLimiter({ windowMs, max, key = (req) => req.ip ?? 'unknown' }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const id = key(req);
    const bucket = buckets.get(id);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(id, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
      return res.status(429).json({
        error: 'Too many attempts. Please wait a few minutes and try again.',
        code: 'RATE_LIMITED',
      });
    }
    next();
  };
}
