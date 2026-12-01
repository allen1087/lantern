import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, ClipboardList, Plus, Users } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { EmptyState, Modal, PageHeader, Section } from '../components/ui';
import { LENSES, getLens } from '../data/lenses';
import type { Assignment, LensId, Submission } from '../types/models';
import { addDays, formatDate, isoDate, pluralize, uid } from '../lib/utils';

interface CreateForm {
  title: string;
  description: string;
  lens: LensId;
  course: string;
  dueDate: string;
}

export default function Assignments() {
  const { user, settings } = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>({
    title: '',
    description: '',
    lens: settings.defaultLens,
    course: 'Phil 120: Ethics',
    dueDate: addDays(isoDate(), 7),
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const assignments = useLiveQuery(() => db.assignments.toArray(), [], null as Assignment[] | null);
  const submissions = useLiveQuery(() => db.submissions.toArray(), [], [] as Submission[]);
  const all = assignments ?? [];

  const sorted = [...all].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    return a.dueDate.localeCompare(b.dueDate);
  });

  const mySubmission = (assignmentId: string) =>
    (submissions ?? []).find((submission) => submission.assignmentId === assignmentId && submission.studentId === user?.id);

  const responsesFor = (assignmentId: string) =>
    (submissions ?? []).filter((submission) => submission.assignmentId === assignmentId);

  const createAssignment = async () => {
    const problems: string[] = [];
    if (!user) return;
    if (form.title.trim().length < 6) problems.push('Give the assignment a clear title.');
    if (form.description.trim().length < 30) problems.push('Describe the task in at least 30 characters.');
    if (!form.dueDate) problems.push('Choose a due date.');
    if (!form.course.trim()) problems.push('Name the course.');
    setErrors(problems);
    if (problems.length > 0) return;

    const assignment: Assignment = {
      id: uid('a'),
      title: form.title.trim(),
      description: form.description.trim(),
      lens: form.lens,
      course: form.course.trim(),
      dueDate: form.dueDate,
      createdBy: user.id,
      createdByName: user.name,
      createdAt: new Date().toISOString(),
      status: 'open',
    };
    await db.assignments.put(assignment);
    setCreateOpen(false);
    setMessage(`“${assignment.title}” is open for responses.`);
    setForm((current) => ({ ...current, title: '', description: '' }));
  };

  const toggleStatus = async (assignment: Assignment) => {
    await db.assignments.update(assignment.id, {
      status: assignment.status === 'open' ? 'closed' : 'open',
    });
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic engagement"
        title="Reflection assignments"
        description={
          user.role === 'student'
            ? 'Assigned reflections from your courses. Respond through your journal, then submit the entry to your professor.'
            : 'Create reflection prompts, review student responses, and see an anonymised view of class themes.'
        }
        actions={
          user.role === 'faculty' ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={15} />
              New assignment
            </button>
          ) : (
            <Link to="/journal" className="btn btn-outline">
              <ClipboardList size={15} />
              My journal
            </Link>
          )
        }
      />

      {message && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }} role="status">
          {message}
        </p>
      )}

      {assignments === null ? (
        <div className="space-y-3" role="status" aria-label="Loading assignments">
          {[0, 1].map((index) => (
            <div key={index} className="skeleton h-28 w-full" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={24} />}
          title="No assignments yet"
          description={
            user.role === 'faculty'
              ? 'Create a reflection assignment with a topic and lens. Students respond through their journal and submit the entry.'
              : 'Your professors have not posted a reflection assignment yet.'
          }
          action={
            user.role === 'faculty' ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
                Create the first assignment
              </button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {sorted.map((assignment) => {
            const lens = getLens(assignment.lens);
            const submission = mySubmission(assignment.id);
            const responses = responsesFor(assignment.id);
            const overdue = assignment.dueDate < isoDate();
            return (
              <li key={assignment.id} className="card flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`badge ${assignment.status === 'open' ? 'badge-safe' : ''}`}>
                    {assignment.status === 'open' ? 'Open' : 'Closed'}
                  </span>
                  <span className="badge badge-gold">{lens.name}</span>
                  {user.role !== 'student' && (
                    <span className="badge">
                      <Users size={10} /> {responses.length} {pluralize(responses.length, 'response')}
                    </span>
                  )}
                  {submission && user.role === 'student' && (
                    <span className="badge badge-lantern">Submitted</span>
                  )}
                </div>
                <Link to={`/assignments/${assignment.id}`} className="mt-2">
                  <h2 className="font-display text-lg leading-snug">{assignment.title}</h2>
                </Link>
                <p className="mt-1 text-[11px] muted">
                  {assignment.course} · {user.role === 'student' ? 'set by' : 'created by'} {assignment.createdByName}
                </p>
                <p className="mt-2 flex-1 text-xs leading-relaxed muted">
                  {assignment.description.length > 190
                    ? `${assignment.description.slice(0, 190)}…`
                    : assignment.description}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="flex items-center gap-1" style={{ color: overdue ? '#E0A97B' : 'var(--muted)' }}>
                    <CalendarClock size={12} aria-hidden="true" />
                    Due {formatDate(assignment.dueDate, { year: undefined })}
                    {overdue && assignment.status === 'open' ? ' · past due' : ''}
                  </span>
                  {user.role === 'student' && submission && (
                    <span className="muted">· {submission.feedback.length} {pluralize(submission.feedback.length, 'comment')}</span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to={`/assignments/${assignment.id}`} className="btn btn-outline btn-sm">
                    {user.role === 'student'
                      ? submission
                        ? 'View response and feedback'
                        : 'Respond'
                      : 'Open assignment'}
                  </Link>
                  {(user.role === 'admin' || assignment.createdBy === user.id) && (
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => void toggleStatus(assignment)}>
                      {assignment.status === 'open' ? 'Close assignment' : 'Reopen assignment'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {user.role === 'faculty' && (
        <Section title="How assignment responses work">
          <ol className="grid gap-3 text-xs leading-relaxed muted sm:grid-cols-3">
            <li className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <span className="block font-semibold text-[11px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>1 · Set the task</span>
              Choose a topic, a lens, a course, and a due date. The lens supplies the philosophical frame.
            </li>
            <li className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <span className="block font-semibold text-[11px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>2 · Students reflect</span>
              Students write in their own journal, then explicitly submit that entry. Only submitted entries are shared with you.
            </li>
            <li className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <span className="block font-semibold text-[11px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>3 · Respond</span>
              Leave feedback per response and see an anonymised summary of class themes.
            </li>
          </ol>
        </Section>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a reflection assignment"
        description="Students respond in their journal and submit the entry to you."
        footer={
          <>
            <button type="button" className="btn btn-quiet" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => void createAssignment()}>Create assignment</button>
          </>
        }
      >
        {errors.length > 0 && (
          <div className="rounded-lg border p-2.5 text-[11px]" style={{ borderColor: 'color-mix(in srgb, #E0A97B 55%, transparent)', color: '#E0A97B' }} role="alert">
            <ul className="list-disc space-y-0.5 pl-4">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <label className="label" htmlFor="assignment-title">Title</label>
          <input
            id="assignment-title"
            className="input"
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder="e.g. Attention, Algorithm, and Respect"
          />
        </div>
        <div>
          <label className="label" htmlFor="assignment-description">Task</label>
          <textarea
            id="assignment-description"
            className="textarea min-h-[110px]"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder="What should students notice, argue, or try? Name the lens explicitly."
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="assignment-lens">Lens</label>
            <select
              id="assignment-lens"
              className="select"
              value={form.lens}
              onChange={(event) => setForm({ ...form, lens: event.target.value as LensId })}
            >
              {LENSES.map((lens) => (
                <option key={lens.id} value={lens.id}>{lens.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="assignment-course">Course</label>
            <input
              id="assignment-course"
              className="input"
              value={form.course}
              onChange={(event) => setForm({ ...form, course: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="assignment-due">Due date</label>
            <input
              id="assignment-due"
              type="date"
              className="input"
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
            />
          </div>
        </div>
        <p className="text-[10px] leading-relaxed muted">
          {getLens(form.lens).name}: {getLens(form.lens).tagline}
        </p>
      </Modal>
    </div>
  );
}
