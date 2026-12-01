import { useEffect, useId, useState, type ReactNode } from 'react';
import { Check, Copy, Loader2, X } from 'lucide-react';
import { initials } from '../lib/utils';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-[1.7rem] leading-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  description,
  action,
  children,
  className = '',
  id,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  return (
    <section className={`card min-w-0 p-5 sm:p-6 ${className}`} id={id} aria-labelledby={title ? headingId : undefined}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 id={headingId} className="font-display text-lg sm:text-xl">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-xs leading-relaxed muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        borderColor: 'var(--border-strong)',
        background:
          'linear-gradient(135deg, color-mix(in srgb, var(--lantern) 26%, var(--surface-2)), var(--surface-2))',
        color: 'var(--text)',
      }}
    >
      {initials(name)}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center" style={{ borderColor: 'var(--border)' }}>
      {icon && <div className="muted">{icon}</div>}
      <h3 className="font-display text-base">{title}</h3>
      {description && <p className="max-w-sm text-xs leading-relaxed muted">{description}</p>}
      {action}
    </div>
  );
}

export function LoadingBlock({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-live="polite" aria-label={label}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton h-16 w-full" />
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function InlineSpinner({ label = 'Working' }: { label?: string }) {
  return <Loader2 size={15} className="animate-spin" aria-label={label} />;
}

export function Callout({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: 'info' | 'support' | 'warning' | 'gold';
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const palette: Record<string, { border: string; bg: string; icon: string }> = {
    info: { border: 'var(--border)', bg: 'color-mix(in srgb, var(--surface-2) 60%, transparent)', icon: 'ℹ' },
    support: {
      border: 'color-mix(in srgb, #59A67A 55%, transparent)',
      bg: 'color-mix(in srgb, #59A67A 12%, transparent)',
      icon: '♡',
    },
    warning: {
      border: 'color-mix(in srgb, #E0A97B 55%, transparent)',
      bg: 'color-mix(in srgb, #E0A97B 12%, transparent)',
      icon: '!',
    },
    gold: {
      border: 'color-mix(in srgb, var(--gold) 55%, transparent)',
      bg: 'color-mix(in srgb, var(--gold) 10%, transparent)',
      icon: '✦',
    },
  };
  const colors = palette[tone];
  return (
    <div className="rounded-xl border p-4" style={{ borderColor: colors.border, backgroundColor: colors.bg }}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 text-sm" style={{ color: 'var(--gold-soft)' }}>
          {colors.icon}
        </span>
        <div className="flex-1 text-sm leading-relaxed">
          {title && <p className="mb-1 font-semibold">{title}</p>}
          <div className="text-[0.82rem] leading-relaxed">{children}</div>
          {action && <div className="mt-3">{action}</div>}
        </div>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass-panel modal-panel relative z-10 max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl p-5 sm:rounded-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-lg">
              {title}
            </h2>
            {description && <p className="mt-1 text-xs leading-relaxed muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-quiet btn-sm" aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-3">{children}</div>
        {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } catch {
        /* clipboard unavailable */
      }
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={() => void copy()} aria-label={label}>
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? 'Copied' : label}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border p-0.5"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--input)' }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: active ? 'color-mix(in srgb, var(--lantern) 24%, transparent)' : 'transparent',
              color: active ? 'var(--text)' : 'var(--muted)',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function TagList({ tags, max = 5 }: { tags: string[]; max?: number }) {
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tags.slice(0, max).map((tag) => (
        <li
          key={tag}
          className="rounded-full border px-2 py-0.5 text-[11px]"
          style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
        >
          {tag}
        </li>
      ))}
      {tags.length > max && <li className="px-1 text-[11px] muted">+{tags.length - max}</li>}
    </ul>
  );
}

export function Pager({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-2" aria-label="Pagination">
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page <= 1}
      >
        Previous
      </button>
      <span className="text-xs muted" aria-live="polite">
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => onChange(Math.min(pageCount, page + 1))}
        disabled={page >= pageCount}
      >
        Next
      </button>
    </nav>
  );
}
