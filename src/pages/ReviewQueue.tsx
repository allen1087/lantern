import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpenText, MessageSquare, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { Avatar, Callout, EmptyState, PageHeader, Section } from '../components/ui';
import { LENSES, getLens } from '../data/lenses';
import type { Entry, LensId, ReviewComment, Thesis, ThesisStatus } from '../types/models';
import { formatDate, pluralize, truncate } from '../lib/utils';

const STATUS_LABEL: Record<ThesisStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  revision: 'Revision requested',
  approved: 'Approved',
  published: 'Published',
};

type Tab = 'queue' | 'shared';

export default function ReviewQueue() {
  const { user, users } = useApp();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'shared' ? 'shared' : 'queue';
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'under_review'>('all');
  const [lensFilter, setLensFilter] = useState<'all' | LensId>('all');

  const theses = useLiveQuery(() => db.theses.toArray(), [], null as Thesis[] | null);
  const comments = useLiveQuery(() => db.reviewComments.toArray(), [], [] as ReviewComment[]);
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

  const allTheses = theses ?? [];
  const scoped = useMemo(
    () =>
      user?.role === 'admin'
        ? allTheses
        : allTheses.filter((thesis) => thesis.adviserId === user?.id),
    [allTheses, user?.id, user?.role],
  );

  const queue = useMemo(
    () =>
      scoped
        .filter((thesis) => ['submitted', 'under_review'].includes(thesis.status))
        .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? '')),
    [scoped],
  );

  const filteredQueue = queue
    .filter((thesis) => (statusFilter === 'all' ? true : thesis.status === statusFilter))
    .filter((thesis) => (lensFilter === 'all' ? true : thesis.lens === lensFilter));

  const commentCount = (thesisId: string) => (comments ?? []).filter((comment) => comment.thesisId === thesisId).length;
  const submittedCount = scoped.filter((thesis) => thesis.status === 'submitted').length;
  const underReviewCount = scoped.filter((thesis) => thesis.status === 'under_review').length;
  const approvedCount = scoped.filter((thesis) => thesis.status === 'approved').length;

  if (!user) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user.role === 'admin' ? 'Department review' : 'Faculty review'}
        title="Review queue"
        description={
          user.role === 'admin'
            ? 'All theses currently in the department review workflow.'
            : 'Theses assigned to you, and reflections your advisees chose to share. You only see entries that were explicitly shared with you.'
        }
        actions={
          <span className="badge badge-gold">
            <ShieldCheck size={11} /> {queue.length} awaiting
          </span>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Submitted', value: submittedCount, hint: 'Not yet opened' },
          { label: 'Under review', value: underReviewCount, hint: 'In progress with you' },
          { label: 'Approved', value: approvedCount, hint: 'With the department for publication' },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-[10px] uppercase tracking-wide muted">{stat.label}</p>
            <p className="mt-1 font-display text-2xl">{stat.value}</p>
            <p className="text-[10px] muted">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div role="tablist" aria-label="Review views" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'queue'}
          className={`chip ${tab === 'queue' ? 'chip-active' : ''}`}
          onClick={() => setParams({})}
        >
          Thesis queue
          <span className="ml-1 opacity-70">{queue.length}</span>
        </button>
        {user.role === 'faculty' && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'shared'}
            className={`chip ${tab === 'shared' ? 'chip-active' : ''}`}
            onClick={() => setParams({ tab: 'shared' })}
          >
            Shared reflections
            <span className="ml-1 opacity-70">{sharedEntries.length}</span>
          </button>
        )}
      </div>

      {tab === 'queue' ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="label" htmlFor="queue-status">Status</label>
              <select
                id="queue-status"
                className="select"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              >
                <option value="all">All in review</option>
                <option value="submitted">Submitted</option>
                <option value="under_review">Under review</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="queue-lens">Tradition</label>
              <select
                id="queue-lens"
                className="select"
                value={lensFilter}
                onChange={(event) => setLensFilter(event.target.value as typeof lensFilter)}
              >
                <option value="all">All lenses</option>
                {LENSES.map((lens) => (
                  <option key={lens.id} value={lens.id}>{lens.name}</option>
                ))}
              </select>
            </div>
            <p className="ml-auto pb-2 text-[11px] muted">
              {filteredQueue.length} {pluralize(filteredQueue.length, 'work')} shown
            </p>
          </div>

          {theses === null ? (
            <div className="space-y-3" role="status" aria-label="Loading review queue">
              {[0, 1, 2].map((index) => (
                <div key={index} className="skeleton h-24 w-full" />
              ))}
            </div>
          ) : filteredQueue.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={24} />}
              title="The queue is clear"
              description={
                user.role === 'admin'
                  ? 'No theses are currently submitted or under review.'
                  : 'When your advisees submit a thesis, it will appear here with its abstract and review thread.'
              }
            />
          ) : (
            <ul className="space-y-3">
              {filteredQueue.map((thesis) => {
                const author = users.find((candidate) => candidate.id === thesis.authorId);
                const notes = commentCount(thesis.id);
                return (
                  <li key={thesis.id} className="card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`badge ${thesis.status === 'under_review' ? 'badge-lantern' : 'badge-gold'}`}>
                        {STATUS_LABEL[thesis.status]}
                      </span>
                      <span className="badge">{getLens(thesis.lens).name}</span>
                      {thesis.areaId && <span className="badge">{thesis.areaId}</span>}
                      <span className="ml-auto flex items-center gap-1 text-[10px] muted">
                        <MessageSquare size={11} aria-hidden="true" /> {notes} {pluralize(notes, 'note')}
                      </span>
                    </div>
                    <Link to={`/theses/${thesis.id}`} className="mt-2 block">
                      <h2 className="font-display text-lg leading-snug">{thesis.title}</h2>
                    </Link>
                    <p className="mt-1 text-[11px] muted">
                      {thesis.authorName}
                      {author?.program ? ` · ${author.program}` : ''} · adviser {thesis.adviser} · submitted{' '}
                      {thesis.submittedAt ? formatDate(thesis.submittedAt) : '—'}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed muted">{truncate(thesis.abstract, 230)}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link to={`/theses/${thesis.id}`} className="btn btn-outline btn-sm">
                        <BookOpenText size={13} />
                        Open review
                      </Link>
                      <span className="text-[10px] muted">
                        Access at publication: {thesis.access === 'public' ? 'public' : thesis.access === 'department' ? 'department only' : 'embargoed'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {user.role === 'admin' ? (
            <Callout tone="info" title="Student journals stay private">
              Administrators cannot read student reflections, even those shared with an adviser. This protects the
              reflective relationship; only the named adviser sees shared entries.
            </Callout>
          ) : (
            <>
              <Callout tone="gold" title="Only shared entries appear here">
                Students choose per entry whether to share with their adviser, and can withdraw it at any time.
                Nothing else from their journal is visible to you.
              </Callout>
              {sharedEntries.length === 0 ? (
                <EmptyState
                  icon={<Users size={24} />}
                  title="No shared reflections yet"
                  description="When an advisee shares a journal entry — or submits an assignment response — it will appear here."
                />
              ) : (
                <ul className="grid gap-4 md:grid-cols-2">
                  {sharedEntries.map((entry) => {
                    const student = users.find((candidate) => candidate.id === entry.studentId);
                    const lens = getLens(entry.lens);
                    return (
                      <li key={entry.id} className="card p-4">
                        <div className="flex items-center gap-2">
                          <Avatar name={student?.name ?? 'Student'} size={30} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">{student?.name ?? 'Student'}</p>
                            <p className="text-[10px] muted">
                              {formatDate(entry.date)} · {lens.name}
                            </p>
                          </div>
                          {entry.assignmentId && <span className="badge badge-gold">Assignment</span>}
                        </div>
                        <h3 className="mt-2 font-display text-base">{entry.title || 'Untitled reflection'}</h3>
                        {entry.prompt && <p className="mt-1 text-[10px] italic muted">“{entry.prompt.text}”</p>}
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed">{truncate(entry.body, 420)}</p>
                        {entry.eveningReview && (
                          <p className="mt-2 rounded-lg border p-2 text-[11px] leading-relaxed muted" style={{ borderColor: 'var(--border)' }}>
                            <strong className="text-[10px] uppercase tracking-wide">Evening review · </strong>
                            {truncate(entry.eveningReview, 220)}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {entry.tags.slice(0, 4).map((tag) => (
                            <span key={tag} className="badge">{tag}</span>
                          ))}
                          {entry.assignmentId && (
                            <Link to={`/assignments/${entry.assignmentId}`} className="btn btn-outline btn-sm ml-auto">
                              Open assignment
                            </Link>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'queue' && queue.length === 0 && user.role === 'faculty' && (
        <Section title="A note on the review workflow">
          <p className="text-xs leading-relaxed muted">
            Students submit from the repository. You can mark a thesis under review, leave comments, approve it,
            or request a revision from the thesis record. Approved works then wait for the department
            administrator to publish them at the chosen access level.
          </p>
        </Section>
      )}
    </div>
  );
}
