import { useId } from 'react';
import { CHEST_TIERS, type ChestTier } from '../game/chests';

interface ChestArtProps {
  tier: ChestTier;
  state?: 'closed' | 'opening' | 'open';
  className?: string;
}

/**
 * Procedural cyber-fantasy chest. No bitmap assets: the whole model is SVG so it
 * stays crisp on every phone and can be recolored per tier.
 */
export function ChestArt({ tier, state = 'closed', className = '' }: ChestArtProps) {
  const def = CHEST_TIERS[tier];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyId = `chest-body-${uid}`;
  const lidId = `chest-lid-${uid}`;
  const bandId = `chest-band-${uid}`;
  const glowId = `chest-glow-${uid}`;
  const beamId = `chest-beam-${uid}`;
  const coreId = `chest-core-${uid}`;

  return (
    <svg
      viewBox="0 0 180 160"
      role="img"
      aria-label={`${def.name}: ${def.subtitle}`}
      className={`chest-art ${state === 'closed' ? 'chest-float' : ''} ${className}`}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#243b57" />
          <stop offset="0.55" stopColor="#0d1b2f" />
          <stop offset="1" stopColor="#050b17" />
        </linearGradient>
        <linearGradient id={lidId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b587a" />
          <stop offset="0.45" stopColor="#16283f" />
          <stop offset="1" stopColor="#08111f" />
        </linearGradient>
        <linearGradient id={bandId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#607d9e" />
          <stop offset="0.45" stopColor="#d7e6f7" />
          <stop offset="0.55" stopColor="#8ea9c6" />
          <stop offset="1" stopColor="#334b66" />
        </linearGradient>
        <radialGradient id={glowId}>
          <stop offset="0" stopColor={def.accent} stopOpacity="0.55" />
          <stop offset="0.55" stopColor={def.accent} stopOpacity="0.16" />
          <stop offset="1" stopColor={def.accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={beamId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={def.accentSoft} stopOpacity="0.9" />
          <stop offset="0.5" stopColor={def.accent} stopOpacity="0.42" />
          <stop offset="1" stopColor={def.accent} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={coreId}>
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.45" stopColor={def.accentSoft} stopOpacity="0.9" />
          <stop offset="1" stopColor={def.accent} stopOpacity="0" />
        </radialGradient>
        <filter id={`chest-blur-${uid}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* Floor shadow and tier aura */}
      <ellipse cx="90" cy="140" rx="56" ry="10" fill="#020617" opacity="0.72" />
      <ellipse
        cx="90"
        cy="94"
        rx="74"
        ry="60"
        fill={`url(#${glowId})`}
        className={state === 'closed' ? 'chest-glow' : ''}
      />

      {state !== 'closed' && (
        <g className="chest-beam">
          <path d="M58 66 L122 66 L110 2 L70 2 Z" fill={`url(#${beamId})`} opacity="0.75" />
          <ellipse cx="90" cy="64" rx="24" ry="7" fill={def.accentSoft} opacity="0.9" filter={`url(#chest-blur-${uid})`} />
        </g>
      )}

      {/* Back rim of the open chest */}
      <path d="M34 68 Q34 54 48 50 L132 50 Q146 54 146 68 Z" fill="#050b17" opacity="0.9" />

      {/* Lid */}
      <g className={`chest-lid ${state === 'closed' ? '' : 'chest-lid-open'}`}>
        <path
          d="M32 66 Q32 40 56 35 L124 35 Q148 40 148 66 L148 72 L32 72 Z"
          fill={`url(#${lidId})`}
          stroke="#4f6b8a"
          strokeWidth="1.6"
        />
        <path d="M40 52 Q42 42 58 39 L122 39 Q138 42 140 52 L140 58 L40 58 Z" fill="#1b304b" opacity="0.75" />
        <rect x="44" y="60" width="92" height="7" rx="3.5" fill={`url(#${bandId})`} opacity="0.92" />
        <rect x="50" y="40" width="7" height="26" rx="3.5" fill={`url(#${bandId})`} opacity="0.72" />
        <rect x="123" y="40" width="7" height="26" rx="3.5" fill={`url(#${bandId})`} opacity="0.72" />
        {[58, 90, 122].map((cx) => (
          <circle key={cx} cx={cx} cy="46" r="2.2" fill="#d7e6f7" opacity="0.9" />
        ))}
        <path d="M76 54 L90 46 L104 54" fill="none" stroke={def.accent} strokeWidth="1.8" opacity="0.9" />
      </g>

      {/* Body */}
      <path
        d="M30 68 L150 68 L150 122 Q150 136 136 136 L44 136 Q30 136 30 122 Z"
        fill={`url(#${bodyId})`}
        stroke="#4a6582"
        strokeWidth="1.8"
      />
      <rect x="38" y="78" width="104" height="46" rx="8" fill="#0a1525" opacity="0.85" />
      <rect x="38" y="78" width="104" height="46" rx="8" fill="none" stroke={def.accent} strokeWidth="1" opacity="0.28" />
      <rect x="30" y="88" width="120" height="10" fill={`url(#${bandId})`} opacity="0.9" />
      <rect x="54" y="68" width="9" height="68" fill={`url(#${bandId})`} opacity="0.82" />
      <rect x="117" y="68" width="9" height="68" fill={`url(#${bandId})`} opacity="0.82" />
      <rect x="30" y="120" width="120" height="8" fill="#050b17" opacity="0.65" />

      {/* Corner rivets */}
      {[38, 142].flatMap((cx) =>
        [76, 130].map((cy) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" fill="#a9c4df" opacity="0.75" />
        ))
      )}

      {/* Tier sigil / lock */}
      <g>
        <path d="M90 74 L104 82 L104 100 L90 108 L76 100 L76 82 Z" fill="#07101f" stroke={def.accent} strokeWidth="1.4" />
        <path d="M90 79 L99 85 L99 97 L90 103 L81 97 L81 85 Z" fill={`url(#${coreId})`} opacity="0.9" />
        <circle cx="90" cy="91" r="4.6" fill="#07101f" opacity="0.85" />
        <path d="M90 94 L90 100" stroke={def.accentSoft} strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Neon seams */}
      <path d="M34 112 L62 112 L70 120 L34 120" fill="none" stroke={def.accent} strokeWidth="1.2" opacity="0.55" />
      <path d="M146 112 L118 112 L110 120 L146 120" fill="none" stroke={def.accent} strokeWidth="1.2" opacity="0.55" />

      {/* Sparkles when opening/open */}
      {state !== 'closed' && (
        <g className="chest-sparks">
          {[
            { x: 48, y: 58, d: 0 },
            { x: 132, y: 52, d: 0.18 },
            { x: 62, y: 30, d: 0.32 },
            { x: 118, y: 26, d: 0.5 },
            { x: 90, y: 12, d: 0.66 },
          ].map((spark) => (
            <circle
              key={`${spark.x}-${spark.y}`}
              cx={spark.x}
              cy={spark.y}
              r="2.6"
              fill={def.accentSoft}
              className="chest-spark"
              style={{ animationDelay: `${spark.d}s` }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
