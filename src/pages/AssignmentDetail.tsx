import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  MessageSquare,
  PenLine,
  Send,
  Users,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { Avatar, Callout, EmptyState, InlineSpinner, Section } from '../components/ui';
import { Discussion } from '../components/Discussion';
import { BarChart } from '../components/Charts';
import { MOOD_MAP, getLens } from '../data/lenses';
import type { Assignment, Entry, Submission } from '../types/models';
import {
  formatDate,
  formatDateTime,
  groupCount,
  isoDate,
  pluralize,
  sortedEntries,
  truncate,
  uid,
} from '../lib/utils';

export default function AssignmentDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, users } = useApp();
  const [selectedEntry, setSelectedEntry] = useState('');
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const assignment = useLiveQuery(
    async () => {
      if (!id) return 'missing' as const;
      return (await db.assignments.get(id)) ?? ('missing' as const);
    },
    [id],
    null as Assignment | 'missing' | null,
  );

  const submissions = useLiveQuery(
    async () => {
      if (!id) return [] as Submission[];
      const rows = await db.submissions.where('assignmentId').equals(id).toArray();
      return rows.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
    },
    [id],
    null as Submission[] | null,
  );

  const entries = useLiveQuery(() => db.entries.toArray(), [], [] as Entry[]);

  const myEntries = useMemo(
    () =>
      (entries ?? [])
        .filter((entry) => entry.studentId === user?.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [entries, user?.id],
  );

  const allSubmissions = submissions ?? [];
  const mySubmission = allSubmissions.find((submission) => submission.studentId === user?.id);
  const canManage = Boolean(user && (user.role === 'admin' || (assignment !== null && assignment !== 'missing' && assignment.createdBy === user.id)));

  const submittedEntries = useMemo(
    () =>
      allSubmissions
        .map((submission) => (entries ?? []).find((entry) => entry.id === submission.entryId))
        .filter((entry): entry is Entry => Boolean(entry)),
    [allSubmissions, entries],
  );

  if (!user) return null;

  if (assignment === null) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading assignment">
        <div className="skeleton h-10 w-1/2" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  if (assignment === 'missing') {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <h1 className="font-display text-2xl">Assignment not found</h1>
        <Link to="/assignments" className="btn btn-outline mt-4">Back to assignments</Link>
      </div>
    );
  }

  const lens = getLens(assignment.lens);
  const overdue = assignment.dueDate < isoDate();
  const defaultEntryId = selectedEntry || myEntries.find((entry) => entry.lens === assignment.lens)?.id || myEntries[0]?.id || '';

  const submitResponse = async () => {
    if (!defaultEntryId) {
      setError('Choose a journal entry to submit first.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const entry = myEntries.find((item) => item.id === defaultEntryId);
      if (!entry) throw new Error('Entry missing');
      await db.entries.update(entry.id, {
        assignmentId: assignment.id,
        sharedWithAdviser: true,
        updatedAt: new Date().toISOString(),
      });
      const submission: Submission = {
        id: mySubmission?.id ?? uid('sub'),
        assignmentId: assignment.id,
        studentId: user.id,
        studentName: user.name,
        entryId: entry.id,
        submittedAt: new Date().toISOString(),
        feedback: mySubmission?.feedback ?? [],
      };
      await db.submissions.put(submission);
      setMessage(mySubmission ? 'Your response was updated for your professor.' : 'Your response is with your professor.');
    } catch {
      setError('The response could not be submitted. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const addFeedback = async (submission: Submission) => {
    const text = (feedbackDrafts[submission.id] ?? '').trim();
    if (!text) return;
    const feedback = {
      id: uid('fb'),
      authorId: user.id,
      authorName: user.name,
      body: text,
      createdAt: new Date().toISOString(),
    };
    await db.submissions.update(submission.id, { feedback: [...submission.feedback, feedback] });
    setFeedbackDrafts((drafts) => ({ ...drafts, [submission.id]: '' }));
    setMessage(`Feedback sent to ${submission.studentName}.`);
  };

  const tagCounts = sortedEntries(groupCount(submittedEntries.flatMap((entry) => entry.tags), (tag) => tag)).slice(0, 6);
  const moodCounts = sortedEntries(groupCount(submittedEntries, (entry) => entry.mood));
  const lensCounts = sortedEntries(groupCount(submittedEntries, (entry) => getLens(entry.lens).name));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/assignments" className="btn btn-quiet btn-sm">
          <ArrowLeft size={14} />
          Assignments
        </Link>
        <span className="badge badge-gold">{assignment.course}</span>
      </div>

      <header className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`badge ${assignment.status === 'open' ? 'badge-safe' : ''}`}>
            {assignment.status === 'open' ? 'Open' : 'Closed'}
          </span>
          <span className="badge">{lens.name}</span>
          <span className="badge">
            <CalendarClock size={10} />
            Due {formatDate(assignment.dueDate)}
          </span>
        </div>
        <h1 className="mt-3 font-display text-2xl leading-snug sm:text-[1.8rem]">{assignment.title}</h1>
        <p className="mt-1 text-xs muted">Set by {assignment.createdByName} · {assignment.course}</p>
        <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed">{assignment.description}</p>
        <div className="mt-4 rounded-xl border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--input)' }}>
          <p className="eyebrow">The lens · {lens.name}</p>
          <p className="mt-1 text-xs leading-relaxed muted">{lens.summary}</p>
          <p className="mt-1.5 text-[10px] muted">{lens.practice}</p>
        </div>
      </header>

      {message && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border-strong)' }} role="status">
          <CheckCircle2 size={13} className="mr-1 inline" style={{ color: 'var(--gold-soft)' }} />
          {message}
        </p>
      )}

      {user.role === 'student' ? (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <Section
              title={mySubmission ? 'Your submitted response' : 'Respond with a journal entry'}
              description={
                mySubmission
                  ? `Submitted ${formatDateTime(mySubmission.submittedAt)}. Your professor can see only this entry.`
                  : 'Write in your journal first, then choose the entry to submit. Only the entry you submit is shared.'
              }
            >
              {mySubmission ? (
                (() => {
                  const entry = (entries ?? []).find((item) => item.id === mySubmission.entryId);
                  if (!entry) return <p className="text-xs muted">The linked entry is no longer available.</p>;
                  return (
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge">{getLens(entry.lens).name}</span>
                        <span className="badge">{MOOD_MAP[entry.mood]?.label}</span>
                        <span className="text-[10px] muted">{formatDate(entry.date)}</span>
                      </div>
                      <h3 className="mt-2 font-display text-lg">{entry.title || 'Untitled reflection'}</h3>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{truncate(entry.body, 900)}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link to={`/journal/${entry.id}`} className="btn btn-outline btn-sm">
                          <PenLine size={13} /> Open in journal
                        </Link>
                        <span className="text-[10px] muted">Share status: shared with your professor</span>
                      </div>

                      {assignment.status === 'open' && (
                        <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                          <label className="label" htmlFor="replace-entry">Replace with another entry</label>
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                              id="replace-entry"
                              className="select flex-1"
                              value={defaultEntryId}
                              onChange={(event) => setSelectedEntry(event.target.value)}
                            >
                              {myEntries.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {formatDate(item.date)} · {item.title || 'Untitled'} ({getLens(item.lens).name})
                                </option>
                              ))}
                            </select>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => void submitResponse()} disabled={busy}>
                              {busy ? <InlineSpinner label="Updating response" /> : <Send size={13} />}
                              Update response
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="label" htmlFor="response-entry">Choose an entry from your journal</label>
                    {myEntries.length === 0 ? (
                      <p className="text-xs leading-relaxed muted">
                        You have no journal entries yet. Write one with the {lens.name} lens, then return here to
                        submit it.
                      </p>
                    ) : (
                      <select
                        id="response-entry"
                        className="select"
                        value={defaultEntryId}
                        onChange={(event) => setSelectedEntry(event.target.value)}
                      >
                        {myEntries.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {formatDate(entry.date)} · {entry.title || 'Untitled reflection'} ({getLens(entry.lens).name})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void submitResponse()}
                      disabled={busy || myEntries.length === 0 || assignment.status !== 'open'}
                    >
                      {busy ? <InlineSpinner label="Submitting response" /> : <Send size={14} />}
                      Submit this entry
                    </button>
                    <Link
                      to={`/journal/new?assignment=${assignment.id}&lens=${assignment.lens}`}
                      className="btn btn-outline"
                    >
                      <PenLine size={14} />
                      Write a new reflection
                    </Link>
                  </div>
                  {assignment.status !== 'open' && (
                    <p className="text-[11px]" style={{ color: '#E0A97B' }}>
                      This assignment is closed. Speak with your professor if you still need to respond.
                    </p>
                  )}
                  {overdue && assignment.status === 'open' && (
                    <p className="text-[11px] muted">
                      The due date has passed, but submissions still reach your professor in this prototype.
                    </p>
                  )}
                  {error && <p className="text-[11px]" style={{ color: '#E0A97B' }} role="alert">{error}</p>}
                  <Callout tone="info" title="Only this entry is shared">
                    Submitting marks the chosen journal entry as shared with your adviser/professor. The rest of
                    your journal stays private, and you can withdraw sharing later from the journal.
                  </Callout>
                </div>
              )}
            </Section>

            {mySubmission && mySubmission.feedback.length > 0 && (
              <Section title="Feedback" description="From your professor, on this response.">
                <ul className="space-y-3">
                  {mySubmission.feedback.map((feedback) => (
                    <li key={feedback.id} className="flex gap-2.5">
                      <Avatar name={feedback.authorName} size={28} />
                      <div className="min-w-0 flex-1 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <p className="text-xs font-semibold">{feedback.authorName}</p>
                          <span className="text-[10px] muted">{formatDateTime(feedback.createdAt)}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed">{feedback.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>

          <aside className="space-y-6">
            <Section title="Assignment details">
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="muted">Course</dt>
                  <dd>{assignment.course}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Due</dt>
                  <dd>{formatDate(assignment.dueDate)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Lens</dt>
                  <dd>{lens.name}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Status</dt>
                  <dd>{mySubmission ? 'Submitted' : assignment.status === 'open' ? 'Awaiting your response' : 'Closed'}</dd>
                </div>
              </dl>
            </Section>
            <Callout tone="gold" title="Reflection, not performance">
              This is not graded on polish. A clear, honest observation read through the lens is the aim.
            </Callout>
          </aside>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-6">
            <Section
              title="Student responses"
              description="Only entries submitted to this assignment are visible. Names are shown here for feedback."
              action={<span className="badge"><Users size={10} /> {allSubmissions.length}</span>}
            >
              {allSubmissions.length === 0 ? (
                <EmptyState
                  icon={<MessageSquare size={22} />}
                  title="No responses yet"
                  description="Students submit from their journal. You will see only the entry they chose to share for this assignment."
                />
              ) : (
                <ul className="space-y-4">
                  {allSubmissions.map((submission) => {
                    const entry = (entries ?? []).find((item) => item.id === submission.entryId);
                    const student = users.find((candidate) => candidate.id === submission.studentId);
                    return (
                      <li key={submission.id} className="rounded-xl border p-4" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex flex-wrap items-center gap-2">
                          <Avatar name={submission.studentName} size={30} />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold">{submission.studentName}</p>
                            <p className="text-[10px] muted">
                              {student?.program ?? 'Philosophy'} · submitted {formatDateTime(submission.submittedAt)}
                            </p>
                          </div>
                          {entry && <span className="badge">{getLens(entry.lens).name}</span>}
                          {entry && <span className="badge">{MOOD_MAP[entry.mood]?.label}</span>}
                        </div>

                        {entry ? (
                          <div className="mt-3">
                            <p className="text-sm font-medium">{entry.title || 'Untitled reflection'}</p>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed">{entry.body}</p>
                            {entry.eveningReview && (
                              <p className="mt-2 rounded-lg border p-2 text-[11px] leading-relaxed muted" style={{ borderColor: 'var(--border)' }}>
                                <strong className="text-[10px] uppercase tracking-wide">Evening review · </strong>
                                {entry.eveningReview}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {entry.tags.map((tag) => (
                                <span key={tag} className="badge">{tag}</span>
                              ))}
                              <Link to={`/journal/${entry.id}`} className="btn btn-quiet btn-sm ml-auto">
                                Open entry
                              </Link>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs muted">The linked journal entry is no longer available.</p>
                        )}

                        {submission.feedback.length > 0 && (
                          <ul className="mt-3 space-y-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                            {submission.feedback.map((feedback) => (
                              <li key={feedback.id} className="text-[11px] leading-relaxed">
                                <span className="font-semibold">{feedback.authorName}</span>{' '}
                                <span className="muted">{formatDateTime(feedback.createdAt)}</span>
                                <p className="mt-0.5">{feedback.body}</p>
                              </li>
                            ))}
                          </ul>
                        )}

                        {canManage && (
                          <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                            <label className="label" htmlFor={`feedback-${submission.id}`}>
                              Feedback for {submission.studentName.split(' ')[0]}
                            </label>
                            <textarea
                              id={`feedback-${submission.id}`}
                              className="textarea"
                              rows={2}
                              value={feedbackDrafts[submission.id] ?? ''}
                              onChange={(event) =>
                                setFeedbackDrafts((drafts) => ({ ...drafts, [submission.id]: event.target.value }))
                              }
                              placeholder="Name one thing that works, and one question that would deepen the reflection…"
                            />
                            <button
                              type="button"
                              className="btn btn-outline btn-sm mt-2"
                              onClick={() => void addFeedback(submission)}
                              disabled={!(feedbackDrafts[submission.id] ?? '').trim()}
                            >
                              <Send size={12} />
                              Send feedback
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>

          <aside className="space-y-6">
            <Section title="Class themes" description="Anonymised across submitted entries — no names attached.">
              {submittedEntries.length === 0 ? (
                <p className="text-xs muted">Themes appear once students submit.</p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="eyebrow mb-2">Recurring tags</p>
                    {tagCounts.length > 0 ? (
                      <BarChart
                        data={tagCounts.map(([label, value]) => ({ label, value }))}
                        ariaLabel="Tags across submitted responses"
                      />
                    ) : (
                      <p className="text-xs muted">No tags in the submitted entries.</p>
                    )}
                  </div>
                  <div>
                    <p className="eyebrow mb-2">Mood distribution</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {moodCounts.map(([mood, count]) => (
                        <li key={mood} className="badge">
                          {MOOD_MAP[mood as keyof typeof MOOD_MAP]?.label ?? mood} × {count}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="eyebrow mb-2">Lenses used</p>
                    <BarChart
                      data={lensCounts.map(([label, value]) => ({ label, value }))}
                      ariaLabel="Lenses used in submitted responses"
                    />
                  </div>
                </div>
              )}
              <p className="mt-3 text-[10px] leading-relaxed muted">
                {submittedEntries.length} submitted {pluralize(submittedEntries.length, 'entry', 'entries')} ·{' '}
                {allSubmissions.length} {pluralize(allSubmissions.length, 'student')}
              </p>
            </Section>

            <Section title="Assignment details">
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="muted">Course</dt>
                  <dd>{assignment.course}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Due</dt>
                  <dd>{formatDate(assignment.dueDate)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Status</dt>
                  <dd>{assignment.status === 'open' ? 'Open' : 'Closed'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Created by</dt>
                  <dd>{assignment.createdByName}</dd>
                </div>
              </dl>
              {!canManage && (
                <p className="mt-3 text-[10px] leading-relaxed muted">
                  Only the faculty member who created this assignment can leave feedback.
                </p>
              )}
            </Section>
          </aside>
        </div>
      )}

      <Discussion
        scopeType="assignment"
        scopeId={assignment.id}
        title={`Assignment discussion — ${assignment.title}`}
        currentUser={user}
        description="A shared space for questions about the task. Do not post the content of private journal entries here."
      />
    </div>
  );
}
