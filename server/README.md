# LANTERN API — private server notes

This directory contains the Node/Express API. It is the only place where credentials are configured.
Never commit `.env`, real seed passwords, SMTP credentials, or the SQLite database.

## Local setup

1. From the repository root: `cp server/.env.example .env`.
2. Set:
   - `APP_ORIGIN` — the exact browser origin, e.g. `http://localhost:3000` or the HTTPS preview URL.
   - `ALLOWED_EMAIL_DOMAINS` — comma-separated school domains.
   - `SEED_ADMIN_PASSWORD`, `SEED_FACULTY_PASSWORD`, `SEED_STUDENT1_PASSWORD`,
     `SEED_STUDENT2_PASSWORD` — placeholders only in `.env.example`; use strong unique values locally.
   - Optional: `SEED_*_EMAIL` to change the seeded addresses.
   - SMTP settings for real mail delivery in production.
3. `npm install`
4. `npm run seed`
5. `npm run dev` (starts the API and Vite together).

The seed creates exactly four accounts: one administrator, one faculty member and two students. Passwords
are never written to source, logs or SQLite in plain text; only Argon2id hashes are stored. The script
skips accounts that already exist, so it is safe to rerun.

## Production

- Set `NODE_ENV=production` in the **server process environment**, not in the root `.env` consumed by Vite.
- Seeding is refused unless `ALLOW_SEED=true` is explicitly present. Seed once in a controlled step, then
  disable it.
- `SMTP_HOST` is required in production. The API will refuse to start without it; verification and reset
  emails cannot be delivered otherwise.
- `APP_ORIGIN` must be HTTPS. Session cookies are `HttpOnly; Secure; SameSite=Lax`.
- Protect and back up `DATABASE_PATH` (`server/lantern.db`) plus `-wal`/`-shm`.
- Put a TLS reverse proxy in front of the API and serve the built SPA from `dist/`.
- Rate limits are in-process; use one API instance or add a shared rate-limit store before scaling out.

## Security model

- Server-side sessions are opaque random tokens; only SHA-256 token digests are stored. Idle sessions
  expire after seven days. “Log out of all devices” deletes every session for the user.
- CSRF uses a readable same-site cookie compared to `X-CSRF-Token` on every mutation, plus an Origin check.
- Authorization middleware runs on every protected endpoint: `requireAuth`, `requireActive` and
  `requireAdmin`. Content posting additionally requires verified email and an active account.
- Login is generic on failure and locks an account for 15 minutes after five failures. Signup, login,
  resend and reset routes have per-IP limits.
- Verification and reset tokens are hashed, single-use and expiring.
- Public posts and profiles are normalized and checked by the word filter. A flagged comment is held from
  everyone but its author; a flagged name or bio change is held in the moderation queue, and the member's
  current profile stays live until an administrator approves or rejects the change. Private journal content is not
  sent to the API unless the owner enables sharing and the admin has enabled shared-entry scanning.

## Data

SQLite schema: `users`, `sessions`, `tokens`, `threads`, `posts`, `filter_rules`, `filter_exceptions`,
`filter_hits`, `app_settings`.

The API performs no management of the local journal/thesis IndexedDB; those modules remain local-first.
