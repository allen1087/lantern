import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CalendarRange, Sparkles } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { LockGate } from '../components/LockGate';
import { BarChart, MoodTrend } from '../components/Charts';
import { Callout, EmptyState, InlineSpinner, Section } from '../components/ui';
import { LENSES, MOOD_MAP, getLens } from '../data/lenses';
import { getProvider } from '../lib/ai';
import type { Entry, LensId } from '../types/models';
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

export default function Weekly() {
  return (
    <LockGate>
      <WeeklyInner />
    </LockGate>
  );
}

function WeeklyInner() {
  const { user, settings, streak } = useApp();
  const [reframeLens, setReframeLens] = useState<LensId>(settings.defaultLens);
  const [themes, setThemes] = useState<string[]>([]);
  const [themeProvider, setThemeProvider] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [reframing, setReframing] = useState(false);
  const [weekNote, setWeekNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const today = isoDate();
  const week = useMemo(() => lastNDays(7, today), [today]);

  const entries = useLiveQuery(
    async () => {
      if (!user) return [] as Entry[];
      const rows = await db.entries.where('studentId').equals(user.id).toArray();
      return rows.sort((a, b) => a.date.localeCompare(b.date));
    },
    [user?.id],
    null as Entry[] | null,
  );

  const weekEntries = useMemo(
    () => (entries ?? []).filter((entry) => week.includes(entry.date)),
    [entries, week.join(',')],
  );

  const tagCounts = sortedEntries(groupCount(weekEntries.flatMap((entry) => entry.tags), (tag) => tag)).slice(0, 6);
  const lensCounts = sortedEntries(groupCount(weekEntries, (entry) => getLens(entry.lens).name));
  const moodCounts = sortedEntries(groupCount(weekEntries, (entry) => entry.mood));
  const moodPoints = week
    .map((day) => {
      const entry = weekEntries.find((item) => item.date === day);
      return entry ? { date: day, label: weekdayShort(day), mood: entry.mood } : null;
    })
    .filter((point): point is { date: string; label: string; mood: Entry['mood'] } => Boolean(point));

  const dominantMood = moodCounts[0]?.[0] as keyof typeof MOOD_MAP | undefined;
  const dominantLens = weekEntries.length
    ? getLens(
        sortedEntries(groupCount(weekEntries, (entry) => entry.lens))[0]?.[0] as LensId,
      )
    : getLens(settings.defaultLens);

  const detectThemes = async () => {
    if (weekEntries.length === 0) return;
    setDetecting(true);
    setError(null);
    try {
      const provider = getProvider(settings.aiEnabled ? settings.aiProvider : 'rule');
      const text = weekEntries
        .map((entry) => `${entry.title}. ${entry.body} ${entry.eveningReview}`)
        .join('\n');
      const result = await provider.detectThemes(
        text,
        weekEntries.flatMap((entry) => entry.tags),
      );
      setThemes(result.themes);
      setThemeProvider(result.provider);
    } catch {
      setError('Themes could not be detected right now. Try again, or keep the tags you already wrote.');
    } finally {
      setDetecting(false);
    }
  };

  const buildReframe = async () => {
    setReframing(true);
    setError(null);
    try {
      const lens = getLens(reframeLens);
      const themeText = themes.length > 0 ? themes.join(', ') : tagCounts.map(([tag]) => tag).join(', ');
      const moodLabel = dominantMood ? MOOD_MAP[dominantMood].label.toLowerCase() : 'mixed';
      const base = `This week held ${weekEntries.length} ${pluralize(weekEntries.length, 'reflection')}, with a prevailing mood of ${moodLabel}${
        themeText ? ` and recurring themes of ${themeText}` : ''
      }.`;
      const practice = `${lens.name} would read that pattern through ${lens.practice.toLowerCase()}`;
      const question = lens.prompts[(weekEntries.length + new Date().getDate()) % lens.prompts.length];
      const text = `${base} ${practice} — not as a verdict on the week, but as a way of noticing what it was training in you. A question to carry forward: ${question.text}`;
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      setWeekNote(text);
    } finally {
      setReframing(false);
    }
  };

  if (entries === null) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading weekly summary">
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Weekly summary</p>
          <h1 className="font-display text-[1.7rem] leading-tight sm:text-3xl">Seven days, held lightly</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed muted">
            {formatDate(week[0], { year: undefined })} – {formatDate(week[6])} · themes, moods, and one lens-based
            reframe. No score, no guilt for the gaps.
          </p>
        </div>
        <Link to="/journal" className="btn btn-outline">
          <CalendarRange size={15} />
          Back to journal
        </Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: 'Reflections', value: weekEntries.length, hint: `of 7 days` },
          { label: 'Gentle streak', value: streak, hint: pluralize(streak, 'day') },
          {
            label: 'Prevailing mood',
            value: dominantMood ? MOOD_MAP[dominantMood].label : '—',
            hint: dominantMood ? 'Most frequent this week' : 'Not enough entries yet',
          },
          {
            label: 'Main lens',
            value: weekEntries.length ? dominantLens.name : '—',
            hint: dominantLens.tagline,
          },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-[10px] uppercase tracking-wide muted">{stat.label}</p>
            <p className="mt-1 font-display text-xl leading-tight">{stat.value}</p>
            <p className="mt-1 text-[10px] leading-relaxed muted">{stat.hint}</p>
          </div>
        ))}
      </div>

      {weekEntries.length === 0 ? (
        <EmptyState
          icon={<CalendarRange size={24} />}
          title="A quiet week"
          description="There are no reflections in the last seven days. Nothing needs to be made up — begin again with a single sentence when you are ready."
          action={<Link to="/journal/new" className="btn btn-primary btn-sm">Write today’s entry</Link>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-6">
            <Section title="Themes and moods" description="Drawn only from entries in this seven-day window.">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="eyebrow mb-2">Tags you reached for</p>
                  {tagCounts.length > 0 ? (
                    <BarChart
                      data={tagCounts.map(([label, value]) => ({ label, value }))}
                      ariaLabel="Recurring tags this week"
                    />
                  ) : (
                    <p className="text-xs muted">No tags on this week’s entries.</p>
                  )}
                </div>
                <div>
                  <p className="eyebrow mb-2">Mood through the week</p>
                  <MoodTrend points={moodPoints} />
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {moodCounts.map(([mood, count]) => (
                      <li key={mood} className="badge">
                        {MOOD_MAP[mood as keyof typeof MOOD_MAP]?.label ?? mood} × {count}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="eyebrow">Lens use</p>
                  <span className="text-[10px] muted">{lensCounts.reduce((sum, [, count]) => sum + count, 0)} tagged entries</span>
                </div>
                <div className="mt-2">
                  <BarChart
                    data={lensCounts.map(([label, value]) => ({ label, value }))}
                    ariaLabel="Lenses used this week"
                  />
                </div>
              </div>
            </Section>

            <Section title="Reframe the week" description="The same seven days, read through another tradition.">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="label" htmlFor="weekly-lens">Lens</label>
                  <select
                    id="weekly-lens"
                    className="select"
                    value={reframeLens}
                    onChange={(event) => setReframeLens(event.target.value as LensId)}
                  >
                    {LENSES.map((lens) => (
                      <option key={lens.id} value={lens.id}>{lens.name}</option>
                    ))}
                  </select>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => void buildReframe()} disabled={reframing}>
                  {reframing ? <InlineSpinner label="Composing reframe" /> : <Sparkles size={14} />}
                  {reframing ? 'Composing…' : 'Reframe my week'}
                </button>
              </div>
              {weekNote && (
                <div className="mt-4 rounded-xl border p-4" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}>
                  <p className="eyebrow mb-2">{getLens(reframeLens).name} · reframe</p>
                  <p className="text-sm leading-relaxed">{weekNote}</p>
                  <p className="mt-2 text-[10px] leading-relaxed muted">
                    {getLens(reframeLens).summary}
                  </p>
                </div>
              )}
              <p className="mt-3 text-[10px] leading-relaxed muted">
                Reframes are composed on this device from your own words. They are invitations to look again, not
                assessments.
              </p>
            </Section>

            <Section title="This week’s entries">
              <ul className="divide-hairline">
                {weekEntries.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link to={`/journal/${entry.id}`} className="text-sm font-semibold leading-snug">
                        {entry.title || 'Untitled reflection'}
                      </Link>
                      <p className="mt-0.5 text-[11px] muted">
                        {formatDate(entry.date, { year: undefined })} · {getLens(entry.lens).name} ·{' '}
                        {MOOD_MAP[entry.mood]?.label}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed muted">{truncate(entry.body, 120)}</p>
                    </div>
                    <ArrowRight size={14} className="mt-1 shrink-0 muted" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="space-y-6">
            <Section
              title="Recurring themes"
              description="Detected on this device from the week’s writing."
              action={<span className="badge badge-gold">On-device</span>}
            >
              {themes.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {themes.map((theme) => (
                    <li key={theme} className="chip chip-active cursor-default">{theme}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed muted">
                  Let LANTERN read across the week and name the themes it notices. Nothing leaves this browser.
                </p>
              )}
              <button
                type="button"
                className="btn btn-outline btn-sm mt-3"
                onClick={() => void detectThemes()}
                disabled={detecting}
              >
                {detecting ? <InlineSpinner label="Detecting themes" /> : <Sparkles size={13} />}
                {detecting ? 'Reading…' : themes.length ? 'Detect again' : 'Detect themes'}
              </button>
              {themeProvider && <p className="mt-2 text-[10px] muted">via {themeProvider}</p>}
              {error && (
                <p className="mt-2 text-[10px]" style={{ color: '#E0A97B' }} role="alert">{error}</p>
              )}
            </Section>

            <Callout tone="gold" title="A note on practice">
              {weekEntries.length < 3
                ? 'A short week is still a week. Two honest entries can tell you more than seven hurried ones.'
                : `${weekEntries.length} entries is a real body of reflection. Read one from earlier in the week and notice how the question changed.`}
            </Callout>

            <Callout tone="support" title="If the week felt heavy">
              Philosophy can help you think, but it is not a substitute for care. The MSU-IIT Guidance and
              Counseling Center is available through the Office of Student Affairs, and your adviser can help you
              arrange a confidential conversation.
            </Callout>
          </div>
        </div>
      )}
    </div>
  );
}
