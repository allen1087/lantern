import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { LENSES, MOODS, MOOD_MAP, TAG_SUGGESTIONS, getLens } from '../data/lenses';
import type { Entry, LensId, MoodId } from '../types/models';
import { AI_TONE_NOTE, getProvider, ruleBasedProvider } from '../lib/ai';
import { COUNSELING_DETAILS, SUPPORT_NOTE, suggestsDistress } from '../lib/safety';
import { Callout, InlineSpinner, Section } from '../components/ui';
import { formatDate, formatDateTime, isoDate, uid } from '../lib/utils';
import { adviserFor } from '../lib/permissions';
import { scanSharedEntry, sharingRefusal } from '../lib/moderation';

interface FormState {
  id: string;
  date: string;
  lens: LensId;
  title: string;
  body: string;
  mood: MoodId;
  tags: string[];
  promptText: string;
  intention: string;
  review: string;
  shared: boolean;
}

function toForm(entry: Entry): FormState {
  return {
    id: entry.id,
    date: entry.date,
    lens: entry.lens,
    title: entry.title,
    body: entry.body,
    mood: entry.mood,
    tags: entry.tags,
    promptText: entry.prompt?.text ?? '',
    intention: entry.morningIntention,
    review: entry.eveningReview,
    shared: entry.sharedWithAdviser,
  };
}

function serialize(form: FormState): Partial<Entry> {
  return {
    date: form.date,
    lens: form.lens,
    title: form.title,
    body: form.body,
    mood: form.mood,
    tags: form.tags,
    prompt: form.promptText ? { lens: form.lens, text: form.promptText } : undefined,
    morningIntention: form.intention,
    eveningReview: form.review,
    sharedWithAdviser: form.shared,
    updatedAt: new Date().toISOString(),
  };
}

export default function EntryEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, users, settings, updateSettings } = useApp();

  const entryRow = useLiveQuery(
    async () => {
      if (!id) return 'missing' as const;
      return (await db.entries.get(id)) ?? ('missing' as const);
    },
    [id],
    null as Entry | 'missing' | null,
  );
  const entry = entryRow === 'missing' ? undefined : (entryRow ?? undefined);

  const [form, setForm] = useState<FormState | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [tagDraft, setTagDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [reframeLens, setReframeLens] = useState<LensId>('virtue');
  const [reframeDraft, setReframeDraft] = useState('');
  const [reframing, setReframing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const initializedFor = useRef<string | null>(null);
  const latest = useRef<FormState | null>(null);
  latest.current = form;

  useEffect(() => {
    if (entry && initializedFor.current !== entry.id) {
      initializedFor.current = entry.id;
      setForm(toForm(entry));
      const firstOther = LENSES.find((lens) => lens.id !== entry.lens);
      if (firstOther) setReframeLens(firstOther.id);
    }
  }, [entry]);

  const saveNow = useCallback(async () => {
    const current = latest.current;
    if (!current) return;
    await db.entries.update(current.id, serialize(current));
    setSaveState('saved');
  }, []);

  useEffect(() => {
    if (!form) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      const current = latest.current;
      if (!current) return;
      void db.entries
        .update(current.id, serialize(current))
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('idle'));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form]);

  const lens = form ? getLens(form.lens) : getLens('stoicism');
  const adviser = adviserFor(user ?? undefined, users);
  const combined = `${form?.body ?? ''}\n${form?.review ?? ''}\n${form?.intention ?? ''}`;
  const distress = useMemo(() => suggestsDistress(combined), [combined]);
  const aiProvider = getProvider(settings.aiProvider);
  const aiAvailable = settings.aiEnabled && (settings.aiProvider === 'rule' || aiProvider.isReady());

  const patch = (partial: Partial<FormState>) => setForm((current) => (current ? { ...current, ...partial } : current));

  const changeLens = (nextLens: LensId) => {
    if (!form) return;
    const suggestion = getLens(nextLens).prompts[0].text;
    patch({ lens: nextLens, promptText: form.promptText ? suggestion : '' });
    void updateSettings({ defaultLens: nextLens });
  };

  const suggestPrompt = () => {
    if (!form) return;
    const prompts = lens.prompts;
    const currentIndex = prompts.findIndex((prompt) => prompt.text === form.promptText);
    const next = prompts[(currentIndex + 1 + prompts.length) % prompts.length];
    patch({ promptText: next.text });
  };

  const toggleTag = (tag: string) => {
    if (!form) return;
    patch({ tags: form.tags.includes(tag) ? form.tags.filter((item) => item !== tag) : [...form.tags, tag] });
  };

  const addTag = () => {
    const clean = tagDraft.trim().replace(/,$/, '');
    if (!clean || !form) return;
    if (!form.tags.includes(clean)) patch({ tags: [...form.tags, clean] });
    setTagDraft('');
  };

  const generateNote = async () => {
    if (!form) return;
    setAiError(null);
    if (settings.aiProvider === 'local' && !aiProvider.isReady()) {
      setAiError('The on-device model is not downloaded yet. Enable it in Settings, or switch to offline templates.');
      return;
    }
    setAiBusy(true);
    try {
      const result = await aiProvider.reflect({
        body: form.body,
        mood: form.mood,
        tags: form.tags,
        lens,
        prompt: form.promptText,
        intention: form.intention,
        review: form.review,
      });
      await db.entries.update(form.id, {
        aiNote: { text: result.text, provider: result.provider, createdAt: new Date().toISOString() },
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      setAiError(
        error instanceof Error && error.message === 'safety'
          ? 'This entry sounds heavy. LANTERN will not analyse it — see the support note instead.'
          : 'The reflection note could not be generated. Your writing is safe; try again in a moment.',
      );
    } finally {
      setAiBusy(false);
    }
  };

  const makeReframe = async () => {
    if (!form || form.body.trim().length < 20) {
      setAiError('Write a little more in the entry before reframing it.');
      return;
    }
    setReframing(true);
    setAiError(null);
    try {
      const result = await ruleBasedProvider.reflect({
        body: form.body,
        mood: form.mood,
        tags: form.tags,
        lens: getLens(reframeLens),
        prompt: form.promptText,
        intention: form.intention,
        review: form.review,
      });
      setReframeDraft(result.text);
    } catch {
      setAiError('The reframe could not be generated.');
    } finally {
      setReframing(false);
    }
  };

  const keepReframe = async () => {
    if (!form || !reframeDraft.trim()) return;
    const reframe = {
      id: uid('rf'),
      lens: reframeLens,
      text: reframeDraft.trim(),
      provider: 'Offline templates',
      createdAt: new Date().toISOString(),
    };
    await db.entries.update(form.id, {
      reframes: [...(entry?.reframes ?? []), reframe],
      updatedAt: new Date().toISOString(),
    });
    setReframeDraft('');
  };

  const removeReframe = async (reframeId: string) => {
    if (!entry) return;
    await db.entries.update(entry.id, { reframes: entry.reframes.filter((item) => item.id !== reframeId) });
  };

  const deleteEntry = async () => {
    if (!form) return;
    await db.entries.delete(form.id);
    navigate('/journal');
  };

  if (entryRow === 'missing') {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="font-display text-2xl">That entry is no longer here</h1>
        <p className="mt-2 text-sm muted">It may have been deleted on this device.</p>
        <Link to="/journal" className="btn btn-outline mt-4">Back to journal</Link>
      </div>
    );
  }

  if (entry && user && entry.studentId !== user.id) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="eyebrow">Private entry</p>
        <h1 className="mt-2 font-display text-2xl">This journal belongs to someone else</h1>
        <p className="mt-2 text-sm muted">Entries are private by default and only visible to their author.</p>
        <Link to="/journal" className="btn btn-outline mt-4">Back to my journal</Link>
      </div>
    );
  }

  if (!form || !entry) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading entry">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/journal" className="btn btn-quiet btn-sm" onClick={() => void saveNow()}>
          <ArrowLeft size={14} />
          Journal
        </Link>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11px] muted" role="status" aria-live="polite">
            {saveState === 'saving' ? (
              <>
                <Loader2 size={12} className="animate-spin" /> Saving locally…
              </>
            ) : saveState === 'saved' ? (
              <>
                <Check size={12} style={{ color: 'var(--gold-soft)' }} /> Saved in this browser
              </>
            ) : (
              'Autosave is on'
            )}
          </span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={13} />
            Delete
          </button>
        </div>
      </div>

      <h1 className="sr-only">Editing reflection: {form.title || 'Untitled reflection'}</h1>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <div>
            <label className="label" htmlFor="entry-title">Title <span className="font-normal muted">(optional)</span></label>
            <input
              id="entry-title"
              className="input font-display text-lg"
              value={form.title}
              onChange={(event) => patch({ title: event.target.value })}
              onBlur={() => void saveNow()}
              placeholder="A name for today’s thought"
            />
          </div>

          <div className="card p-4" style={{ borderColor: 'var(--border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow">Prompt · {lens.name}</p>
              <div className="flex gap-1">
                <button type="button" className="btn btn-quiet btn-sm" onClick={suggestPrompt}>
                  <RefreshCw size={12} />
                  Another prompt
                </button>
                {form.promptText && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => patch({ promptText: '' })}>
                    Clear
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2 font-display text-lg leading-snug">“{form.promptText || 'No prompt selected'}”</p>
            <p className="mt-2 text-[11px] leading-relaxed muted">{lens.summary}</p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label" htmlFor="entry-body">Reflection</label>
              <span className="text-[10px] muted">{form.body.trim() ? form.body.trim().split(/\s+/).length : 0} words</span>
            </div>
            <textarea
              id="entry-body"
              className="textarea min-h-[280px] leading-relaxed"
              value={form.body}
              onChange={(event) => patch({ body: event.target.value })}
              onBlur={() => void saveNow()}
              placeholder="What actually happened, and what did you make of it?"
              aria-describedby="entry-body-hint"
            />
            <p id="entry-body-hint" className="mt-1.5 flex items-start gap-1.5 text-[10px] leading-relaxed muted">
              <Lock size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
              Private by default. Nothing is sent to a server; autosave writes to this browser only.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="card-quiet p-4">
              <label className="label" htmlFor="morning">Morning intention</label>
              <p className="mb-2 text-[10px] leading-relaxed muted">One small thing you want to carry into the day.</p>
              <textarea
                id="morning"
                className="textarea min-h-[96px]"
                value={form.intention}
                onChange={(event) => patch({ intention: event.target.value })}
                onBlur={() => void saveNow()}
                placeholder="Today, I will…"
              />
            </div>
            <div className="card-quiet p-4">
              <label className="label" htmlFor="evening">Evening review</label>
              <p className="mb-2 text-[10px] leading-relaxed muted">What went well, what you would do differently.</p>
              <textarea
                id="evening"
                className="textarea min-h-[96px]"
                value={form.review}
                onChange={(event) => patch({ review: event.target.value })}
                onBlur={() => void saveNow()}
                placeholder="Looking back on today…"
              />
            </div>
          </div>

          <Section title="View through another lens" description="Keep the same entry, change the philosophical frame.">
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="reframe-lens">Lens for reframing</label>
              <select
                id="reframe-lens"
                className="select sm:max-w-[220px]"
                value={reframeLens}
                onChange={(event) => setReframeLens(event.target.value as LensId)}
              >
                {LENSES.filter((item) => item.id !== form.lens).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <button type="button" className="btn btn-outline" onClick={() => void makeReframe()} disabled={reframing}>
                {reframing ? <InlineSpinner label="Reframing" /> : <Wand2 size={14} />}
                {reframing ? 'Reframing…' : 'Reframe this entry'}
              </button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed muted">
              {getLens(reframeLens).name}: {getLens(reframeLens).tagline}{' '}
              <Link to={`/journal?lens=${reframeLens}`} className="link">Switch journal lens</Link>
            </p>

            {reframeDraft && (
              <div className="mt-3 rounded-lg border p-3" style={{ borderColor: 'var(--border-strong)' }}>
                <label className="label" htmlFor="reframe-draft">Generated reframe</label>
                <textarea
                  id="reframe-draft"
                  className="textarea min-h-[110px]"
                  value={reframeDraft}
                  onChange={(event) => setReframeDraft(event.target.value)}
                />
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void keepReframe()}>
                    Keep this reframe
                  </button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => setReframeDraft('')}>
                    Discard
                  </button>
                </div>
              </div>
            )}

            {entry.reframes.length > 0 && (
              <ul className="mt-4 space-y-3">
                {entry.reframes.map((reframe) => (
                  <li key={reframe.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                        {getLens(reframe.lens).name}
                      </p>
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        onClick={() => void removeReframe(reframe.id)}
                        aria-label={`Remove ${getLens(reframe.lens).name} reframe`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed">{reframe.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <aside className="space-y-4">
          <Section title="Entry details">
            {entry.assignmentId && (
              <div className="mb-3 rounded-lg border p-3" style={{ borderColor: 'var(--border-strong)' }}>
                <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                  Assignment reflection
                </p>
                <p className="mt-1 text-[11px] leading-relaxed muted">
                  This entry belongs to a course assignment. Submit it from the assignment page when it is ready.
                </p>
                <Link to={`/assignments/${entry.assignmentId}`} className="btn btn-outline btn-sm mt-2">
                  Submit to assignment
                </Link>
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="entry-date">Date</label>
                <input
                  id="entry-date"
                  type="date"
                  className="input"
                  value={form.date}
                  max={isoDate()}
                  onChange={(event) => patch({ date: event.target.value || isoDate() })}
                />
              </div>
              <div>
                <label className="label" htmlFor="entry-lens">Philosophical lens</label>
                <select
                  id="entry-lens"
                  className="select"
                  value={form.lens}
                  onChange={(event) => changeLens(event.target.value as LensId)}
                >
                  {LENSES.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </div>

              <fieldset>
                <legend className="label">Mood</legend>
                <div className="flex flex-wrap gap-1.5">
                  {MOODS.map((mood) => {
                    const active = form.mood === mood.id;
                    return (
                      <button
                        key={mood.id}
                        type="button"
                        className={`chip ${active ? 'chip-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => patch({ mood: mood.id })}
                      >
                        <span aria-hidden="true" style={{ color: mood.color }}>{mood.glyph}</span>
                        {mood.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="label">Tags</legend>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...TAG_SUGGESTIONS.slice(0, 10), ...form.tags])).map((tag) => {
                    const active = form.tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`chip ${active ? 'chip-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  <label className="sr-only" htmlFor="tag-input">Add a custom tag</label>
                  <input
                    id="tag-input"
                    className="input"
                    value={tagDraft}
                    placeholder="Add your own tag"
                    onChange={(event) => setTagDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addTag();
                      }
                    }}
                  />
                  <button type="button" className="btn btn-outline btn-sm" onClick={addTag}>
                    Add
                  </button>
                </div>
              </fieldset>

              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-[var(--lantern)]"
                    checked={form.shared}
                    disabled={shareBusy}
                    onChange={(event) => {
                      const next = event.target.checked;
                      if (!next) {
                        patch({ shared: false });
                        setShareError(null);
                        return;
                      }
                      setShareBusy(true);
                      setShareError(null);
                      void scanSharedEntry(`${form.title}\n${form.body}\n${form.review}`)
                        .then((scan) => {
                          const refusal = sharingRefusal(scan);
                          if (refusal) {
                            setShareError(refusal);
                            patch({ shared: false });
                            return;
                          }
                          patch({ shared: true });
                        })
                        .catch(() => {
                          setShareError(
                            'Sharing could not be checked with the department server. The entry stays private; try again when you are online.',
                          );
                          patch({ shared: false });
                        })
                        .finally(() => setShareBusy(false));
                    }}
                  />
                  <span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <Share2 size={12} /> Share with adviser
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-relaxed muted">
                      {adviser
                        ? `${adviser.name} can read this entry. You can withdraw sharing at any time.`
                        : 'Your adviser will be able to read this entry.'}
                    </span>
                  </span>
                </label>
                {shareBusy && (
                  <p className="mt-2 text-[10px] muted" role="status">
                    Checking this entry with the department filter…
                  </p>
                )}
                {shareError && (
                  <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#E0A97B' }} role="alert">
                    {shareError}
                  </p>
                )}
                {form.shared && (
                  <p className="mt-2 text-[10px] muted">Currently shared · updated {formatDateTime(entry.updatedAt)}</p>
                )}
              </div>
            </div>
          </Section>

          <Section
            title="A gentle reflection"
            description={AI_TONE_NOTE}
            action={<span className="badge">{settings.aiProvider === 'local' ? 'On-device' : 'Offline'}</span>}
          >
            {distress ? (
              <Callout tone="support" title={SUPPORT_NOTE.title}>
                <p>{SUPPORT_NOTE.body}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {COUNSELING_DETAILS.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="mt-2 text-[10px] leading-relaxed muted">{SUPPORT_NOTE.footer}</p>
              </Callout>
            ) : !settings.aiEnabled ? (
              <div className="space-y-2">
                <p className="text-xs leading-relaxed muted">
                  Reflection notes are turned off. Your entry and lens prompts still work exactly as before.
                </p>
                <Link to="/settings" className="btn btn-outline btn-sm">Enable in Settings</Link>
              </div>
            ) : (
              <>
                {entry.aiNote ? (
                  <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-[10px] uppercase tracking-wide muted">{entry.aiNote.provider}</p>
                    <p className="mt-1 text-xs leading-relaxed">{entry.aiNote.text}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => void generateNote()} disabled={aiBusy}>
                        {aiBusy ? <InlineSpinner label="Generating" /> : <RefreshCw size={12} />}
                        Again
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        onClick={() => void db.entries.update(form.id, { aiNote: undefined })}
                      >
                        Remove note
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed muted">
                    A short note that notices one detail and asks one gentle question. No diagnosis, no advice.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-3 w-full"
                  onClick={() => void generateNote()}
                  disabled={aiBusy || !form.body.trim()}
                >
                  {aiBusy ? <InlineSpinner label="Generating reflection" /> : <Sparkles size={13} />}
                  {aiBusy ? 'Composing…' : entry.aiNote ? 'Write a new note' : 'Offer a gentle reflection'}
                </button>
                {!aiAvailable && settings.aiProvider === 'local' && (
                  <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#E0A97B' }}>
                    The on-device model is still downloading. Notes will fall back to offline templates until it
                    is ready.
                  </p>
                )}
              </>
            )}
            {aiError && (
              <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#E0A97B' }} role="alert">
                {aiError}
              </p>
            )}
          </Section>
        </aside>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmDelete(false)} aria-hidden="true" />
          <div className="relative card max-w-sm p-5" role="dialog" aria-modal="true" aria-labelledby="delete-heading">
            <h2 id="delete-heading" className="font-display text-lg">Delete this reflection?</h2>
            <p className="mt-2 text-xs leading-relaxed muted">
              “{form.title || 'Untitled reflection'}” from {formatDate(form.date)} will be removed from this
              device. This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void deleteEntry()}>
                Delete entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
