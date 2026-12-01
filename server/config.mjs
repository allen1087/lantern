import path from 'node:path';

const origins = (process.env.APP_ORIGIN ?? 'http://localhost:3000')
  .split(',')
  .map((value) => value.trim().replace(/\/$/, ''))
  .filter(Boolean);

if (!origins.length) origins.push('http://localhost:3000');

const allowedDomains = (process.env.ALLOWED_EMAIL_DOMAINS ?? 'msuiit.edu.ph,my.iit.edu.ph')
  .split(',')
  .map((value) => value.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);

// Personal addresses that may sign up despite their domain (e.g. a department admin).
const adminEmailAllowlist = (process.env.ADMIN_EMAIL_ALLOWLIST ?? '')
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 4000),
  origins,
  allowedDomains,
  adminEmailAllowlist,
  dbPath: process.env.DATABASE_PATH ?? path.resolve('server/lantern.db'),
  secureCookies:
    process.env.COOKIE_SECURE === 'true' ||
    origins.every((origin) => origin.startsWith('https://')),
  sessionCookie: 'lantern_session',
  csrfCookie: 'lantern_csrf',
  sessionIdleDays: 7,
  rememberDays: 30,
  allowSeed: process.env.ALLOW_SEED === 'true',
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? 'LANTERN <no-reply@msuiit.edu.ph>',
  },
  seed: {
    adminEmail: process.env.SEED_ADMIN_EMAIL ?? 'cristina.abellana@msuiit.edu.ph',
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? '',
    facultyEmail: process.env.SEED_FACULTY_EMAIL ?? 'elias.marapao@msuiit.edu.ph',
    facultyPassword: process.env.SEED_FACULTY_PASSWORD ?? '',
    student1Email: process.env.SEED_STUDENT1_EMAIL ?? 'amara.villanueva@msuiit.edu.ph',
    student1Password: process.env.SEED_STUDENT1_PASSWORD ?? '',
    student2Email: process.env.SEED_STUDENT2_EMAIL ?? 'kenji.sarmiento@msuiit.edu.ph',
    student2Password: process.env.SEED_STUDENT2_PASSWORD ?? '',
    studentPassword: process.env.SEED_STUDENT_PASSWORD ?? '',
  },
};

export function assertProductionReady() {
  if (!config.isProduction) return;
  if (!config.smtp.host) {
    throw new Error('SMTP_HOST is required in production so verification and reset emails can be sent.');
  }
  if (config.origins.some((origin) => origin.startsWith('http://'))) {
    throw new Error('APP_ORIGIN must use https:// in production.');
  }
}

export function isEmailDomainAllowed(email) {
  const value = String(email).toLowerCase();
  if (config.adminEmailAllowlist.includes(value)) return true;
  const domain = value.split('@').pop() ?? '';
  return config.allowedDomains.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`),
  );
}

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  return config.origins.includes(origin.replace(/\/$/, ''));
}
