import { MOOD_MAP } from '../data/lenses';
import type { MoodId } from '../types/models';

export function BarChart({
  data,
  unit = '',
  ariaLabel,
  max,
}: {
  data: { label: string; value: number; color?: string }[];
  unit?: string;
  ariaLabel: string;
  max?: number;
}) {
  const peak = max ?? Math.max(1, ...data.map((item) => item.value));
  if (data.length === 0) return null;
  return (
    <div role="img" aria-label={ariaLabel} className="space-y-2.5">
      {data.map((item) => (
        <div key={item.label} className="grid grid-cols-[minmax(0,7.5rem)_1fr_2.5rem] items-center gap-2 sm:grid-cols-[minmax(0,10rem)_1fr_2.5rem]">
          <span className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>
            {item.label}
          </span>
          <span className="h-2.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-2)' }}>
            <span
              className="block h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${Math.max(4, (item.value / peak) * 100)}%`,
                backgroundColor: item.color ?? 'var(--lantern)',
              }}
            />
          </span>
          <span className="text-right text-[11px] font-semibold tabular-nums">
            {item.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

const MOOD_SCORE: Record<MoodId, number> = {
  grateful: 5,
  hopeful: 4.4,
  grounded: 4.2,
  peaceful: 4.1,
  uncertain: 3,
  weary: 2.3,
  anxious: 2,
  frustrated: 1.6,
};

export function MoodTrend({
  points,
  ariaLabel = 'Mood trend across recent reflections',
}: {
  points: { date: string; label: string; mood: MoodId }[];
  ariaLabel?: string;
}) {
  if (points.length === 0) return null;
  const width = 320;
  const height = 96;
  const padX = 12;
  const padY = 12;
  const stepX = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;
  const coords = points.map((point, index) => {
    const score = MOOD_SCORE[point.mood] ?? 3;
    const x = padX + index * stepX;
    const y = padY + ((5 - score) / 4) * (height - padY * 2);
    return { ...point, x, y, score };
  });
  const path = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');

  return (
    <div className="w-full" role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full" preserveAspectRatio="none">
        {[0, 1, 2, 3].map((line) => (
          <line
            key={line}
            x1={padX}
            x2={width - padX}
            y1={padY + (line / 3) * (height - padY * 2)}
            y2={padY + (line / 3) * (height - padY * 2)}
            stroke="var(--border)"
            strokeWidth="0.6"
            strokeDasharray="2 4"
          />
        ))}
        <path d={path} fill="none" stroke="var(--lantern)" strokeWidth="2" strokeLinecap="round" />
        {coords.map((point) => (
          <g key={point.date}>
            <circle cx={point.x} cy={point.y} r="3.4" fill="var(--lantern-light)" stroke="var(--surface)" strokeWidth="1.4" />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between gap-1">
        {coords.map((point) => (
          <span key={point.date} className="flex-1 text-center text-[9px] leading-tight muted">
            {point.label}
          </span>
        ))}
      </div>
      <p className="sr-only">
        {points
          .map((point) => `${point.label}: ${MOOD_MAP[point.mood]?.label ?? point.mood}`)
          .join('. ')}
      </p>
    </div>
  );
}

export function StreakDots({
  days,
  entriesByDate,
  today,
}: {
  days: string[];
  entriesByDate: Record<string, boolean>;
  today: string;
}) {
  return (
    <div className="flex items-end gap-1.5" role="img" aria-label="Reflection days over the past week">
      {days.map((day) => {
        const active = entriesByDate[day];
        const isToday = day === today;
        return (
          <div key={day} className="flex flex-1 flex-col items-center gap-1.5">
            <span
              className="w-full rounded-md border transition-colors"
              style={{
                height: active ? 34 : 18,
                backgroundColor: active
                  ? 'color-mix(in srgb, var(--lantern) 55%, transparent)'
                  : 'var(--surface-2)',
                borderColor: isToday ? 'var(--gold)' : 'var(--border)',
              }}
              title={`${day}${active ? ' — reflection written' : ''}`}
            />
            <span className="text-[9px] uppercase muted">{new Date(`${day}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'narrow' })}</span>
          </div>
        );
      })}
    </div>
  );
}

export function DonutStat({
  value,
  total,
  label,
  caption,
}: {
  value: number;
  total: number;
  label: string;
  caption?: string;
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 64 64" className="h-16 w-16" role="img" aria-label={`${label}: ${pct}%`}>
        <circle cx="32" cy="32" r={radius} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="var(--lantern)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * circumference} ${circumference}`}
          transform="rotate(-90 32 32)"
        />
        <text x="32" y="36" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">
          {pct}%
        </text>
      </svg>
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {caption && <p className="text-xs muted">{caption}</p>}
      </div>
    </div>
  );
}
