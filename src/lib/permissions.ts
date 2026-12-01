import type { Thesis, User } from '../types/models';
import { isoDate } from './utils';

export function isStaff(user: User | null | undefined): boolean {
  return Boolean(user && (user.role === 'faculty' || user.role === 'admin'));
}

export function isEmbargoActive(thesis: Thesis): boolean {
  return thesis.access === 'embargoed' && Boolean(thesis.embargoUntil) && thesis.embargoUntil! > isoDate();
}

/**
 * Access model:
 * - authors, advisers and admins always see their own/queued work;
 * - unpublished work is not in the public repository;
 * - published public works are open to everyone signed in;
 * - department-only works require an MSU-IIT department account;
 * - embargoed works open after the embargo date.
 */
export function canViewThesis(thesis: Thesis, user: User | null | undefined): boolean {
  if (!user) return false;
  if (thesis.authorId === user.id) return true;
  if (thesis.adviserId === user.id) return true;
  if (user.role === 'admin') return true;
  if (thesis.status !== 'published') return false;
  if (thesis.access === 'public') return true;
  if (thesis.access === 'department') return Boolean(user.department);
  if (thesis.access === 'embargoed') return !isEmbargoActive(thesis);
  return false;
}

export function canReadFullText(thesis: Thesis, user: User | null | undefined): boolean {
  return canViewThesis(thesis, user);
}

export function restrictionLabel(thesis: Thesis): string {
  if (thesis.access === 'public') return 'Public';
  if (thesis.access === 'department') return 'Department only';
  return `Embargoed until ${thesis.embargoUntil ?? '—'}`;
}

export function canReviewThesis(thesis: Thesis, user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'faculty') return false;
  return thesis.adviserId === user.id || thesis.adviser === user.name;
}

export function canPublishThesis(user: User | null | undefined): boolean {
  return user?.role === 'admin';
}

export function adviserFor(student: User | undefined, users: User[] | undefined): User | undefined {
  if (!student?.adviserId || !users) return undefined;
  return users.find((user) => user.id === student.adviserId);
}

export function isAssignmentOwner(
  assignment: { createdBy: string },
  user: User | null | undefined,
): boolean {
  if (!user) return false;
  return user.role === 'admin' || assignment.createdBy === user.id;
}
