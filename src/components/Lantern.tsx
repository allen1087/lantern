import { useId, type CSSProperties } from 'react';
import { clamp } from '../lib/utils';

interface LanternProps {
  /** Reflection streak in days; brightens the glow. */
  streak?: number;
  size?: number;
  className?: string;
  /** Disable the animated halo (e.g. reduced motion preferences). */
  still?: boolean;
  reduceGlow?: boolean;
  label?: string;
  /** Render as decoration inside a labelled control. */
  decorative?: boolean;
}

/** Flame centre in the SVG's user units. Everything aligns to this point. */
const FLAME = { x: 100, y: 168 };

export function Lantern({
  streak = 0,
  size = 160,
  className = '',
  still = false,
  reduceGlow = false,
  label,
  decorative = false,
}: LanternProps) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const intensity = reduceGlow ? 0.3 : clamp(0.35 + streak * 0.06, 0.35, 1);
  const simplified = size < 48;
  const animate = !still && !reduceGlow;

  const style = {
    width: size,
    height: size * 1.3,
    '--glow': intensity,
  } as CSSProperties;

  return (
    <svg
      viewBox="0 0 200 260"
      width={size}
      height={size * 1.3}
      role={decorative ? 'presentation' : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : (label ?? 'A lantern glowing softly')}
      className={`lantern ${simplified ? 'lantern-simplified' : ''} ${animate ? '' : 'lantern-still'} ${className}`}
      style={style}
    >
      <defs>
        <radialGradient
          id={`outerGlow-${id}`}
          gradientUnits="userSpaceOnUse"
          cx={FLAME.x}
          cy={FLAME.y}
          r="96"
        >
          <stop offset="0%" stopColor="#FFE7A8" stopOpacity="0.85" />
          <stop offset="28%" stopColor="#F5B942" stopOpacity="0.5" />
          <stop offset="55%" stopColor="#E08A1E" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#E08A1E" stopOpacity="0" />
        </radialGradient>
        <radialGradient
          id={`innerGlow-${id}`}
          gradientUnits="userSpaceOnUse"
          cx={FLAME.x}
          cy={FLAME.y}
          r="58"
        >
          <stop offset="0%" stopColor="#FFF8E6" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#FFD782" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#F5B942" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`gold-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E3C55F" />
          <stop offset="55%" stopColor="#C9A227" />
          <stop offset="100%" stopColor="#9C7C18" />
        </linearGradient>
        <linearGradient id={`glass-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF6DF" stopOpacity="0.82" />
          <stop offset="45%" stopColor="#FFE3A8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#F0B25A" stopOpacity="0.62" />
        </linearGradient>
        <linearGradient id={`flame-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#FFE7A8" />
          <stop offset="100%" stopColor="#F5B942" />
        </linearGradient>
      </defs>

      {/* (a) outer radial glow, centred on the flame */}
      <g className="lantern-glow" aria-hidden="true">
        <circle cx={FLAME.x} cy={FLAME.y} r="96" fill={`url(#outerGlow-${id})`} />
        <circle cx={FLAME.x} cy={FLAME.y} r="58" fill={`url(#innerGlow-${id})`} />
      </g>

      {/* (b) light rays, omitted in the small logo/favicon variant */}
      {!simplified && (
        <g className="lantern-rays" aria-hidden="true" stroke="#F5B942" strokeLinecap="round">
          {[
            { x1: 100, y1: 44, x2: 100, y2: 26, width: 2.4, opacity: 0.5 },
            { x1: 149, y1: 66, x2: 162, y2: 56, width: 2, opacity: 0.4 },
            { x1: 167, y1: 112, x2: 184, y2: 108, width: 1.8, opacity: 0.35 },
            { x1: 51, y1: 66, x2: 38, y2: 56, width: 2, opacity: 0.4 },
            { x1: 33, y1: 112, x2: 16, y2: 108, width: 1.8, opacity: 0.35 },
          ].map((ray, index) => (
            <line key={index} {...ray} strokeWidth={ray.width} opacity={ray.opacity} />
          ))}
        </g>
      )}

      {/* (c) lantern frame: handle, cap and base */}
      <g aria-hidden="true">
        <path
          d="M100 30c-17 0-31 14-31 31h8c0-13 10-23 23-23s23 10 23 23h8c0-17-14-31-31-31z"
          fill={`url(#gold-${id})`}
        />
        <circle cx="100" cy="32" r="5" fill={`url(#gold-${id})`} />
        <rect x="94" y="57" width="12" height="9" rx="3" fill={`url(#gold-${id})`} />

        <rect x="60" y="64" width="80" height="15" rx="6" fill={`url(#gold-${id})`} />
        <path d="M72 79h56l-5 9H77z" fill="#A8871C" />
        <rect x="73" y="88" width="54" height="4" rx="2" fill="#C9A227" opacity="0.75" />

        <rect x="66" y="226" width="68" height="13" rx="5" fill={`url(#gold-${id})`} />
        <rect x="77" y="239" width="46" height="8" rx="4" fill="#9C7C18" />
        <rect x="86" y="247" width="28" height="6" rx="3" fill="#7C6212" />
      </g>

      {/* (d) glass panels */}
      <g aria-hidden="true">
        <path
          d="M73 96h54l-7 126a10 10 0 0 1-10 9H90a10 10 0 0 1-10-9z"
          fill={`url(#glass-${id})`}
          stroke={`url(#gold-${id})`}
          strokeWidth="3"
        />
        <path d="M100 96v126" stroke="#C9A227" strokeWidth="2.2" opacity="0.5" />
        <path d="M76 152h48" stroke="#C9A227" strokeWidth="2" opacity="0.35" />
        <path
          d="M80 100l-2 118M120 100l2 118"
          stroke="#FFF8E6"
          strokeWidth="2"
          opacity="0.35"
          strokeLinecap="round"
        />
      </g>

      {/* (e) flame and inner core */}
      <g
        className="lantern-flame"
        aria-hidden="true"
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      >
        <path
          d="M100 140c8 14 14 23 14 32a14 14 0 0 1-28 0c0-9 6-18 14-32z"
          fill={`url(#flame-${id})`}
        />
        <path d="M100 154c4 8 7 13 7 19a7 7 0 0 1-14 0c0-6 3-11 7-19z" fill="#FFFFFF" opacity="0.92" />
        <circle cx="100" cy="176" r="3" fill="#FFFFFF" opacity="0.9" />
      </g>
    </svg>
  );
}