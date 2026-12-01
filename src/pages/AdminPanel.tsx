import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, CheckCircle2, FolderPlus, Trash2, Users } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { InlineSpinner, PageHeader, Section } from '../components/ui';
import { BarChart } from '../components/Charts';
import { AccountsAdmin } from '../components/admin/AccountsAdmin';
import { WordFilterAdmin } from '../components/admin/WordFilterAdmin';
import { ModerationAdmin } from '../components/admin/ModerationAdmin';
import { getLens } from '../data/lenses';
import type { Area, Assignment, Entry, Submission, Thesis, User } from '../types/models';
import {
  addDays,
  formatDate,
  formatDateTime,
  groupCount,
  isoDate,
  pluralize,
  sortedEntries,
  uid,
} from '../lib/utils';

type Tab = 'overview' | 'users' | 'filter' | 'moderation' | 'categories' | 'publications';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Accounts' },
  { id: 'filter', label: 'Word filter' },
  { id: 'moderation', label: 'Moderation' },
  { id: 'categories', label: 'Categories' },
  { id: 'publications', label: 'Publications' },
];

export default function AdminPanel() {
  const { user } = useApp();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = TABS.some((item) => item.id === tabParam) ? (tabParam as Tab) : 'overview';

  const theses = useLiveQuery(() => db.theses.toArray(), [], [] as Thesis[]);
  const areas = useLiveQuery(() => db.areas.toArray(), [], [] as Area[]);
  const users = useLiveQuery(() => db.users.toArray(), [], [] as User[]);
  const entries = useLiveQuery(() => db.entries.toArray(), [], [] as Entry[]);
  const assignments = useLiveQuery(() => db.assignments.toArray(), [], [] as Assignment[]);
  const submissions = useLiveQuery(() => db.submissions.toArray(), [], [] as Submission[]);

  const [newArea, setNewArea] = useState({ name: '', description: '' });
  const [accessDrafts, setAccessDrafts] = useState<Record<string, Thesis['access']>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const published = theses.filter((thesis) => thesis.status === 'published');
  const approved = theses.filter((thesis) => thesis.status === 'approved');
  const inReview = theses.filter((thesis) => ['submitted', 'under_review'].includes(thesis.status));
  const students = users.filter((candidate) => candidate.role === 'student');
  const faculty = users.filter((candidate) => candidate.role === 'faculty');

  const yearData = useMemo(
    () => sortedEntries(groupCount(published, (thesis) => `${thesis.year}`)).map(([label, value]) => ({ label, value })),
    [published],
  );
  const areaData = useMemo(
    () =>
      (areas ?? [])
        .map((area) => ({
          label: area.name,
          value: theses.filter((thesis) => thesis.areaId === area.id).length,
        }))
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value),
    [areas, theses],
  );
  const statusData = sortedEntries(groupCount(theses, (thesis) => thesis.status)).map(([label, value]) => ({
    label: label.replace('_', ' '),
    value,
  }));

  if (!user) return null;

  const setTab = (next: Tab) => setParams(next === 'overview' ? {} : { tab: next });

  const addArea = async () => {
    const name = newArea.name.trim();
    if (name.length < 3) {
      setError('Give the category a name of at least 3 characters.');
      return;
    }
    if ((areas ?? []).some((area) => area.name.toLowerCase() === name.toLowerCase())) {
      setError('That category already exists.');
      return;
    }
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('area');
    await db.areas.put({ id, name, description: newArea.description.trim() || 'Department category.' });
    setNewArea({ name: '', description: '' });
    setError(null);
    setMessage(`Category “${name}” added.`);
  };

  const removeArea = async (area: Area) => {
    const used = theses.filter((thesis) => thesis.areaId === area.id).length;
    if (used > 0) {
      setError(`“${area.name}” is used by ${used} ${pluralize(used, 'work')} and cannot be removed.`);
      return;
    }
    await db.areas.delete(area.id);
    setMessage(`Category “${area.name}” removed.`);
  };

  const publishThesis = async (thesis: Thesis) => {
    setBusy(true);
    setError(null);
    const access = accessDrafts[thesis.id] ?? thesis.access;
    const now = new Date().toISOString();
    await db.theses.update(thesis.id, {
      status: 'published',
      access,
      embargoUntil: access === 'embargoed' ? thesis.embargoUntil ?? addDays(isoDate(), 365) : undefined,
      publishedAt: now,
      updatedAt: now,
    });
    await db.reviewComments.put({
      id: uid('rc'),
      thesisId: thesis.id,
      authorId: user.id,
      authorName: user.name,
      body: `Published to the repository by the department (${access}).`,
      kind: 'decision',
      createdAt: now,
    });
    setMessage(`“${thesis.title}” is now published.`);
    setBusy(false);
  };

  const updateAccess = async (thesis: Thesis, access: Thesis['access']) => {
    await db.theses.update(thesis.id, {
      access,
      embargoUntil: access === 'embargoed' ? thesis.embargoUntil ?? addDays(isoDate(), 365) : undefined,
      updatedAt: new Date().toISOString(),
    });
    setMessage('Access level updated.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Department administration"
        title="Admin panel"
        description="Manage server accounts and access requests, curate the word filter and moderation queue, and publish approved theses."
        actions={<span className="badge badge-gold">{user.title ?? 'Administrator'}</span>}
      />

      <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-1.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`chip ${tab === item.id ? 'chip-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
            {item.id === 'publications' && approved.length > 0 && (
              <span className="ml-1 rounded-full px-1.5 text-[10px]" style={{ backgroundColor: 'var(--lantern)', color: '#1c1305' }}>
                {approved.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {message && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border-strong)' }} role="status">
          <CheckCircle2 size={13} className="mr-1 inline" style={{ color: 'var(--gold-soft)' }} />
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'color-mix(in srgb, #E0A97B 55%, transparent)', color: '#E0A97B' }} role="alert">
          {error}
        </p>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Published works', value: published.length, icon: <BookOpen size={15} /> },
              { label: 'In review', value: inReview.length, icon: <Users size={15} /> },
              { label: 'Accounts', value: users.length, icon: <Users size={15} /> },
              { label: 'Submissions', value: submissions.length, icon: <CheckCircle2 size={15} /> },
            ].map((stat) => (
              <div key={stat.label} className="card p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-wide muted">{stat.label}</p>
                  <span style={{ color: 'var(--gold-soft)' }}>{stat.icon}</span>
                </div>
                <p className="mt-1 font-display text-3xl">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Works per year" description="Published records by thesis year.">
              {yearData.length > 0 ? <BarChart data={yearData} ariaLabel="Published works per year" /> : <p className="text-xs muted">No published works yet.</p>}
            </Section>
            <Section title="Works per area" description="All records, including drafts and reviews.">
              {areaData.length > 0 ? <BarChart data={areaData} ariaLabel="Works per philosophical area" /> : <p className="text-xs muted">No records yet.</p>}
            </Section>
            <Section title="Workflow status" description="Where the department’s theses currently sit.">
              {statusData.length > 0 ? <BarChart data={statusData} ariaLabel="Theses by status" /> : <p className="text-xs muted">No records yet.</p>}
            </Section>
            <Section title="People and activity">
              <dl className="grid grid-cols-2 gap-3 text-xs">
                {[
                  { label: 'Students', value: students.length },
                  { label: 'Faculty', value: faculty.length },
                  { label: 'Journal entries', value: entries.length },
                  { label: 'Assignments', value: assignments.length },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                    <dt className="text-[10px] uppercase tracking-wide muted">{item.label}</dt>
                    <dd className="font-display text-xl">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          </div>

          <Section title="Latest activity" description="Most recent submissions and reviews.">
            <ul className="divide-hairline">
              {theses
                .filter((thesis) => thesis.submittedAt)
                .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''))
                .slice(0, 6)
                .map((thesis) => (
                  <li key={thesis.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{thesis.title}</p>
                      <p className="text-[11px] muted">
                        {thesis.authorName} · {getLens(thesis.lens).name}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="badge">{thesis.status.replace('_', ' ')}</span>
                      <p className="mt-0.5 text-[10px] muted">{formatDateTime(thesis.submittedAt ?? '')}</p>
                    </div>
                  </li>
                ))}
            </ul>
          </Section>
        </div>
      )}

      {(tab === 'users' || tab === 'filter' || tab === 'moderation') && (
        <div className="space-y-6">
          {tab === 'users' && <AccountsAdmin />}
          {tab === 'filter' && <WordFilterAdmin />}
          {tab === 'moderation' && <ModerationAdmin />}
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Section title="Philosophical areas" description="Used by submissions, filters, and repository statistics.">
            <ul className="divide-hairline">
              {(areas ?? []).map((area) => {
                const count = theses.filter((thesis) => thesis.areaId === area.id).length;
                return (
                  <li key={area.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold">{area.name}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed muted">{area.description}</p>
                      <p className="mt-0.5 text-[10px] muted">{count} {pluralize(count, 'work')}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm"
                      onClick={() => void removeArea(area)}
                      disabled={count > 0}
                      aria-label={`Delete ${area.name}`}
                      title={count > 0 ? 'Move works to another area first' : 'Delete category'}
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Add a category">
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="area-name">Name</label>
                <input
                  id="area-name"
                  className="input"
                  value={newArea.name}
                  onChange={(event) => setNewArea({ ...newArea, name: event.target.value })}
                  placeholder="e.g. Philosophy of Mind"
                />
              </div>
              <div>
                <label className="label" htmlFor="area-description">Description</label>
                <textarea
                  id="area-description"
                  className="textarea"
                  rows={3}
                  value={newArea.description}
                  onChange={(event) => setNewArea({ ...newArea, description: event.target.value })}
                  placeholder="One line describing the kinds of questions this area gathers."
                />
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void addArea()}>
                <FolderPlus size={13} />
                Add category
              </button>
            </div>
          </Section>
        </div>
      )}

      {tab === 'publications' && (
        <div className="space-y-6">
          <Section
            title="Approved and awaiting publication"
            description="Faculty approval is required. Publishing sets the visibility and stamps the publication date."
          >
            {approved.length === 0 ? (
              <p className="text-xs muted">No approved works are waiting.</p>
            ) : (
              <ul className="space-y-4">
                {approved.map((thesis) => (
                  <li key={thesis.id} className="rounded-xl border p-4" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="badge badge-gold">Approved</span>
                      <span className="badge">{getLens(thesis.lens).name}</span>
                      <span className="badge">{thesis.areaId}</span>
                    </div>
                    <p className="mt-2 font-display text-base leading-snug">{thesis.title}</p>
                    <p className="text-[11px] muted">
                      {thesis.authorName} · {thesis.year} · adviser {thesis.adviser}
                    </p>
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <div>
                        <label className="label" htmlFor={`publish-access-${thesis.id}`}>Access</label>
                        <select
                          id={`publish-access-${thesis.id}`}
                          className="select max-w-[190px]"
                          value={accessDrafts[thesis.id] ?? thesis.access}
                          onChange={(event) =>
                            setAccessDrafts((drafts) => ({
                              ...drafts,
                              [thesis.id]: event.target.value as Thesis['access'],
                            }))
                          }
                        >
                          <option value="public">Public</option>
                          <option value="department">Department only</option>
                          <option value="embargoed">Embargoed (1 year)</option>
                        </select>
                      </div>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void publishThesis(thesis)} disabled={busy}>
                        {busy ? <InlineSpinner label="Publishing" /> : <CheckCircle2 size={13} />}
                        Publish
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Published works" description="Change an access level at any time; the record stays in the repository.">
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <caption className="sr-only">Published theses</caption>
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                    {['Work', 'Year', 'Access', 'Published'].map((heading) => (
                      <th key={heading} scope="col" className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide muted">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {published.map((thesis) => (
                    <tr key={thesis.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{thesis.title}</p>
                        <p className="text-[10px] muted">{thesis.authorName}</p>
                      </td>
                      <td className="px-4 py-3">{thesis.year}</td>
                      <td className="px-4 py-3">
                        <label className="sr-only" htmlFor={`access-${thesis.id}`}>Access for {thesis.title}</label>
                        <select
                          id={`access-${thesis.id}`}
                          className="select max-w-[170px] py-1 text-xs"
                          value={thesis.access}
                          onChange={(event) => void updateAccess(thesis, event.target.value as Thesis['access'])}
                        >
                          <option value="public">Public</option>
                          <option value="department">Department only</option>
                          <option value="embargoed">Embargoed</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 muted">{thesis.publishedAt ? formatDate(thesis.publishedAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

    </div>
  );
}

