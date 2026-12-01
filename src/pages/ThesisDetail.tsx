import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileText,
  Highlighter,
  Lock,
  MessageSquare,
  PenLine,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { Avatar, Callout, CopyButton, Section } from '../components/ui';
import { Discussion } from '../components/Discussion';
import { getLens } from '../data/lenses';
import type {
  Annotation,
  Area,
  Bookmark as BookmarkRow,
  ReviewComment,
  StoredFile,
  Thesis,
  ThesisStatus,
} from '../types/models';
import { canReviewThesis, canViewThesis, isEmbargoActive } from '../lib/permissions';
import { citationFor } from '../lib/citations';
import { addDays, formatBytes, formatDate, formatDateTime, isoDate, pluralize, relativeTime, uid } from '../lib/utils';

const STATUS_LABEL: Record<ThesisStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  revision: 'Revision requested',
  approved: 'Approved',
  published: 'Published',
};

const STEPS: ThesisStatus[] = ['draft', 'submitted', 'under_review', 'approved', 'published'];

const RELATED_STOPWORDS = new Set(['the', 'and', 'of', 'a', 'in', 'for', 'to', 'on', 'with']);

export default function ThesisDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, users } = useApp();
  const [citationStyle, setCitationStyle] = useState<'apa' | 'mla'>('apa');
  const [pendingQuote, setPendingQuote] = useState('');
  const [annotationNote, setAnnotationNote] = useState('');
  const [focusedNote, setFocusedNote] = useState<string | null>(null);
  const [reviewBody, setReviewBody] = useState('');
  const [publishAccess, setPublishAccess] = useState<Thesis['access']>('public');
  const [publishEmbargo, setPublishEmbargo] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abstractRef = useRef<HTMLDivElement>(null);

  const thesis = useLiveQuery(
    async () => {
      if (!id) return 'missing' as const;
      const found = await db.theses.get(id);
      return found ?? ('missing' as const);
    },
    [id],
    null as Thesis | 'missing' | null,
  );

  const works = useLiveQuery(() => db.theses.toArray(), [], [] as Thesis[]);
  const areas = useLiveQuery(() => db.areas.toArray(), [], [] as Area[]);
  const comments = useLiveQuery(
    async () => {
      if (!id) return [] as ReviewComment[];
      const rows = await db.reviewComments.where('thesisId').equals(id).toArray();
      return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    [id],
    [] as ReviewComment[],
  );
  const annotations = useLiveQuery(
    async () => {
      if (!id || !user) return [] as Annotation[];
      const rows = await db.annotations.where('thesisId').equals(id).toArray();
      return rows.filter((row) => row.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    [id, user?.id],
    [] as Annotation[],
  );
  const saved = useLiveQuery(
    async () => {
      if (!user || !id) return undefined;
      return db.bookmarks.where('[userId+thesisId]').equals([user.id, id]).first();
    },
    [user?.id, id],
    null as BookmarkRow | null | undefined,
  );
  const file = useLiveQuery(
    async () => {
      if (!thesis || thesis === 'missing' || !thesis.fileId) return null;
      return (await db.files.get(thesis.fileId)) ?? null;
    },
    [thesis],
    null as StoredFile | null | undefined,
  );

  const related = useMemo(() => {
    if (!thesis || thesis === 'missing') return [] as Thesis[];
    const keywordSet = new Set(thesis.keywords.map((keyword) => keyword.toLowerCase()));
    return (works ?? [])
      .filter((work) => work.id !== thesis.id && work.status === 'published')
      .map((work) => {
        let score = 0;
        for (const keyword of work.keywords) {
          const lower = keyword.toLowerCase();
          if (keywordSet.has(lower)) score += 3;
          if (!RELATED_STOPWORDS.has(lower)) {
            for (const own of thesis.keywords) {
              if (own.toLowerCase().includes(lower) || lower.includes(own.toLowerCase())) score += 1;
            }
          }
        }
        if (work.areaId === thesis.areaId) score += 2;
        if (work.lens === thesis.lens) score += 1;
        if (work.adviserId && work.adviserId === thesis.adviserId) score += 1;
        return { work, score };
      })
      .filter((item) => item.score > 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.work);
  }, [works, thesis]);

  if (thesis === null) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading thesis">
        <div className="skeleton h-10 w-2/3" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  if (thesis === 'missing') {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="eyebrow">Record not found</p>
        <h1 className="mt-2 font-display text-2xl">This work is not in the repository</h1>
        <p className="mt-2 text-sm muted">
          The record may have been removed, or the link may be incomplete.
        </p>
        <Link to="/theses" className="btn btn-primary mt-5">Back to the repository</Link>
      </div>
    );
  }

  if (!user) return null;

  const author = users.find((candidate) => candidate.id === thesis.authorId);
  const area = (areas ?? []).find((item) => item.id === thesis.areaId);
  const lens = getLens(thesis.lens);
  const viewable = canViewThesis(thesis, user);
  const reviewer = canReviewThesis(thesis, user);
  const isAdmin = user.role === 'admin';
  const isAuthor = thesis.authorId === user.id;
  const showReview = canReviewThesis(thesis, user) || isAdmin || isAuthor;
  const stepIndex = thesis.status === 'revision' ? 2 : STEPS.indexOf(thesis.status);
  const citation = citationFor(citationStyle, thesis);
  const adviser = users.find((candidate) => candidate.id === thesis.adviserId);

  const addReview = async (kind: 'comment' | 'decision', body: string) => {
    if (!body.trim()) return;
    await db.reviewComments.put({
      id: uid('rc'),
      thesisId: thesis.id,
      authorId: user.id,
      authorName: user.name,
      body: body.trim(),
      kind,
      createdAt: new Date().toISOString(),
    });
  };

  const changeStatus = async (status: ThesisStatus, note: string) => {
    setBusy(true);
    await db.theses.update(thesis.id, { status, updatedAt: new Date().toISOString() });
    await addReview('decision', note);
    setActionMessage(`Status updated to “${STATUS_LABEL[status]}”.`);
    setBusy(false);
  };

  const publish = async () => {
    if (thesis.status !== 'approved') {
      setActionMessage('Only approved works can be published.');
      return;
    }
    if (publishAccess === 'embargoed' && !publishEmbargo) {
      setActionMessage('Choose an embargo end date before publishing.');
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    await db.theses.update(thesis.id, {
      status: 'published',
      access: publishAccess,
      embargoUntil: publishAccess === 'embargoed' ? publishEmbargo : undefined,
      publishedAt: now,
      updatedAt: now,
    });
    await addReview('decision', `Published by the department (${publishAccess}${publishAccess === 'embargoed' ? `, embargo until ${publishEmbargo}` : ''}).`);
    setActionMessage('Published to the repository.');
    setBusy(false);
  };

  const captureSelection = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !abstractRef.current) return;
    const anchor = selection.anchorNode;
    if (!anchor || !abstractRef.current.contains(anchor)) return;
    const text = selection.toString().trim().replace(/\s+/g, ' ');
    if (text.length < 4 || text.length > 280) return;
    setPendingQuote(text);
    selection.removeAllRanges();
  };

  const saveAnnotation = async () => {
    if (!pendingQuote || !annotationNote.trim()) return;
    await db.annotations.put({
      id: uid('ann'),
      thesisId: thesis.id,
      userId: user.id,
      quote: pendingQuote,
      note: annotationNote.trim(),
      createdAt: new Date().toISOString(),
    });
    setPendingQuote('');
    setAnnotationNote('');
  };

  const removeAnnotation = async (annotationId: string) => {
    await db.annotations.delete(annotationId);
  };

  const toggleBookmark = async () => {
    if (saved) await db.bookmarks.delete(saved.id);
    else
      await db.bookmarks.put({
        id: `bm_${user.id}_${thesis.id}`,
        userId: user.id,
        thesisId: thesis.id,
        createdAt: new Date().toISOString(),
      });
  };

  const downloadFile = () => {
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const highlighted = renderHighlighted(thesis.abstract, annotations ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/theses" className="btn btn-quiet btn-sm">
          <ArrowLeft size={14} />
          Repository
        </Link>
        <div className="flex flex-wrap gap-2">
          {isAuthor && ['draft', 'revision'].includes(thesis.status) && (
            <Link to={`/theses/${thesis.id}/edit`} className="btn btn-outline btn-sm">
              <PenLine size={13} />
              Edit submission
            </Link>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void toggleBookmark()} aria-pressed={Boolean(saved)}>
            {saved ? <BookmarkCheck size={14} style={{ color: 'var(--gold-soft)' }} /> : <Bookmark size={14} />}
            {saved ? 'Saved' : 'Save to reading list'}
          </button>
        </div>
      </div>

      <article className="card paper-surface overflow-hidden">
        <div
          className="border-b p-5 sm:p-7"
          style={{
            borderColor: 'var(--border)',
            background: 'linear-gradient(150deg, color-mix(in srgb, var(--lantern) 9%, transparent), transparent 55%)',
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`badge ${thesis.status === 'published' ? 'badge-safe' : thesis.status === 'revision' ? 'badge-lantern' : 'badge-gold'}`}>
              {STATUS_LABEL[thesis.status]}
            </span>
            <span className="badge">
              {thesis.access === 'embargoed' && isEmbargoActive(thesis) ? (
                <>
                  <Lock size={10} /> Embargoed
                </>
              ) : thesis.access === 'department' ? (
                'Department only'
              ) : (
                'Public access'
              )}
            </span>
            <span className="badge">{area?.name ?? thesis.areaId}</span>
            <span className="badge">{lens.name}</span>
          </div>
          <h1 className="mt-3 max-w-3xl font-display text-2xl leading-snug sm:text-[2rem]">{thesis.title}</h1>
          <p className="mt-2 text-sm muted">
            {thesis.authorName} · {thesis.year}
            {thesis.course ? ` · ${thesis.course}` : ''}
          </p>

          <dl className="mt-5 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Author', value: thesis.authorName },
              { label: 'Adviser', value: adviser?.name ?? thesis.adviser },
              { label: 'Area', value: area?.name ?? thesis.areaId },
              { label: 'Tradition', value: lens.name },
            ].map((item) => (
              <div key={item.label}>
                <dt className="text-[10px] uppercase tracking-wide muted">{item.label}</dt>
                <dd className="mt-0.5 font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_290px]">
          <div className="space-y-6">
            {!viewable ? (
              <Callout tone="warning" title="This record is restricted">
                {isEmbargoActive(thesis)
                  ? `The author and department have placed this work under embargo until ${formatDate(thesis.embargoUntil ?? '')}. Bibliographic details remain visible; the abstract and full text are withheld.`
                  : 'This work is not yet published, or your account does not have the access level required to read it. Ask the department administrator for access.'}
              </Callout>
            ) : (
              <>
                <section aria-labelledby="abstract-heading">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="abstract-heading" className="font-display text-lg">Abstract</h2>
                    <span className="text-[10px] muted">Select a phrase to annotate</span>
                  </div>
                  <div
                    ref={abstractRef}
                    onMouseUp={captureSelection}
                    onTouchEnd={captureSelection}
                    className="abstract-text reading mt-2"
                  >
                    {highlighted}
                  </div>

                  {annotations.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {annotations.map((annotation) => (
                        <li
                          key={annotation.id}
                          className="rounded-lg border p-3"
                          style={{
                            borderColor: focusedNote === annotation.id ? 'var(--gold)' : 'var(--border)',
                            backgroundColor: 'var(--input)',
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <blockquote className="border-l-2 pl-2 text-[11px] italic leading-relaxed" style={{ borderColor: 'var(--gold)' }}>
                              “{annotation.quote}”
                            </blockquote>
                            <button
                              type="button"
                              className="btn btn-quiet btn-sm"
                              onClick={() => void removeAnnotation(annotation.id)}
                              aria-label="Delete annotation"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed">{annotation.note}</p>
                          <p className="mt-1 text-[10px] muted">{relativeTime(annotation.createdAt)} · only you can see this note</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {pendingQuote && (
                    <div className="mt-3 rounded-lg border p-3" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}>
                      <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                        <Highlighter size={11} /> Selected passage
                      </p>
                      <blockquote className="mt-1 border-l-2 pl-2 text-[11px] italic leading-relaxed" style={{ borderColor: 'var(--gold)' }}>
                        “{pendingQuote}”
                      </blockquote>
                      <label className="label mt-2" htmlFor="annotation-note">Your note</label>
                      <textarea
                        id="annotation-note"
                        className="textarea min-h-[70px]"
                        value={annotationNote}
                        onChange={(event) => setAnnotationNote(event.target.value)}
                        placeholder="Why does this passage matter for your reading?"
                        autoFocus
                      />
                      <div className="mt-2 flex gap-2">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveAnnotation()} disabled={!annotationNote.trim()}>
                          Save annotation
                        </button>
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setPendingQuote(''); setAnnotationNote(''); }}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3">
                    <ul className="flex flex-wrap gap-1.5">
                      {thesis.keywords.map((keyword) => (
                        <li
                          key={keyword}
                          className="rounded-full border px-2.5 py-1 text-[11px]"
                          style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                        >
                          {keyword}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                <Section title="Cite this work" description="Generated from the record’s metadata. Check your department’s style guide before submission.">
                  <div role="tablist" aria-label="Citation style" className="mb-2 flex gap-1.5">
                    {(['apa', 'mla'] as const).map((style) => (
                      <button
                        key={style}
                        type="button"
                        role="tab"
                        aria-selected={citationStyle === style}
                        className={`chip ${citationStyle === style ? 'chip-active' : ''}`}
                        onClick={() => setCitationStyle(style)}
                      >
                        {style.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <p
                    className="rounded-lg border p-3 text-xs leading-relaxed"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--input)' }}
                    aria-live="polite"
                  >
                    {citation}
                  </p>
                  <div className="mt-2">
                    <CopyButton text={citation} label="Copy citation" />
                  </div>
                </Section>

                <Section title="Full text" description="PDF files are stored locally in this prototype.">
                  {file ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <FileText size={18} style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{file.name}</p>
                        <p className="text-[11px] muted">{formatBytes(file.size)} · stored in IndexedDB</p>
                      </div>
                      <button type="button" className="btn btn-outline btn-sm" onClick={downloadFile}>
                        <Download size={13} />
                        Download PDF
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed muted">
                      No PDF is attached to this seeded record. New student submissions can include one, and it
                      will be stored in this browser’s IndexedDB.
                    </p>
                  )}
                </Section>
              </>
            )}

            {related.length > 0 && viewable && (
              <Section title="Related works" description="Matched by keywords, area, tradition, and adviser.">
                <ul className="divide-hairline">
                  {related.map((work) => (
                    <li key={work.id} className="py-3 first:pt-0 last:pb-0">
                      <Link to={`/theses/${work.id}`} className="text-sm font-medium leading-snug">
                        {work.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] muted">
                        {work.authorName} · {work.year} · {getLens(work.lens).name}
                      </p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {showReview && (
              <Section
                title={isAuthor ? 'Review history' : 'Review and decision'}
                description={
                  isAuthor
                    ? 'Comments from your adviser appear here. Only staff and the author can see this history.'
                    : 'Comments are visible to the author and the reviewing faculty.'
                }
                action={<span className="badge badge-gold">{comments.length} notes</span>}
              >
                {comments.length === 0 ? (
                  <p className="text-xs muted">No review notes yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {comments.map((comment) => (
                      <li key={comment.id} className="flex gap-2.5">
                        <Avatar name={comment.authorName} size={28} />
                        <div className="min-w-0 flex-1 rounded-lg border p-2.5" style={{ borderColor: 'var(--border)' }}>
                          <div className="flex flex-wrap items-baseline gap-2">
                            <p className="text-xs font-semibold">{comment.authorName}</p>
                            <span className={`badge ${comment.kind === 'decision' ? 'badge-gold' : ''}`}>
                              {comment.kind === 'decision' ? 'Decision' : 'Comment'}
                            </span>
                            <span className="text-[10px] muted">{formatDateTime(comment.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed">{comment.body}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {reviewer && (
                  <form
                    className="mt-4 space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void addReview('comment', reviewBody).then(() => {
                        setReviewBody('');
                        setActionMessage('Comment added.');
                      });
                    }}
                  >
                    <label className="label" htmlFor="review-comment">Leave a comment</label>
                    <textarea
                      id="review-comment"
                      className="textarea"
                      rows={3}
                      value={reviewBody}
                      onChange={(event) => setReviewBody(event.target.value)}
                      placeholder="Specific, constructive feedback for the author…"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className="btn btn-outline btn-sm" disabled={!reviewBody.trim()}>
                        <Send size={13} />
                        Add comment
                      </button>
                    </div>
                  </form>
                )}

                {reviewer && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy || thesis.status === 'under_review'}
                      onClick={() => void changeStatus('under_review', 'Review started. The author will see progress here.')}
                    >
                      <ShieldCheck size={13} />
                      Mark under review
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy || thesis.status === 'revision'}
                      onClick={() => void changeStatus('revision', 'Revision requested. See the comments above and resubmit when ready.')}
                    >
                      <RotateCcw size={13} />
                      Request revision
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy || thesis.status === 'approved' || thesis.status === 'published'}
                      onClick={() => void changeStatus('approved', 'Approved by the adviser. Forwarded to the department for publication.')}
                    >
                      <CheckCircle2 size={13} />
                      Approve
                    </button>
                  </div>
                )}

                {isAdmin && (
                  <div className="mt-4 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                    <p className="eyebrow mb-2">Publication</p>
                    {thesis.status === 'published' ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[160px] flex-1">
                          <label className="label" htmlFor="published-access">Access level</label>
                          <select
                            id="published-access"
                            className="select"
                            value={thesis.access}
                            onChange={(event) => {
                              const access = event.target.value as Thesis['access'];
                              void db.theses.update(thesis.id, {
                                access,
                                embargoUntil:
                                  access === 'embargoed'
                                    ? thesis.embargoUntil ?? addDays(isoDate(), 365)
                                    : undefined,
                                updatedAt: new Date().toISOString(),
                              });
                            }}
                          >
                            <option value="public">Public</option>
                            <option value="department">Department only</option>
                            <option value="embargoed">Embargoed</option>
                          </select>
                        </div>
                        <p className="text-[10px] muted">
                          Published {thesis.publishedAt ? formatDate(thesis.publishedAt) : '—'}
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <label className="label" htmlFor="publish-access">Access at publication</label>
                            <select
                              id="publish-access"
                              className="select"
                              value={publishAccess}
                              onChange={(event) => setPublishAccess(event.target.value as Thesis['access'])}
                            >
                              <option value="public">Public</option>
                              <option value="department">Department only</option>
                              <option value="embargoed">Embargoed</option>
                            </select>
                          </div>
                          {publishAccess === 'embargoed' && (
                            <div>
                              <label className="label" htmlFor="publish-embargo">Embargo ends</label>
                              <input
                                id="publish-embargo"
                                type="date"
                                className="input"
                                value={publishEmbargo}
                                onChange={(event) => setPublishEmbargo(event.target.value)}
                              />
                            </div>
                          )}
                        </div>
                        <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => void publish()} disabled={busy || thesis.status !== 'approved'}>
                          <CheckCircle2 size={13} />
                          Publish to repository
                        </button>
                        {thesis.status !== 'approved' && (
                          <p className="mt-2 text-[10px] muted">The work must be approved by faculty before it can be published.</p>
                        )}
                      </>
                    )}
                  </div>
                )}

                {actionMessage && (
                  <p className="mt-3 text-[11px]" style={{ color: 'var(--gold-soft)' }} role="status">
                    {actionMessage}
                  </p>
                )}
              </Section>
            )}
          </div>

          <aside className="space-y-5">
            <Section title="Record">
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="muted">Status</dt>
                  <dd className="font-medium">{STATUS_LABEL[thesis.status]}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Access</dt>
                  <dd className="font-medium">
                    {thesis.access === 'public' ? 'Public' : thesis.access === 'department' ? 'Department' : 'Embargoed'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Submitted</dt>
                  <dd>{thesis.submittedAt ? formatDate(thesis.submittedAt) : '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="muted">Published</dt>
                  <dd>{thesis.publishedAt ? formatDate(thesis.publishedAt) : '—'}</dd>
                </div>
                {thesis.embargoUntil && (
                  <div className="flex justify-between gap-3">
                    <dt className="muted">Embargo ends</dt>
                    <dd>{formatDate(thesis.embargoUntil)}</dd>
                  </div>
                )}
              </dl>

              <ol className="mt-4 space-y-1.5" aria-label="Workflow progress">
                {STEPS.map((step, index) => {
                  const done = stepIndex >= index;
                  const current = stepIndex === index;
                  return (
                    <li key={step} className="flex items-center gap-2 text-[11px]">
                      <span
                        aria-hidden="true"
                        className="flex h-4 w-4 items-center justify-center rounded-full border text-[8px]"
                        style={{
                          borderColor: done ? 'var(--gold)' : 'var(--border)',
                          backgroundColor: done ? 'color-mix(in srgb, var(--gold) 30%, transparent)' : 'transparent',
                          color: 'var(--text)',
                        }}
                      >
                        {done ? '✓' : index + 1}
                      </span>
                      <span style={{ color: current ? 'var(--text)' : 'var(--muted)', fontWeight: current ? 600 : 400 }}>
                        {STATUS_LABEL[step]}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {thesis.status === 'revision' && (
                <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#E0A97B' }}>
                  Revision requested — edit and resubmit when ready.
                </p>
              )}
            </Section>

            <Section title="About the tradition">
              <p className="eyebrow">{lens.name}</p>
              <p className="mt-1 text-xs leading-relaxed muted">{lens.summary}</p>
              <p className="mt-2 text-[10px] muted">{lens.practice}</p>
            </Section>

            <Section title="Keywords">
              <ul className="flex flex-wrap gap-1.5">
                {thesis.keywords.map((keyword) => (
                  <li key={keyword} className="chip cursor-default">{keyword}</li>
                ))}
              </ul>
            </Section>

            {thesis.authorId && (
              <Section title="Author">
                <div className="flex items-center gap-2.5">
                  <Avatar name={thesis.authorName} size={32} />
                  <div>
                    <p className="text-xs font-semibold">{thesis.authorName}</p>
                    <p className="text-[10px] muted">{author?.program ?? 'Philosophy Department'}</p>
                  </div>
                </div>
              </Section>
            )}
          </aside>
        </div>
      </article>

      {viewable && (
        <Discussion
          scopeType="thesis"
          scopeId={thesis.id}
          title={`Discussion — ${thesis.title}`}
          currentUser={user}
          description="A space for readers of this work. Keep critique specific and generous."
        />
      )}

      {viewable && related.length === 0 && (
        <p className="flex items-center gap-1.5 text-[11px] muted">
          <MessageSquare size={12} aria-hidden="true" />
          {pluralize(works.length, 'record')} in the repository · related works appear as the collection grows.
        </p>
      )}
    </div>
  );
}

function renderHighlighted(text: string, annotations: Annotation[]) {
  const matches = annotations
    .map((annotation) => {
      const index = text.toLowerCase().indexOf(annotation.quote.toLowerCase());
      return index >= 0 ? { start: index, end: index + annotation.quote.length, annotation } : null;
    })
    .filter((item): item is { start: number; end: number; annotation: Annotation } => Boolean(item))
    .sort((a, b) => a.start - b.start);

  if (matches.length === 0) return text;

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match) => {
    if (match.start < cursor) return;
    if (match.start > cursor) parts.push(text.slice(cursor, match.start));
    parts.push(
      <mark key={match.annotation.id} title={match.annotation.note}>
        {text.slice(match.start, match.end)}
      </mark>,
    );
    cursor = match.end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

