import { useId } from 'react';
import { CHEST_TIERS, type ChestTier } from '../game/chests';

interface ChestArtProps {
  tier: ChestTier;
  state?: 'closed' | 'opening' | 'open';
  className?: string;
}

const TIER_ART: Record<
  ChestTier,
  {
    body: [string, string, string];
    metal: [string, string, string];
    accent: string;
    accentSoft: string;
    cards: [string, string, string];
  }
> = {
  common: {
    body: ['#475569', '#263347', '#131b29'],
    metal: ['#cbd5e1', '#64748b', '#334155'],
    accent: '#38bdf8',
    accentSoft: '#7dd3fc',
    cards: ['#38bdf8', '#2dd4bf', '#38bdf8'],
  },
  rare: {
    body: ['#3b2d5e', '#22193b', '#110c21'],
    metal: ['#cbd5e1', '#64748b', '#334155'],
    accent: '#c084fc',
    accentSoft: '#e9d5ff',
    cards: ['#38bdf8', '#e879f9', '#c084fc'],
  },
  epic: {
    body: ['#5c3a1e', '#3d2610', '#1f1308'],
    metal: ['#fbbf24', '#d97706', '#92400e'],
    accent: '#fbbf24',
    accentSoft: '#fde68a',
    cards: ['#c084fc', '#38bdf8', '#fbbf24'],
  },
};

/** Cyber-fantasy chests: container, cyber chest and reactor chest, with card fan-out. */
export function ChestArt({ tier, state = 'closed', className = '' }: ChestArtProps) {
  const def = CHEST_TIERS[tier];
  const art = TIER_ART[tier];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyId = `chestn-body-${uid}`;
  const metalId = `chestn-metal-${uid}`;
  const beamId = `chestn-beam-${uid}`;
  const glowId = `chestn-glow-${uid}`;
  const coreId = `chestn-core-${uid}`;
  const showFx = state !== 'closed';

  const rootClass = [
    'chest-art chestn-art',
    state === 'open' ? 'chestn-open-static' : '',
    state === 'opening' ? 'chestn-open' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${def.name}: ${def.subtitle}`} className={rootClass}>
      <defs>
        <linearGradient id={bodyId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={art.body[0]} />
          <stop offset="50%" stopColor={art.body[1]} />
          <stop offset="100%" stopColor={art.body[2]} />
        </linearGradient>
        <linearGradient id={metalId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={art.metal[0]} />
          <stop offset="55%" stopColor={art.metal[1]} />
          <stop offset="100%" stopColor={art.metal[2]} />
        </linearGradient>
        <linearGradient id={beamId} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor={art.accent} stopOpacity="0.95" />
          <stop offset="100%" stopColor={art.accent} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={glowId}>
          <stop offset="0%" stopColor={art.accent} stopOpacity="0.55" />
          <stop offset="55%" stopColor={art.accent} stopOpacity="0.14" />
          <stop offset="100%" stopColor={art.accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor={art.accentSoft} />
          <stop offset="100%" stopColor={art.accent} />
        </radialGradient>
        <filter id={`${uid}-glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      <ellipse cx="100" cy="164" rx="58" ry="12" fill="#03050a" opacity="0.7" />
      <circle cx="100" cy="116" r="56" fill={art.accent} opacity="0.1" />
      <circle cx="100" cy="116" r="72" fill={`url(#${glowId})`} className="chestn-glow" />

      {showFx && (
        <>
          <polygon className="chestn-beam" points="54,112 146,112 168,20 32,20" fill={`url(#${beamId})`} />
          <g className="chestn-sparks">
            <circle cx="72" cy="64" r="3" fill={art.accentSoft} />
            <circle cx="128" cy="56" r="3.5" fill="#ffffff" />
            <circle cx="100" cy="36" r="3" fill={art.accent} />
          </g>
          <g className="chestn-cards">
            <g className="chestn-card-left" opacity="0">
              <rect x="86" y="76" width="28" height="38" rx="4" fill="#1e293b" stroke="#090d14" strokeWidth="3" />
              <rect x="90" y="80" width="20" height="22" rx="2" fill={art.cards[0]} />
              <rect x="92" y="106" width="16" height="4" rx="1.5" fill="#94a3b8" />
            </g>
            <g className="chestn-card-right" opacity="0">
              <rect x="86" y="76" width="28" height="38" rx="4" fill="#1e293b" stroke="#090d14" strokeWidth="3" />
              <rect x="90" y="80" width="20" height="22" rx="2" fill={art.cards[1]} />
              <rect x="92" y="106" width="16" height="4" rx="1.5" fill="#94a3b8" />
            </g>
            <g className="chestn-card-center" opacity="0">
              <rect x="85" y="74" width="30" height="42" rx="4.5" fill="#0f172a" stroke={art.cards[2]} strokeWidth="2.5" />
              <rect x="89" y="79" width="22" height="24" rx="2" fill={art.cards[2]} />
              <polygon points="100,84 106,91 100,98 94,91" fill="#ffffff" />
              <rect x="91" y="107" width="18" height="4" rx="1.5" fill="#ffffff" />
            </g>
          </g>
        </>
      )}

      <g className="chestn-bob">
        <g className="chestn-base">
          {tier === 'common' && (
            <>
              <rect x="38" y="116" width="8" height="24" rx="3" fill="#334155" stroke="#090d14" strokeWidth="3.5" />
              <rect x="154" y="116" width="8" height="24" rx="3" fill="#334155" stroke="#090d14" strokeWidth="3.5" />
              <polygon points="46,104 154,104 154,152 142,162 58,162 46,152" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="56" y="104" width="12" height="56" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="3" />
              <rect x="132" y="104" width="12" height="56" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="3" />
              <line x1="75" y1="138" x2="88" y2="138" stroke="#090d14" strokeWidth="3" strokeLinecap="round" />
              <line x1="75" y1="146" x2="88" y2="146" stroke="#090d14" strokeWidth="3" strokeLinecap="round" />
              <line x1="112" y1="138" x2="125" y2="138" stroke="#090d14" strokeWidth="3" strokeLinecap="round" />
              <line x1="112" y1="146" x2="125" y2="146" stroke="#090d14" strokeWidth="3" strokeLinecap="round" />
            </>
          )}
          {tier === 'rare' && (
            <>
              <path d="M 44,106 L 56,104 L 56,152 L 44,150 Z" fill="#2e2149" stroke="#090d14" strokeWidth="3" />
              <path d="M 156,106 L 144,104 L 144,152 L 156,150 Z" fill="#2e2149" stroke="#090d14" strokeWidth="3" />
              <polygon points="56,104 144,104 144,152 132,162 68,162 56,152" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="64" y="110" width="72" height="42" rx="4" fill="#1a1130" stroke="#2e2149" strokeWidth="3" />
              <line x1="68" y1="120" x2="132" y2="120" stroke="#c084fc" strokeWidth="2.5" opacity="0.7" />
              <line x1="68" y1="130" x2="132" y2="130" stroke="#c084fc" strokeWidth="2.5" opacity="0.5" />
              <line x1="68" y1="140" x2="132" y2="140" stroke="#c084fc" strokeWidth="2.5" opacity="0.3" />
              <circle cx="64" cy="112" r="2.5" fill="#64748b" />
              <circle cx="136" cy="112" r="2.5" fill="#64748b" />
              <circle cx="64" cy="144" r="2.5" fill="#64748b" />
              <circle cx="136" cy="144" r="2.5" fill="#64748b" />
            </>
          )}
          {tier === 'epic' && (
            <>
              <rect x="36" y="110" width="14" height="48" rx="4" fill="#2e1f0d" stroke="#090d14" strokeWidth="3.5" />
              <rect x="150" y="110" width="14" height="48" rx="4" fill="#2e1f0d" stroke="#090d14" strokeWidth="3.5" />
              <circle cx="43" cy="122" r="4" fill="#fbbf24" opacity="0.6" />
              <circle cx="43" cy="134" r="4" fill="#fbbf24" opacity="0.4" />
              <circle cx="43" cy="146" r="4" fill="#fbbf24" opacity="0.3" />
              <circle cx="157" cy="122" r="4" fill="#fbbf24" opacity="0.6" />
              <circle cx="157" cy="134" r="4" fill="#fbbf24" opacity="0.4" />
              <circle cx="157" cy="146" r="4" fill="#fbbf24" opacity="0.3" />
              <polygon points="50,104 150,104 150,152 138,162 62,162 50,152" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="100" cy="128" r="28" fill="#1f1308" stroke="#3d2610" strokeWidth="3" />
              <circle cx="100" cy="128" r="22" fill="#0f0904" stroke="#5c3a1e" strokeWidth="2" />
              <g className="chestn-spin">
                <circle cx="100" cy="128" r="18" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="8 6" opacity="0.7" />
                <circle cx="100" cy="128" r="14" fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="6 8" opacity="0.5" />
              </g>
              <circle className="chestn-core" cx="100" cy="128" r="8" fill="#fbbf24" filter={`url(#${uid}-glow)`} />
              <circle cx="100" cy="128" r="4" fill="#ffffff" />
              <circle cx="58" cy="112" r="3" fill="#92400e" />
              <circle cx="142" cy="112" r="3" fill="#92400e" />
              <circle cx="58" cy="144" r="3" fill="#92400e" />
              <circle cx="142" cy="144" r="3" fill="#92400e" />
            </>
          )}
        </g>

        <g className="chestn-lid">
          {tier === 'common' && (
            <>
              <polygon points="56,70 144,70 156,84 156,106 44,106 44,84" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="58,70 70,70 68,106 55,106" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="3" strokeLinejoin="round" />
              <polygon points="142,70 130,70 132,106 145,106" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="3" strokeLinejoin="round" />
              <polyline points="90,86 100,79 110,86" fill="none" stroke={art.accent} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${uid}-glow)`} />
              <line x1="48" y1="104" x2="152" y2="104" stroke={art.accent} strokeWidth="2" opacity="0.6" />
            </>
          )}
          {tier === 'rare' && (
            <>
              <polygon points="56,70 144,70 156,84 156,106 44,106 44,84" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="64" y="76" width="72" height="28" rx="4" fill="#1a1130" stroke="#2e2149" strokeWidth="3" />
              <rect x="72" y="82" width="56" height="16" rx="2" fill="#2e2149" stroke="#c084fc" strokeWidth="1.5" opacity="0.8" />
              <text x="100" y="93" textAnchor="middle" fill="#c084fc" fontSize="8" fontWeight="800" opacity="0.9">
                CYBER
              </text>
              <polygon points="56,70 64,76 64,106 56,104" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="2.5" />
              <polygon points="144,70 136,76 136,106 144,104" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="2.5" />
            </>
          )}
          {tier === 'epic' && (
            <>
              <polygon points="50,70 150,70 162,84 162,106 38,106 38,84" fill={`url(#${bodyId})`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="58" y="76" width="84" height="28" rx="4" fill="#1f1308" stroke="#3d2610" strokeWidth="3" />
              {[66, 82, 98, 114].map((x) => (
                <rect key={x} x={x} y="82" width="12" height="16" rx="2" fill="#5c3a1e" stroke="#fbbf24" strokeWidth="1.5" />
              ))}
              <polygon points="50,70 60,76 60,106 50,104" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="2.5" />
              <polygon points="150,70 140,76 140,106 150,104" fill={`url(#${metalId})`} stroke="#090d14" strokeWidth="2.5" />
              <line x1="42" y1="104" x2="158" y2="104" stroke="#fbbf24" strokeWidth="2.5" opacity="0.7" />
            </>
          )}
        </g>

        <g className="chestn-lock">
          <polygon points="86,104 100,96 114,104 114,122 100,130 86,122" fill="#0f172a" stroke="#090d14" strokeWidth="4" strokeLinejoin="round" />
          <circle
            className="chestn-core"
            cx="100"
            cy="113"
            r="7"
            fill={tier === 'epic' ? '#fbbf24' : tier === 'rare' ? '#c084fc' : '#38bdf8'}
            filter={`url(#${uid}-glow)`}
          />
          <circle cx="100" cy="113" r="3" fill="#ffffff" />
        </g>
      </g>
    </svg>
  );
}
