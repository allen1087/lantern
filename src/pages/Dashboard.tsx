import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  CalendarClock,
  ClipboardList,
  Flame,
  PenLine,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { api } from '../lib/api';
import { db } from '../lib/db';
import { Lantern } from '../components/Lantern';
import { BarChart, MoodTrend, StreakDots } from '../components/Charts';
import { Avatar, Callout, EmptyState, Section } from '../components/ui';
import { LENSES, MOOD_MAP, getLens, promptForDate } from '../data/lenses';
import type { Assignment, Entry, Submission, Thesis } from '../types/models';
import {
  formatDate,
  groupCount,
  isoDate,
  lastNDays,
  pluralize,
  sortedEntries,
  truncate,
  weekdayShort,
} from '../lib/utils';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function shortName(name: string): string {
  return name.replace(/^(Prof\.|Dr\.|Atty\.)\s+/i, '').split(' ')[0];
}

const STATUS_LABEL: Record<Thesis['status'], string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  revision: 'Revision requested',
  approved: 'Approved',
  published: 'Published',
};

export default function Dashboard() {
  const { user, users, settings, streak, todayEntry } = useApp();
  const today = isoDate();
  const [accountSummary, setAccountSummary] = useState<{ users: number; pending: number } | null>(null);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    let active = true;
    void api<{ users: number; pending: number }>('/api/admin/overview')
      .then((result) => {
        if (active) setAccountSummary({ users: result.users, pending: result.pending });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.role]);

  const studentEntries = useLiveQuery(
    async () => {
      if (!user || user.role !== 'student') return [] as Entry[];
      const rows = await db.entries.where('studentId').equals(user.id).toArray();
      return rows.sort((a, b) => b.date.localeCompare(a.date));
    },
    [user?.id, user?.role],
    [] as Entry[],
  );

  const theses = useLiveQuery(() => db.theses.toArray(), [], [] as Thesis[]);
  const assignments = useLiveQuery(() => db.assignments.toArray(), [], [] as Assignment[]);
  const submissions = useLiveQuery(() => db.submissions.toArray(), [], [] as Submission[]);
  const bookmarks = useLiveQuery(
    async () => {
      if (!user || user.role !== 'student') return [] as { thesis: Thesis; createdAt: string }[];
      const rows = await db.bookmarks.where('userId').equals(user.id).toArray();
      const works = await db.theses.bulkGet(rows.map((row) => row.thesisId));
      return rows
        .map((row, index) => ({ thesis: works[index], createdAt: row.createdAt }))
        .filter((item): item is { thesis: Thesis; createdAt: string } => Boolean(item.thesis));
    },
    [user?.id, user?.role],
    [] as { thesis: Thesis; createdAt: string }[],
  );
  const sharedEntries = useLiveQuery(
    async () => {
      if (!user || user.role !== 'faculty') return [] as Entry[];
      const adviseeIds = new Set(users.filter((candidate) => candidate.adviserId === user.id).map((candidate) => candidate.id));
      const rows = await db.entries.toArray();
      return rows
        .filter((entry) => entry.sharedWithAdviser && adviseeIds.has(entry.studentId))
        .sort((a, b) => b.date.localeCompare(a.date));
    },
    [user?.id, user?.role, users],
    [] as Entry[],
  );

  const allEntries = useLiveQuery(() => db.entries.count(), [], 0);

  const week = lastNDays(7, today);
  const weekEntries = useMemo(
    () => (studentEntries ?? []).filter((entry) => week.includes(entry.date)),
    [studentEntries, week.join(',')],
  );
  const entriesByDate = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const entry of studentEntries ?? []) map[entry.date] = true;
    return map;
  }, [studentEntries]);

  const promptLensId = todayEntry?.lens ?? settings.defaultLens;
  const promptLens = getLens(promptLensId);
  const prompt = promptForDate(promptLensId, today);

  const weekMoodPoints = week
    .map((day) => {
      const entry = (studentEntries ?? []).find((item) => item.date === day);
      return entry ? { date: day, label: weekdayShort(day), mood: entry.mood } : null;
    })
    .filter((point): point is { date: string; label: string; mood: Entry['mood'] } => Boolean(point));

  const tagCounts = sortedEntries(groupCount(weekEntries, (entry) => entry.tags[0] ?? 'Uncategorised')).slice(0, 4);

  if (!user) return null;

  /* ----------------------------- student ----------------------------- */
  if (user?.role === 'student') {
    const upcoming = (assignments ?? [])
      .filter((assignment) => assignment.status === 'open' && assignment.dueDate >= today)
      .filter((assignment) => !(submissions ?? []).some((sub) => sub.assignmentId === assignment.id && sub.studentId === user.id))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3);
    const recent = (studentEntries ?? []).slice(0, 4);
    const sharedCount = (studentEntries ?? []).filter((entry) => entry.sharedWithAdviser).length;

    return (
      <div className="space-y-6">
        <section className="card relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-1/2"
            style={{
              background: 'radial-gradient(50% 70% at 70% 45%, rgba(224,138,30,0.16), transparent 72%)',
            }}
          />
          <div className="relative grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-7">
            <div className="flex justify-center">
              <Lantern streak={streak} size={128} reduceGlow={settings.reduceGlow} />
            </div>
            <div>
              <p className="eyebrow">{greeting()}</p>
              <h1 className="mt-1 font-display text-2xl leading-tight sm:text-[2rem]">
                {shortName(user.name)}, the light is steady.
              </h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed muted">
                {streak > 0
                  ? `${streak} ${pluralize(streak, 'day')} of reflection in a row. The glow grows with the habit — gently, at whatever pace you can keep.`
                  : 'Every journal begins with a single entry. There is no schedule to catch up on here.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to={todayEntry ? `/journal/${todayEntry.id}` : `/journal/new?lens=${promptLensId}`} className="btn btn-primary">
                  <PenLine size={15} />
                  {todayEntry ? 'Continue today’s entry' : 'Begin today’s reflection'}
                </Link>
                <Link to="/journal" className="btn btn-outline">
                  <BookOpenText size={15} />
                  Journal
                </Link>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="space-y-6">
            <Section
              title="Today’s prompt"
              description={`${promptLens.name} · ${prompt.focus}`}
              action={<span className="badge badge-gold">Rotates daily</span>}
            >
              <blockquote className="font-display text-lg leading-snug sm:text-xl">“{prompt.text}”</blockquote>
              <p className="mt-3 text-xs leading-relaxed muted">{promptLens.summary}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link
                  to={`/journal/new?lens=${promptLensId}`}
                  className="btn btn-outline btn-sm"
                >
                  Write from this prompt
                  <ArrowRight size={13} />
                </Link>
                <span className="text-[11px] muted">{promptLens.practice}</span>
              </div>
            </Section>

            <Section
              title="This week"
              description="A glance, not a grade."
              action={<Link to="/journal/week" className="btn btn-quiet btn-sm">Weekly summary</Link>}
            >
              <div className="grid gap-5 sm:grid-cols-[1fr_1.1fr]">
                <div>
                  <p className="text-xs muted">Reflection days</p>
                  <p className="mt-0.5 font-display text-2xl">
                    {weekEntries.length}
                    <span className="ml-1 text-xs font-sans muted">/ 7</span>
                  </p>
                  <div className="mt-3">
                    <StreakDots days={week} entriesByDate={entriesByDate} today={today} />
                  </div>
                  {weekEntries.length > 0 ? (
                    <div className="mt-4">
                      <MoodTrend points={weekMoodPoints} />
                    </div>
                  ) : (
                    <p className="mt-4 text-[11px] leading-relaxed muted">
                      No entries this week yet. A single line counts as a beginning.
                    </p>
                  )}
                </div>
                <div className="space-y-3">
                  {tagCounts.length > 0 ? (
                    <BarChart
                      data={tagCounts.map(([label, value]) => ({ label, value }))}
                      ariaLabel="Themes touched this week"
                    />
                  ) : (
                    <p className="text-[11px] leading-relaxed muted">
                      Tags from your entries will gather here as the week fills in.
                    </p>
                  )}
                  <div className="flex items-center gap-2 rounded-lg border p-2.5" style={{ borderColor: 'var(--border)' }}>
                    <Flame size={15} style={{ color: 'var(--lantern-light)' }} aria-hidden="true" />
                    <p className="text-[11px] leading-relaxed">
                      <span className="font-semibold">{streak}-day streak.</span>{' '}
                      <span className="muted">{sharedCount} shared with your adviser.</span>
                    </p>
                  </div>
                </div>
              </div>
            </Section>

            <Section
              title="Recent reflections"
              action={<Link to="/journal" className="btn btn-quiet btn-sm">View all</Link>}
            >
              {recent.length === 0 ? (
                <EmptyState
                  icon={<BookOpen size={22} />}
                  title="Your journal is waiting"
                  description="Entries are private by default and stay on this device."
                  action={<Link to="/journal/new" className="btn btn-primary btn-sm">Write the first entry</Link>}
                />
              ) : (
                <ul className="divide-hairline">
                  {recent.map((entry) => {
                    const lens = getLens(entry.lens);
                    const mood = MOOD_MAP[entry.mood];
                    return (
                      <li key={entry.id}>
                        <Link to={`/journal/${entry.id}`} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm"
                            style={{ borderColor: 'var(--border)', color: mood?.color ?? 'var(--gold-soft)' }}
                          >
                            {mood?.glyph ?? '◇'}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-baseline gap-2">
                              <span className="line-clamp-1 text-sm font-semibold">{entry.title || 'Untitled reflection'}</span>
                              <span className="text-[10px] uppercase tracking-wide muted">{lens.name}</span>
                            </span>
                            <span className="mt-0.5 line-clamp-1 text-xs muted">{truncate(entry.body, 110)}</span>
                          </span>
                          <span className="shrink-0 text-[10px] muted">{formatDate(entry.date, { year: undefined })}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>

          <div className="space-y-6">
            <Section title="Due soon" description="Assignments from your courses." action={<Link to="/assignments" className="btn btn-quiet btn-sm">All</Link>}>
              {upcoming.length === 0 ? (
                <p className="text-xs leading-relaxed muted">Nothing due in the next stretch. Your submitted work is with your professors.</p>
              ) : (
                <ul className="space-y-3">
                  {upcoming.map((assignment) => {
                    const lens = getLens(assignment.lens);
                    return (
                      <li key={assignment.id}>
                        <Link to={`/assignments/${assignment.id}`} className="block rounded-lg border p-3 transition-colors hover:border-[var(--border-strong)]" style={{ borderColor: 'var(--border)' }}>
                          <p className="text-sm font-semibold leading-snug">{assignment.title}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] muted">
                            <CalendarClock size={12} aria-hidden="true" />
                            {formatDate(assignment.dueDate, { year: undefined })} · {lens.name}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title="Reading list" description={`${bookmarks.length} saved ${pluralize(bookmarks.length, 'work')}.`}>
              {bookmarks.length === 0 ? (
                <p className="text-xs leading-relaxed muted">
                  Bookmark a thesis in the repository and it will appear here.{' '}
                  <Link to="/theses" className="link">
                    Browse works
                  </Link>
                </p>
              ) : (
                <ul className="space-y-3">
                  {bookmarks.slice(0, 3).map(({ thesis }) => (
                    <li key={thesis.id}>
                      <Link to={`/theses/${thesis.id}`} className="block">
                        <p className="text-sm font-medium leading-snug">{thesis.title}</p>
                        <p className="text-[11px] muted">
                          {thesis.authorName} · {thesis.year}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Callout tone="gold" title="Quick lens switch">
              Your journal lens is <strong>{getLens(settings.defaultLens).name}</strong>. You can change it
              any time from the journal, and one entry can be read through several traditions.
              <div className="mt-3 flex flex-wrap gap-1.5">
                {LENSES.slice(0, 3).map((lens) => (
                  <Link key={lens.id} to={`/journal?lens=${lens.id}`} className="chip">
                    {lens.name}
                  </Link>
                ))}
              </div>
            </Callout>
          </div>
        </div>
      </div>
    );
  }

  /* ----------------------------- faculty ----------------------------- */
  if (user?.role === 'faculty') {
    const advisees = users.filter((candidate) => candidate.adviserId === user.id);
    const reviewQueue = (theses ?? [])
      .filter((thesis) => thesis.adviserId === user.id && ['submitted', 'under_review', 'revision'].includes(thesis.status))
      .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''));
    const myAssignments = (assignments ?? []).filter((assignment) => assignment.createdBy === user.id);
    const recentSubmissions = (submissions ?? [])
      .filter((submission) => myAssignments.some((assignment) => assignment.id === submission.assignmentId))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const sharedPreview = sharedEntries.slice(0, 3);
    const lensCounts = sortedEntries(groupCount(sharedEntries, (entry) => getLens(entry.lens).name)).slice(0, 4);
    const glow = Math.min(12, sharedEntries.length);

    return (
      <div className="space-y-6">
        <section className="card relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-1/2"
            style={{ background: 'radial-gradient(50% 70% at 70% 45%, rgba(224,138,30,0.16), transparent 72%)' }}
          />
          <div className="relative grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-7">
            <div className="flex justify-center">
              <Lantern streak={glow} size={124} reduceGlow={settings.reduceGlow} label="Lantern lit by shared reflections" />
            </div>
            <div>
              <p className="eyebrow">{greeting()}</p>
              <h1 className="mt-1 font-display text-2xl leading-tight sm:text-[2rem]">
                {user.name}, {reviewQueue.length > 0 ? 'there is work on your desk.' : 'the queue is clear.'}
              </h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed muted">
                {reviewQueue.length} {pluralize(reviewQueue.length, 'thesis', 'theses')} awaiting review ·{' '}
                {sharedEntries.length} shared {pluralize(sharedEntries.length, 'reflection')} from {advisees.length}{' '}
                {pluralize(advisees.length, 'advisee')}.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/review" className="btn btn-primary">
                  <ShieldCheck size={15} />
                  Open review queue
                </Link>
                <Link to="/assignments" className="btn btn-outline">
                  <ClipboardList size={15} />
                  Assignments
                </Link>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="space-y-6">
            <Section title="Awaiting your review" description="Only works assigned to you appear here." action={<Link to="/review" className="btn btn-quiet btn-sm">Review queue</Link>}>
              {reviewQueue.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck size={22} />}
                  title="Nothing waiting"
                  description="Submitted theses will appear here with their full details and comment thread."
                />
              ) : (
                <ul className="divide-hairline">
                  {reviewQueue.map((thesis) => (
                    <li key={thesis.id}>
                      <Link to={`/theses/${thesis.id}`} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug">{thesis.title}</p>
                          <p className="mt-0.5 text-[11px] muted">
                            {thesis.authorName} · submitted {thesis.submittedAt ? formatDate(thesis.submittedAt) : '—'}
                          </p>
                        </div>
                        <span className="badge badge-lantern shrink-0">{STATUS_LABEL[thesis.status]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Recently shared reflections" description="Only entries students chose to share with you." action={<Link to="/review?tab=shared" className="btn btn-quiet btn-sm">All</Link>}>
              {sharedPreview.length === 0 ? (
                <p className="text-xs leading-relaxed muted">
                  No shared reflections yet. Students control sharing per entry, and can revoke it at any time.
                </p>
              ) : (
                <ul className="space-y-3">
                  {sharedPreview.map((entry) => {
                    const student = users.find((candidate) => candidate.id === entry.studentId);
                    const lens = getLens(entry.lens);
                    return (
                      <li key={entry.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex items-center gap-2">
                          <Avatar name={student?.name ?? 'Student'} size={26} />
                          <p className="text-xs font-semibold">{student?.name ?? 'Student'}</p>
                          <span className="text-[10px] muted">{formatDate(entry.date, { year: undefined })}</span>
                          {entry.assignmentId && <span className="badge badge-gold ml-auto">Assignment</span>}
                        </div>
                        <p className="mt-2 text-xs font-medium">{entry.title || 'Untitled reflection'}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed muted">{truncate(entry.body, 150)}</p>
                        <p className="mt-1.5 text-[10px] uppercase tracking-wide muted">
                          {lens.name} · {entry.mood}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title="Submission activity" description="Across the assignments you created.">
              {recentSubmissions.length === 0 ? (
                <p className="text-xs muted">No student responses yet.</p>
              ) : (
                <ul className="divide-hairline">
                  {recentSubmissions.slice(0, 4).map((submission) => {
                    const assignment = (assignments ?? []).find((item) => item.id === submission.assignmentId);
                    return (
                      <li key={submission.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{submission.studentName}</p>
                          <p className="truncate text-[11px] muted">{assignment?.title}</p>
                        </div>
                        <span className="text-[10px] muted">{formatDate(submission.submittedAt.slice(0, 10))}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>

          <div className="space-y-6">
            <Section title="Your advisees">
              {advisees.length === 0 ? (
                <p className="text-xs muted">No advisees assigned.</p>
              ) : (
                <ul className="space-y-3">
                  {advisees.map((advisee) => {
                    const count = sharedEntries.filter((entry) => entry.studentId === advisee.id).length;
                    return (
                      <li key={advisee.id} className="flex items-center gap-3">
                        <Avatar name={advisee.name} size={30} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{advisee.name}</p>
                          <p className="text-[11px] muted">{advisee.program}</p>
                        </div>
                        <span className="badge">{count} shared</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title="Class themes" description="Anonymised lens use across shared reflections.">
              {lensCounts.length > 0 ? (
                <BarChart
                  data={lensCounts.map(([label, value]) => ({ label, value }))}
                  ariaLabel="Lenses used in shared reflections"
                />
              ) : (
                <p className="text-xs muted">Themes appear once students share entries.</p>
              )}
            </Section>

            <Section title="Your assignments">
              {myAssignments.length === 0 ? (
                <p className="text-xs muted">You have not created an assignment yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {myAssignments.map((assignment) => {
                    const responses = (submissions ?? []).filter((submission) => submission.assignmentId === assignment.id).length;
                    return (
                      <li key={assignment.id}>
                        <Link to={`/assignments/${assignment.id}`} className="block">
                          <p className="text-sm font-medium leading-snug">{assignment.title}</p>
                          <p className="text-[11px] muted">
                            {responses} {pluralize(responses, 'response')} · due {formatDate(assignment.dueDate, { year: undefined })}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------ admin ------------------------------ */
  const approved = (theses ?? []).filter((thesis) => thesis.status === 'approved');
  const published = (theses ?? []).filter((thesis) => thesis.status === 'published');
  const submitted = (theses ?? []).filter((thesis) => ['submitted', 'under_review'].includes(thesis.status));
  const students = users.filter((candidate) => candidate.role === 'student');
  const faculty = users.filter((candidate) => candidate.role === 'faculty');
  const yearCounts = sortedEntries(groupCount(published, (thesis) => `${thesis.year}`)).slice(-6);

  return (
    <div className="space-y-6">
      <section className="card relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/2" style={{ background: 'radial-gradient(50% 70% at 70% 45%, rgba(224,138,30,0.14), transparent 72%)' }} />
        <div className="relative grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-7">
          <div className="flex justify-center">
            <Lantern streak={published.length} size={124} reduceGlow={settings.reduceGlow} label="Lantern lit by published works" />
          </div>
          <div>
            <p className="eyebrow">{greeting()}</p>
            <h1 className="mt-1 font-display text-2xl leading-tight sm:text-[2rem]">{user.name}, the repository is in order.</h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed muted">
              {published.length} published works · {submitted.length} in review · {approved.length} approved and awaiting publication.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/admin" className="btn btn-primary">
                <ShieldCheck size={15} />
                Admin panel
              </Link>
              <Link to="/theses" className="btn btn-outline">
                <BookOpenText size={15} />
                Repository
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Published works', value: published.length, hint: 'Visible in the repository', icon: <BookOpen size={16} /> },
          { label: 'Awaiting publication', value: approved.length, hint: 'Approved by faculty', icon: <Sparkles size={16} /> },
          { label: 'Accounts', value: accountSummary?.users ?? users.length, hint: accountSummary ? `${accountSummary.pending} access request${accountSummary.pending === 1 ? '' : 's'} pending` : `${students.length} students · ${faculty.length} faculty`, icon: <Users size={16} /> },
          { label: 'Journal entries', value: allEntries ?? 0, hint: 'Private journals in this browser', icon: <PenLine size={16} /> },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-wide muted">{stat.label}</p>
              <span style={{ color: 'var(--gold-soft)' }}>{stat.icon}</span>
            </div>
            <p className="mt-1 font-display text-3xl">{stat.value}</p>
            <p className="text-[11px] muted">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Works by year" description="Published works in the repository.">
          {yearCounts.length > 0 ? (
            <BarChart data={yearCounts.map(([label, value]) => ({ label, value }))} ariaLabel="Published works per year" />
          ) : (
            <p className="text-xs muted">No published works yet.</p>
          )}
        </Section>
        <Section title="Ready to publish" action={<Link to="/admin?tab=publications" className="btn btn-quiet btn-sm">Manage</Link>}>
          {approved.length === 0 ? (
            <p className="text-xs muted">No approved works are waiting for publication.</p>
          ) : (
            <ul className="divide-hairline">
              {approved.map((thesis) => (
                <li key={thesis.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link to={`/theses/${thesis.id}`} className="text-sm font-medium leading-snug">
                    {thesis.title}
                  </Link>
                  <p className="text-[11px] muted">
                    {thesis.authorName} · {thesis.year} · {STATUS_LABEL[thesis.status]}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Recent submissions" action={<Link to="/review" className="btn btn-quiet btn-sm">Review queue</Link>}>
        <ul className="divide-hairline">
          {(theses ?? [])
            .filter((thesis) => ['submitted', 'under_review'].includes(thesis.status))
            .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''))
            .slice(0, 5)
            .map((thesis) => (
              <li key={thesis.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <Link to={`/theses/${thesis.id}`} className="text-sm font-medium">
                    {thesis.title}
                  </Link>
                  <p className="text-[11px] muted">
                    {thesis.authorName} · adviser {thesis.adviser}
                  </p>
                </div>
                <span className="badge badge-lantern">{STATUS_LABEL[thesis.status]}</span>
              </li>
            ))}
        </ul>
      </Section>
    </div>
  );
}
