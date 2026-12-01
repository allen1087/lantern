# LANTERN

**A Digital Philosophical Reflection and Thesis Repository for Ethical Self-Reflection and Academic Engagement**
Philosophy Department, Mindanao State University – Iligan Institute of Technology (MSU-IIT)

LANTERN pairs a private, local-first philosophical reflection journal with a departmental thesis
repository and a moderated discussion space. Accounts, sessions, access requests, public posts and
moderation are handled by the department API; journals, thesis records, uploads and reading notes remain
in the browser unless their owner chooses to share something.

---

## Run it

Requirements: Node.js 24+ (the API uses the built-in `node:sqlite` module), npm, and a modern browser.

```bash
npm install
cp server/.env.example .env
# edit .env: set APP_ORIGIN, the four SEED_*_PASSWORD values, and SMTP details
npm run seed
npm run dev        # web on http://localhost:3000, API on http://localhost:4000
```

`npm run dev` runs Vite and the Express API together. Vite proxies `/api` to the API. The seed script
creates four department accounts (one administrator, one faculty member, two students) and the starter
word-filter list. Account emails come from `SEED_*_EMAIL`; passwords **only** come from
`SEED_*_PASSWORD` environment variables and are stored as Argon2id hashes.

Other scripts:

```bash
npm run typecheck  # TypeScript, no emit
npm run build      # typecheck + production build (includes the service worker)
npm run preview    # serve the production SPA (proxy the API separately in production)
npm run seed       # create the seeded accounts and starter filter rules
npm start          # start only the API
```

Seeding refuses to run when `NODE_ENV=production` unless `ALLOW_SEED=true` is explicitly set. Never put
real credentials in a committed file. In development, verification and reset links are printed to the API
console; in production they are sent through SMTP.

### Deployment shape

- Serve the built SPA (`dist/`) over HTTPS and reverse-proxy `/api` to the Node process.
- Set `APP_ORIGIN` to the public HTTPS origin. Session cookies are `HttpOnly`, `Secure` and
  `SameSite=Lax`; CSRF uses a same-site cookie plus an `X-CSRF-Token` header and an Origin check.
- Set `ALLOWED_EMAIL_DOMAINS`, `DATABASE_PATH`, and SMTP variables in the server environment.
- Run the seed only in a controlled environment, then set `ALLOW_SEED=false` (or omit it).
- Back up `server/lantern.db` / its WAL files. The API is a single Node process; use a process supervisor
  and a reverse proxy with HTTPS.

---

## Accounts and security

Implemented in `server/index.mjs`, `server/auth.mjs` and `server/db.mjs`:

- Email + password signup with school-domain validation (`ALLOWED_EMAIL_DOMAINS`, default
  `msuiit.edu.ph`), 10-character minimum, common-password rejection, password-strength feedback, and a
  required terms/community-guidelines checkbox.
- Argon2id hashes. Generic “Invalid email or password” responses. Five failed attempts lock the account
  for 15 minutes; request and login routes are also IP-rate-limited.
- Nodemailer verification and password-reset email. Verification links expire in 24 hours; reset links
  expire in 30 minutes and work once.
- Students become active after verification. Faculty requests stay `pending_approval` until an
  administrator approves them. Unverified and pending accounts can sign in but cannot post.
- Opaque server-side sessions with hashed tokens, seven-day sliding inactivity expiry, “Remember me”
  persistence, ordinary logout, and “log out of all devices”.
- Account settings for name, bio, password and account deletion. Names and bios pass through the word
  filter. Deleted accounts leave public comments attributed to “Former member”.
- Administrators manage roles and statuses in **Admin → Accounts**. Every admin API checks the session
  role on the server; route guards in the SPA are convenience, not the security boundary.

---

## Word filter and moderation

The new **Admin → Word Filter** section manages server-side rules:

- Rule fields: phrase, match type (`exact`, `contains`, or wildcard/regex-lite with `*`/`?`), severity,
  action (`block`, `flag`, `mask`), and enabled state.
- Matching normalizes case, accents and common substitutions (`@`→a, `0`→o, `1`→i, `3`→e, `4`→a,
  `5`→s, `7`→t), collapses repeated letters, and respects word boundaries. A short “contains” rule is
  matched only as a whole word, and approved exceptions are checked before a rule fires (avoiding the
  Scunthorpe problem).
- Rules apply to discussion threads, replies, quote reposts, thesis and assignment discussion comments,
  display names and bios. Optional scanning applies to a journal entry only when its owner chooses to share it; private
  journal entries are never scanned.
- **Block** rejects the submission with a friendly explanation and lets the author revise and resubmit.
  **Flag** saves the content for the moderation queue, hidden from other members until approved.
  **Mask** replaces matched words with asterisks.
- Admin features include a dry-run test box, enable/disable/edit/delete, approved exceptions, CSV import
  and export, and a filter-hit report filterable by date, rule and action.
- The starter list contains common English and Filipino/Bisaya profanity, stored as editable data.

---

## Feature overview

### Reflection journal (students)
- Six traditions (Stoicism, Confucianism, Buddhism, Kantian Ethics, Virtue Ethics, plus an existential
  lens), 15 prompts each, morning intention and evening review.
- Debounced autosave to IndexedDB, mood/tags/title, lens-based reframes, a month calendar, a gentle
  streak, weekly summary, PDF/Markdown export, per-entry adviser sharing and a device-level PIN lock.
- Local-first and private; the server is consulted only if sharing is enabled and the admin has turned on
  shared-entry scanning.

### Thesis repository
- Search, filter and sort; detail pages with metadata, abstract, keywords, APA/MLA citations, related
  works, bookmarks, annotations and a moderated threaded discussion.
- Student submission with PDF stored in IndexedDB; faculty review states, comments, revision and approval;
  admin publication and access levels (public, department, embargoed).
- Thesis records and PDFs remain local to the browser in this edition; discussions are server-backed and
  filtered.

### Assignments and engagement
- Faculty assignments, student responses linked to a journal entry, per-submission feedback, anonymised
  class themes, and moderated assignment discussions.

### Cross-cutting
- React 18 + TypeScript + Vite + Tailwind, React Router, Dexie for private local data.
- Navy/gold/lantern palette, Playfair Display + Inter, dark and light themes, responsive layouts,
  installable PWA shell, focus states, skip link and reduced-motion support.

---

## Project structure

```
server/
  index.mjs        Express API, auth, admin, discussions, moderation
  auth.mjs         sessions, CSRF, rate limiting, role middleware
  db.mjs           SQLite schema and helpers
  filter.mjs       normalization, matching, masking, logging, starter rules
  mail.mjs         Nodemailer templates and development console links
  seed.mjs         four seed accounts + starter filter list
  .env.example     server environment placeholders (no real secrets)
src/
  components/      layout, UI, lantern, charts, discussion, admin tools
  data/            lenses (90 prompts), local sample content
  lib/             API client, password policy, moderation scan, Dexie, AI, exports, permissions
  pages/           auth pages, dashboard, journal, repository, review, assignments, admin, settings, account
  state/           AppContext (server session + local settings, streak and PIN)
  types/           typed domain models
```

The API database is SQLite (`server/lantern.db`). Tables include `users`, `sessions`, `tokens`,
`threads`, `posts`, `filter_rules`, `filter_exceptions`, `filter_hits` and `app_settings`.

---

## Limits and deliberate boundaries

- Journal entries, thesis submissions/PDFs, bookmarks and annotations remain local-first. Server-side
  authentication and authorization cover accounts, profiles, access requests, discussions and moderation;
  moving every private module to multi-device server storage is a separate migration.
- The journal PIN is a screen lock, not encryption of IndexedDB.
- SMTP is required in production. Without it, development prints verification/reset links to the server
  console; production refuses to start.
- Rate-limit counters are in-process. A multi-instance deployment needs a shared store.
- University SSO/OIDC is not wired; the seed and signup/password flows are the pilot authentication path.
- Discussion content and filter hits live on the server. Seeded theses and journal entries remain sample
  local content and are dated relative to first run.
- The optional on-device reflection model is a one-time CDN download and falls back to offline templates.
- No real-time notifications or multi-device journal sync.

---

## Credits

Design, code and sample content created for the Philosophy Department of MSU-IIT. Philosophical summaries
are pedagogical paraphrases, not substitutes for primary texts. The lantern is drawn in SVG; PWA icons are
generated by `scripts/make-icons.mjs`.
