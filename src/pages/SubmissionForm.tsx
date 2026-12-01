import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, CheckCircle2, FileUp, Save, Send, X } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { LENSES } from '../data/lenses';
import type { AccessLevel, Area, LensId, Thesis, User } from '../types/models';
import { Callout, InlineSpinner, Section } from '../components/ui';
import { formatBytes, isoDate, uid } from '../lib/utils';

interface FormState {
  title: string;
  year: string;
  areaId: string;
  lens: LensId;
  adviserId: string;
  abstract: string;
  keywords: string;
  access: AccessLevel;
  embargoUntil: string;
  course: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  year: `${new Date().getFullYear()}`,
  areaId: 'ethics',
  lens: 'virtue',
  adviserId: '',
  abstract: '',
  keywords: '',
  access: 'public',
  embargoUntil: '',
  course: 'Phil 196: Thesis II',
};

export default function SubmissionForm() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, users, settings } = useApp();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [existingFile, setExistingFile] = useState<{ name: string; size: number } | null>(null);
  const [fileRemoved, setFileRemoved] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const initialized = useRef(false);

  const existingRow = useLiveQuery(
    async () => {
      if (!id) return 'new' as const;
      return (await db.theses.get(id)) ?? ('missing' as const);
    },
    [id],
    null as Thesis | 'missing' | 'new' | null,
  );
  const existing =
    existingRow === 'new' || existingRow === 'missing' ? undefined : existingRow;
  const areas = useLiveQuery(() => db.areas.toArray(), [], [] as Area[]);
  const faculty = (users ?? []).filter((candidate) => candidate.role === 'faculty' && candidate.active);

  useEffect(() => {
    if (!existing || initialized.current) return;
    if (user && existing.authorId !== user.id) return;
    initialized.current = true;
    setForm({
      title: existing.title,
      year: `${existing.year}`,
      areaId: existing.areaId,
      lens: existing.lens,
      adviserId: existing.adviserId ?? faculty[0]?.id ?? '',
      abstract: existing.abstract,
      keywords: existing.keywords.join(', '),
      access: existing.access,
      embargoUntil: existing.embargoUntil ?? '',
      course: existing.course ?? '',
    });
    if (existing.fileId && existing.fileName) {
      setExistingFile({ name: existing.fileName, size: existing.fileSize ?? 0 });
    }
  }, [existing, user, faculty]);

  useEffect(() => {
    if (!id && user?.adviserId) {
      setForm((current) => (current.adviserId ? current : { ...current, adviserId: user.adviserId ?? '', lens: settings.defaultLens }));
    }
  }, [id, user?.adviserId, settings.defaultLens]);

  if (existingRow === null) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading submission">
        <div className="skeleton h-10 w-1/2" />
        <div className="skeleton h-72 w-full" />
      </div>
    );
  }

  if (existingRow === 'missing') {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <h1 className="font-display text-2xl">Submission not found</h1>
        <Link to="/theses" className="btn btn-outline mt-4">Back to repository</Link>
      </div>
    );
  }

  if (existing && user && existing.authorId !== user.id) {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <h1 className="font-display text-2xl">You can only edit your own submission</h1>
        <Link to={`/theses/${existing.id}`} className="btn btn-outline mt-4">View record</Link>
      </div>
    );
  }

  if (existing && !['draft', 'revision'].includes(existing.status)) {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="eyebrow">Locked for editing</p>
        <h1 className="mt-2 font-display text-2xl">This thesis is already in the review workflow</h1>
        <p className="mt-2 text-sm muted">
          Current status: {existing.status.replace('_', ' ')}. Contact your adviser if a change is needed.
        </p>
        <Link to={`/theses/${existing.id}`} className="btn btn-outline mt-4">View record</Link>
      </div>
    );
  }

  const update = (partial: Partial<FormState>) => setForm((current) => ({ ...current, ...partial }));

  const validate = (mode: 'draft' | 'submit'): string[] => {
    const problems: string[] = [];
    if (form.title.trim().length < 8) problems.push('Give the thesis a title of at least 8 characters.');
    if (!form.abstract.trim() || form.abstract.trim().length < 80) problems.push('The abstract needs at least 80 characters.');
    if (form.abstract.length > 4000) problems.push('Keep the abstract under 4,000 characters.');
    if (!form.adviserId) problems.push('Choose a thesis adviser.');
    if (!form.keywords.trim()) problems.push('Add at least one keyword.');
    if (!form.areaId) problems.push('Choose a philosophical area.');
    const yearNumber = Number(form.year);
    const currentYear = new Date().getFullYear();
    if (!Number.isInteger(yearNumber) || yearNumber < 1990 || yearNumber > currentYear + 1) {
      problems.push(`Enter a year between 1990 and ${currentYear + 1}.`);
    }
    if (form.access === 'embargoed' && (!form.embargoUntil || form.embargoUntil <= isoDate())) {
      problems.push('An embargo needs an end date in the future.');
    }
    if (mode === 'submit' && !file && !existing?.fileId) {
      problems.push('Attach your thesis PDF before submitting. A draft can be saved without one.');
    }
    return problems;
  };

  const persist = async (mode: 'draft' | 'submit') => {
    if (!user) return;
    const problems = validate(mode);
    setErrors(problems);
    if (problems.length > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(mode);
    try {
      let fileId = fileRemoved ? undefined : existing?.fileId;
      let fileName = fileRemoved ? undefined : existing?.fileName;
      let fileSize = fileRemoved ? undefined : existing?.fileSize;

      if (file) {
        fileId = uid('file');
        fileName = file.name;
        fileSize = file.size;
        await db.files.put({
          id: fileId,
          name: file.name,
          type: file.type || 'application/pdf',
          size: file.size,
          blob: file,
          createdAt: new Date().toISOString(),
        });
      }

      const adviser = (users ?? []).find((candidate) => candidate.id === form.adviserId) as User | undefined;
      const now = new Date().toISOString();
      const thesis: Thesis = {
        id: existing?.id ?? uid('t'),
        title: form.title.trim(),
        authorName: user.name,
        authorId: user.id,
        year: Number(form.year),
        adviser: adviser?.name ?? 'Unassigned',
        adviserId: form.adviserId,
        abstract: form.abstract.trim(),
        keywords: form.keywords
          .split(',')
          .map((keyword) => keyword.trim())
          .filter(Boolean)
          .slice(0, 10),
        areaId: form.areaId,
        lens: form.lens,
        status: mode === 'submit' ? 'submitted' : 'draft',
        access: form.access,
        embargoUntil: form.access === 'embargoed' ? form.embargoUntil : undefined,
        course: form.course.trim() || undefined,
        fileId,
        fileName,
        fileSize,
        createdAt: existing?.createdAt ?? now,
        submittedAt: mode === 'submit' ? now : existing?.submittedAt,
        publishedAt: existing?.publishedAt,
        updatedAt: now,
      };

      await db.theses.put(thesis);
      setSaveMessage(mode === 'submit' ? 'Submitted to your adviser for review.' : 'Draft saved on this device.');
      navigate(`/theses/${thesis.id}`);
    } catch (error) {
      console.error(error);
      setErrors(['Something went wrong while saving. Your text is still in the form — try again.']);
    } finally {
      setBusy(null);
    }
  };

  const onFile = (selected: File | null) => {
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setErrors(['Please attach a PDF file.']);
      return;
    }
    if (selected.size > 15 * 1024 * 1024) {
      setErrors(['The PDF must be 15 MB or smaller in this prototype.']);
      return;
    }
    setErrors([]);
    setFile(selected);
    setFileRemoved(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link to={existing ? `/theses/${existing.id}` : '/theses'} className="btn btn-quiet btn-sm">
          <ArrowLeft size={14} />
          {existing ? 'Back to record' : 'Repository'}
        </Link>
        <span className="badge badge-gold">{existing ? existing.status.replace('_', ' ') : 'New submission'}</span>
      </div>

      <header>
        <p className="eyebrow mb-2">Thesis submission</p>
        <h1 className="font-display text-[1.7rem] leading-tight sm:text-3xl">
          {existing ? 'Revise your submission' : 'Submit a thesis to the department'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed muted">
          Bibliographic details, abstract, keywords, and a PDF. The file is stored in this browser’s IndexedDB
          for the prototype; in production it would be uploaded to the department’s repository server.
        </p>
      </header>

      {errors.length > 0 && (
        <div className="rounded-xl border p-4" style={{ borderColor: 'color-mix(in srgb, #E0A97B 55%, transparent)', backgroundColor: 'color-mix(in srgb, #E0A97B 10%, transparent)' }} role="alert">
          <p className="text-sm font-semibold">Please check the following</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
            {errors.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Section title="Work details">
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="thesis-title">Title</label>
                <input
                  id="thesis-title"
                  className="input"
                  value={form.title}
                  onChange={(event) => update({ title: event.target.value })}
                  placeholder="A precise, descriptive title"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="thesis-year">Year</label>
                  <input
                    id="thesis-year"
                    type="number"
                    min={1990}
                    max={new Date().getFullYear() + 1}
                    className="input"
                    value={form.year}
                    onChange={(event) => update({ year: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="thesis-area">Philosophical area</label>
                  <select
                    id="thesis-area"
                    className="select"
                    value={form.areaId}
                    onChange={(event) => update({ areaId: event.target.value })}
                  >
                    {(areas ?? []).map((area) => (
                      <option key={area.id} value={area.id}>{area.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="thesis-lens">Tradition / lens</label>
                  <select
                    id="thesis-lens"
                    className="select"
                    value={form.lens}
                    onChange={(event) => update({ lens: event.target.value as LensId })}
                  >
                    {LENSES.map((lens) => (
                      <option key={lens.id} value={lens.id}>{lens.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="thesis-adviser">Adviser</label>
                  <select
                    id="thesis-adviser"
                    className="select"
                    value={form.adviserId}
                    onChange={(event) => update({ adviserId: event.target.value })}
                  >
                    <option value="">Choose an adviser</option>
                    {(faculty ?? []).map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="thesis-course">Course <span className="font-normal muted">(optional)</span></label>
                <input
                  id="thesis-course"
                  className="input"
                  value={form.course}
                  onChange={(event) => update({ course: event.target.value })}
                  placeholder="e.g. Phil 196: Thesis II"
                />
              </div>

              <div>
                <label className="label" htmlFor="thesis-abstract">Abstract</label>
                <textarea
                  id="thesis-abstract"
                  className="textarea min-h-[180px] leading-relaxed"
                  value={form.abstract}
                  onChange={(event) => update({ abstract: event.target.value })}
                  placeholder="State the problem, your method, the main argument, and the contribution. 150–300 words is typical."
                  aria-describedby="abstract-count"
                />
                <p id="abstract-count" className="mt-1 text-[10px] muted">
                  {form.abstract.trim().length} characters · shareable with the public repository when published
                </p>
              </div>

              <div>
                <label className="label" htmlFor="thesis-keywords">Keywords</label>
                <input
                  id="thesis-keywords"
                  className="input"
                  value={form.keywords}
                  onChange={(event) => update({ keywords: event.target.value })}
                  placeholder="Stoicism, burnout, Epictetus, resilience"
                />
                <p className="mt-1 text-[10px] muted">Separate with commas. Up to ten keywords.</p>
              </div>
            </div>
          </Section>

          <Section title="PDF and access">
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="thesis-file">Thesis PDF</label>
                <div
                  className="rounded-xl border border-dashed p-4 text-center"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <FileUp size={22} className="mx-auto" style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />
                  <p className="mt-2 text-xs muted">
                    {file
                      ? `${file.name} · ${formatBytes(file.size)}`
                      : existingFile
                        ? `${existingFile.name} · ${formatBytes(existingFile.size)} (already attached)`
                        : 'No PDF attached yet'}
                  </p>
                  <label className="btn btn-outline btn-sm mt-3 cursor-pointer" htmlFor="thesis-file">
                    {file || existingFile ? 'Replace PDF' : 'Choose PDF'}
                  </label>
                  <input
                    id="thesis-file"
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(event) => onFile(event.target.files?.[0] ?? null)}
                  />
                  {(file || existingFile) && (
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm mt-2"
                      onClick={() => {
                        setFile(null);
                        setExistingFile(null);
                        setFileRemoved(true);
                      }}
                    >
                      <X size={12} /> Remove attachment
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed muted">
                  PDF only, up to 15 MB. Stored locally in this browser for the prototype.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="thesis-access">Access level</label>
                  <select
                    id="thesis-access"
                    className="select"
                    value={form.access}
                    onChange={(event) => update({ access: event.target.value as AccessLevel })}
                  >
                    <option value="public">Public — open to all readers</option>
                    <option value="department">Department only</option>
                    <option value="embargoed">Embargoed until a set date</option>
                  </select>
                </div>
                {form.access === 'embargoed' && (
                  <div>
                    <label className="label" htmlFor="thesis-embargo">Embargo ends</label>
                    <input
                      id="thesis-embargo"
                      type="date"
                      className="input"
                      min={isoDate()}
                      value={form.embargoUntil}
                      onChange={(event) => update({ embargoUntil: event.target.value })}
                    />
                  </div>
                )}
              </div>

              <Callout tone="gold" title="Privacy and access">
                The abstract is visible at the record’s access level. Embargoed records show only bibliographic
                details until the embargo ends. The department administrator publishes approved works.
              </Callout>
            </div>
          </Section>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={() => void persist('draft')} disabled={busy !== null}>
              {busy === 'draft' ? <InlineSpinner label="Saving draft" /> : <Save size={14} />}
              Save draft
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void persist('submit')} disabled={busy !== null}>
              {busy === 'submit' ? <InlineSpinner label="Submitting" /> : <Send size={14} />}
              Submit for review
            </button>
          </div>
          {saveMessage && (
            <p className="text-right text-[11px]" style={{ color: 'var(--gold-soft)' }} role="status">
              <CheckCircle2 size={12} className="mr-1 inline" />
              {saveMessage}
            </p>
          )}
        </div>

        <aside className="space-y-4">
          <Section title="Workflow">
            <ol className="space-y-2 text-[11px]">
              {['Draft — saved privately on this device', 'Submitted — sent to your adviser', 'Under Review — adviser reading', 'Approved or Revision Requested', 'Published by the department'].map((step, index) => (
                <li key={step} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {index + 1}
                  </span>
                  <span className="muted">{step}</span>
                </li>
              ))}
            </ol>
          </Section>

          <Section title="Before you submit">
            <ul className="space-y-2 text-[11px] leading-relaxed muted">
              <li>· Title and abstract match the final PDF.</li>
              <li>· Keywords name the debates your work joins.</li>
              <li>· Your adviser has seen this version.</li>
              <li>· Access level reflects what your participants consented to.</li>
            </ul>
          </Section>

          <Callout tone="info">
            This prototype does not send email notifications. Your adviser sees submissions in the Review queue
            when signed in with their department account.
          </Callout>
        </aside>
      </div>
    </div>
  );
}
