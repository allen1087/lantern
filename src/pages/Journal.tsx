import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Flame,
  Lock,
  PenLine,
  Plus,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { LockGate } from '../components/LockGate';
import { EmptyState, Section } from '../components/ui';
import { Lantern } from '../components/Lantern';
import { LENSES, MOOD_MAP, getLens } from '../data/lenses';
import type { Entry, LensId } from '../types/models';
import { downloadJournalMarkdown, downloadJournalPdf } from '../lib/export';
import { formatDate, isoDate, pluralize, truncate } from '../lib/utils';
import { scanSharedEntry, sharingRefusal } from '../lib/moderation';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Journal() {
  return (
    <LockGate>
      <JournalInner />
    </LockGate>
  );
}

function JournalInner() {
  const { user, settings, streak, lockJournal } = useApp();
  const [params] = useSearchParams();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [lensFilter, setLensFilter] = useState<'all' | LensId>(() => {
    const param = params.get('lens');
    return LENSES.some((lens) => lens.id === param) ? (param as LensId) : 'all';
  });
  const [exporting, setExporting] = useState<'md' | 'pdf' | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const entries = useLiveQuery(
    async () => {
      if (!user) return [] as Entry[];
      const rows = await db.entries.where('studentId').equals(user.id).toArray();
      return rows.sort((a, b) => b.date.localeCompare(a.date));
    },
    [user?.id],
    null as Entry[] | null,
  );

  const today = isoDate();
  const allEntries = entries ?? [];

  const entriesByDate = useMemo(() => {
    const map: Record<string, Entry> = {};
    for (const entry of allEntries) {
      if (!map[entry.date] || map[entry.date].updatedAt < entry.updatedAt) map[entry.date] = entry;
    }
    return map;
  }, [allEntries]);

  const filtered = lensFilter === 'all' ? allEntries : allEntries.filter((entry) => entry.lens === lensFilter);

  const firstWeekday = new Date(month.year, month.month, 1).getDay();
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      return `${month.year}-${`${month.month + 1}`.padStart(2, '0')}-${`${day}`.padStart(2, '0')}`;
    }),
  ];

  const shiftMonth = (delta: number) => {
    setMonth((current) => {
      const date = new Date(current.year, current.month + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  };

  const toggleShare = async (entry: Entry) => {
    setShareError(null);
    if (entry.sharedWithAdviser) {
      await db.entries.update(entry.id, {
        sharedWithAdviser: false,
        updatedAt: new Date().toISOString(),
      });
      return;
    }
    setSharingId(entry.id);
    try {
      const scan = await scanSharedEntry(`${entry.title}\n${entry.body}\n${entry.eveningReview}`);
      const refusal = sharingRefusal(scan);
      if (refusal) {
        setShareError(refusal);
        return;
      }
      await db.entries.update(entry.id, {
        sharedWithAdviser: true,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      setShareError(
        'Sharing could not be checked with the department server. The entry stays private; try again when you are online.',
      );
    } finally {
      setSharingId(null);
    }
  };

  const exportJournal = async (format: 'md' | 'pdf') => {
    if (!user) return;
    setExporting(format);
    await new Promise((resolve) => window.setTimeout(resolve, 120));
    if (format === 'md') downloadJournalMarkdown(allEntries, user);
    else await downloadJournalPdf(allEntries, user);
    setExporting(null);
  };

  if (entries === null) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading journal">
        <div className="skeleton h-28 w-full" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  const newEntryHref = `/journal/new?lens=${lensFilter === 'all' ? settings.defaultLens : lensFilter}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Reflection journal</p>
          <h1 className="font-display text-[1.7rem] leading-tight sm:text-3xl">My philosophical journal</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed muted">
            Private by default. Choose a lens, write what is actually happening, and let a tradition ask its
            question — without turning the day into a verdict.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/journal/week" className="btn btn-outline">
            <CalendarDays size={15} />
            Weekly summary
          </Link>
          <Link to={newEntryHref} className="btn btn-primary">
            <PenLine size={15} />
            New reflection
          </Link>
        </div>
      </header>

      {shareError && (
        <p className="rounded-lg border p-3 text-xs leading-relaxed" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
          {shareError}
        </p>
      )}

      <section className="card overflow-hidden">
        <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-6">
          <div className="flex justify-center">
            <Lantern streak={streak} size={78} reduceGlow={settings.reduceGlow} />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] muted">Lantern glow</p>
            <p className="mt-1 font-display text-xl">
              {streak} {pluralize(streak, 'day')} of reflection
            </p>
            <p className="mt-1 text-xs leading-relaxed muted">
              {streak === 0
                ? 'No streak to protect here. Write when it helps.'
                : 'The glow brightens with the habit. Missing a day dims it; it never scolds you.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-col">
            <span className="badge badge-gold">
              <Flame size={11} /> {allEntries.length} entries
            </span>
            <span className="badge">{allEntries.filter((entry) => entry.sharedWithAdviser).length} shared</span>
            {settings.pinHash && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={lockJournal}>
                <Lock size={13} />
                Lock journal
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter entries by lens">
            <button
              type="button"
              className={`chip ${lensFilter === 'all' ? 'chip-active' : ''}`}
              onClick={() => setLensFilter('all')}
              aria-pressed={lensFilter === 'all'}
            >
              All lenses
            </button>
            {LENSES.map((lens) => (
              <button
                key={lens.id}
                type="button"
                className={`chip ${lensFilter === lens.id ? 'chip-active' : ''}`}
                onClick={() => setLensFilter(lens.id)}
                aria-pressed={lensFilter === lens.id}
              >
                {lens.name}
              </button>
            ))}
          </div>

          <Section
            title={lensFilter === 'all' ? 'Entries' : `${getLens(lensFilter).name} entries`}
            description={`${filtered.length} ${pluralize(filtered.length, 'entry', 'entries')} · newest first`}
            action={<Link to={newEntryHref} className="btn btn-quiet btn-sm"><Plus size={13} /> Add</Link>}
          >
            {filtered.length === 0 ? (
              <EmptyState
                icon={<PenLine size={22} />}
                title={lensFilter === 'all' ? 'Nothing written yet' : `No ${getLens(lensFilter).name} entries yet`}
                description="An entry can be three sentences. Start with what is actually on your mind, then choose the lens that helps you see it."
                action={<Link to={newEntryHref} className="btn btn-primary btn-sm">Begin a reflection</Link>}
              />
            ) : (
              <ul className="space-y-3">
                {filtered.map((entry) => {
                  const lens = getLens(entry.lens);
                  const mood = MOOD_MAP[entry.mood];
                  const assign = entry.assignmentId;
                  return (
                    <li key={entry.id}>
                      <article
                        className="rounded-xl border p-4 transition-colors"
                        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--input)' }}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                            {formatDate(entry.date, { year: undefined })}
                          </span>
                          <span className="text-[10px] muted">{lens.name}</span>
                          <span className="text-[10px] muted" aria-label={`Mood: ${mood?.label}`}>
                            {mood?.glyph} {mood?.label}
                          </span>
                          {assign && <span className="badge badge-gold">Assignment</span>}
                          <span className="badge ml-auto">
                            {entry.sharedWithAdviser ? (
                              <>
                                <Share2 size={10} /> Shared
                              </>
                            ) : (
                              <>
                                <Lock size={10} /> Private
                              </>
                            )}
                          </span>
                        </div>
                        <Link to={`/journal/${entry.id}`} className="mt-2 block">
                          <h3 className="font-display text-base leading-snug">
                            {entry.title || 'Untitled reflection'}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed muted">{truncate(entry.body, 180)}</p>
                        </Link>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {entry.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border px-2 py-0.5 text-[10px]"
                              style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                            >
                              {tag}
                            </span>
                          ))}
                          <div className="ml-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              className="btn btn-quiet btn-sm"
                              onClick={() => void toggleShare(entry)}
                              disabled={sharingId === entry.id}
                              aria-label={
                                entry.sharedWithAdviser
                                  ? 'Stop sharing this entry with my adviser'
                                  : 'Share this entry with my adviser'
                              }
                            >
                              <Share2 size={12} />
                              {sharingId === entry.id ? 'Checking…' : entry.sharedWithAdviser ? 'Make private' : 'Share'}
                            </button>
                            <Link to={`/journal/${entry.id}`} className="btn btn-outline btn-sm">
                              Open
                            </Link>
                          </div>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <Section
            title={`${MONTH_NAMES[month.month]} ${month.year}`}
            description="Days with a reflection are marked in lantern light."
            action={
              <div className="flex gap-1">
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    const now = new Date();
                    setMonth({ year: now.getFullYear(), month: now.getMonth() });
                  }}
                >
                  Today
                </button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
                  <ChevronRight size={15} />
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((day, index) => (
                <span key={`${day}-${index}`} className="pb-1 text-[9px] uppercase muted" aria-hidden="true">
                  {day}
                </span>
              ))}
              {cells.map((day, index) => {
                if (!day) return <span key={`empty-${index}`} aria-hidden="true" />;
                const entry = entriesByDate[day];
                const isToday = day === today;
                const dayNumber = Number(day.slice(-2));
                if (entry) {
                  return (
                    <Link
                      key={day}
                      to={`/journal/${entry.id}`}
                      className="relative flex aspect-square flex-col items-center justify-center rounded-lg border text-[11px] font-medium transition-transform hover:-translate-y-px"
                      style={{
                        borderColor: isToday ? 'var(--gold)' : 'var(--border)',
                        backgroundColor: 'color-mix(in srgb, var(--lantern) 22%, transparent)',
                      }}
                      aria-label={`${formatDate(day)} — ${entry.title || 'reflection'}`}
                    >
                      {dayNumber}
                      <span
                        aria-hidden="true"
                        className="mt-0.5 h-1 w-1 rounded-full"
                        style={{ backgroundColor: 'var(--lantern-light)' }}
                      />
                    </Link>
                  );
                }
                return (
                  <Link
                    key={day}
                    to={`/journal/new?date=${day}&lens=${settings.defaultLens}`}
                    className="flex aspect-square items-center justify-center rounded-lg border text-[11px] transition-colors hover:border-[var(--border-strong)]"
                    style={{ borderColor: isToday ? 'var(--gold)' : 'transparent', color: 'var(--muted)' }}
                    aria-label={`Write a reflection for ${formatDate(day)}`}
                  >
                    {dayNumber}
                  </Link>
                );
              })}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed muted">
              Tap any day to write or revisit. Empty days are not failures.
            </p>
          </Section>

          <Section title="Take it with you" description="Exports include every lens, prompt, and reflection note.">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void exportJournal('pdf')} disabled={exporting !== null || allEntries.length === 0}>
                <FileText size={13} />
                {exporting === 'pdf' ? 'Preparing PDF…' : 'Export PDF'}
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void exportJournal('md')} disabled={exporting !== null || allEntries.length === 0}>
                <Download size={13} />
                {exporting === 'md' ? 'Preparing…' : 'Export Markdown'}
              </button>
            </div>
            <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed muted">
              <Sparkles size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
              {settings.pinHash
                ? 'Exports are available while the journal is unlocked in this session.'
                : 'Add a PIN in Settings to keep the journal closed when you step away.'}
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
