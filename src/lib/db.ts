import Dexie, { type Table } from 'dexie';
import type {
  Annotation,
  AppSettings,
  Area,
  Assignment,
  Bookmark,
  Entry,
  Post,
  ReviewComment,
  SettingRow,
  StoredFile,
  Submission,
  Thesis,
  Thread,
  User,
} from '../types/models';

export const db = new Dexie('lantern') as Dexie & {
  users: Table<User, string>;
  entries: Table<Entry, string>;
  theses: Table<Thesis, string>;
  files: Table<StoredFile, string>;
  areas: Table<Area, string>;
  assignments: Table<Assignment, string>;
  submissions: Table<Submission, string>;
  reviewComments: Table<ReviewComment, string>;
  threads: Table<Thread, string>;
  posts: Table<Post, string>;
  bookmarks: Table<Bookmark, string>;
  annotations: Table<Annotation, string>;
  settings: Table<SettingRow, string>;
};

db.version(1).stores({
  users: 'id, role, name, adviserId',
  entries: 'id, studentId, date, lens, assignmentId, [studentId+date]',
  theses: 'id, status, year, areaId, lens, authorId, adviserId',
  files: 'id',
  areas: 'id, name',
  assignments: 'id, createdBy, dueDate',
  submissions: 'id, assignmentId, studentId, [assignmentId+studentId]',
  reviewComments: 'id, thesisId, createdAt',
  threads: 'id, scopeType, scopeId',
  posts: 'id, threadId, createdAt',
  bookmarks: 'id, userId, thesisId, [userId+thesisId]',
  annotations: 'id, thesisId, userId',
  settings: 'key',
});

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultLens: 'stoicism',
  pinHash: null,
  aiEnabled: true,
  aiProvider: 'rule',
  reduceGlow: false,
};

export const SETTINGS_KEY = 'app-settings';
export const SESSION_KEY = 'lantern.session';
export const SEED_KEY = 'seed-version';

export async function getSettings(): Promise<AppSettings> {
  const row = await db.settings.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<AppSettings>) ?? {}) };
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await db.settings.put({ key: SETTINGS_KEY, value: next });
  return next;
}
