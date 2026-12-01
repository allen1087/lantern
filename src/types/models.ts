/** Core domain types for LANTERN. */

export type Role = 'student' | 'faculty' | 'admin';

export type LensId = 'stoicism' | 'confucianism' | 'buddhism' | 'kantian' | 'virtue';

export type MoodId =
  | 'grounded'
  | 'grateful'
  | 'hopeful'
  | 'peaceful'
  | 'uncertain'
  | 'anxious'
  | 'weary'
  | 'frustrated';

export type AccountStatus =
  | 'pending_verification'
  | 'pending_approval'
  | 'active'
  | 'suspended';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title?: string;
  program?: string;
  department: string;
  adviserId?: string;
  active: boolean;
  createdAt: string;
  bio?: string;
  status?: AccountStatus;
  requestedRole?: Role;
  emailVerified?: boolean;
  mustChangePassword?: boolean;
  yearLevel?: string;
}

export interface PromptRef {
  lens: LensId;
  text: string;
}

export interface Reframe {
  id: string;
  lens: LensId;
  text: string;
  provider: string;
  createdAt: string;
}

export interface AiNote {
  text: string;
  provider: string;
  createdAt: string;
}

export interface Entry {
  id: string;
  studentId: string;
  /** ISO date (YYYY-MM-DD) the reflection belongs to. */
  date: string;
  lens: LensId;
  title: string;
  body: string;
  mood: MoodId;
  tags: string[];
  prompt?: PromptRef;
  morningIntention: string;
  eveningReview: string;
  sharedWithAdviser: boolean;
  assignmentId?: string;
  reframes: Reframe[];
  aiNote?: AiNote;
  createdAt: string;
  updatedAt: string;
}

export type ThesisStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'revision'
  | 'approved'
  | 'published';

export type AccessLevel = 'public' | 'department' | 'embargoed';

export interface Thesis {
  id: string;
  title: string;
  authorName: string;
  authorId?: string;
  year: number;
  adviser: string;
  adviserId?: string;
  abstract: string;
  keywords: string[];
  areaId: string;
  lens: LensId;
  status: ThesisStatus;
  access: AccessLevel;
  embargoUntil?: string;
  fileName?: string;
  fileId?: string;
  fileSize?: number;
  course?: string;
  createdAt: string;
  submittedAt?: string;
  publishedAt?: string;
  updatedAt: string;
}

export interface ReviewComment {
  id: string;
  thesisId: string;
  authorId: string;
  authorName: string;
  body: string;
  kind: 'comment' | 'decision';
  createdAt: string;
}

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

export interface Area {
  id: string;
  name: string;
  description: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  lens: LensId;
  course: string;
  dueDate: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  status: 'open' | 'closed';
}

export interface Feedback {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  entryId: string;
  submittedAt: string;
  feedback: Feedback[];
}

export interface Thread {
  id: string;
  scopeType: 'thesis' | 'assignment';
  scopeId: string;
  title: string;
  createdBy: string;
  createdAt: string;
}

export interface Post {
  id: string;
  threadId: string;
  parentId?: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  body: string;
  createdAt: string;
}

export interface Bookmark {
  id: string;
  userId: string;
  thesisId: string;
  createdAt: string;
}

export interface Annotation {
  id: string;
  thesisId: string;
  userId: string;
  quote: string;
  note: string;
  createdAt: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  defaultLens: LensId;
  pinHash: string | null;
  aiEnabled: boolean;
  aiProvider: 'rule' | 'local';
  reduceGlow: boolean;
}

export interface SettingRow {
  key: string;
  value: unknown;
}
