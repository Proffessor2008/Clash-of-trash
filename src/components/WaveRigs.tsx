import React from 'react';
import type { CardId } from '../game/types';

/** Animated SVG rigs for the wave 1-3 units (shared with the deck previews and the showcase). */
export const WAVE_RIG_IDS: CardId[] = ['shards', 'wasps', 'raider', 'duelist', 'pyromancer', 'colossus'];

export const WaveFigure: React.FC<{ cardId: CardId; uid: string; single?: boolean }> = ({ cardId, uid, single }) => {
  if (cardId === 'shards') {
    const shards = single
      ? [{ x: 0, y: 0, d: '0s', scale: 1.02 }]
      : [
          { x: -34, y: -18, d: '0s', scale: 0.85 },
          { x: 22, y: -36, d: '0.55s', scale: 0.72 },
          { x: 4, y: 26, d: '1.1s', scale: 1 },
        ];
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="64" fill={`url(#${uid}-halo)`} />
          {shards.map((s, i) => (
            <g key={i} transform={`translate(${s.x}, ${s.y}) scale(${s.scale})`}>
              <g className="us-float" style={{ animationDelay: s.d }}>
                <circle r="34" fill={`url(#${uid}-core-glow)`} opacity="0.55" />
                <g className={i === 2 ? 'us-dash' : undefined}>
                  <polygon
                    points="0,-40 15,-15 9,-2 14,10 0,32 -10,8 -16,0 -14,-18"
                    fill={`url(#${uid}-crystal)`}
                    stroke="#f0f9ff"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <polygon points="0,-40 15,-15 9,-2 14,10 0,32" fill="#7dd3fc" opacity="0.55" />
                  <polygon points="0,-40 -14,-18 -16,0 -10,8 0,32" fill="#0c4a6e" opacity="0.75" />
                  <polygon points="0,-40 9,-2 0,32 -6,-2" fill={i === 0 ? '#ffffff' : '#e0f2fe'} opacity="0.9" />
                  <polygon points="-12,-14 -6,-4 -13,6" fill="#bae6fd" opacity="0.7" />
                  <circle cx="4" cy="-10" r="2" fill="#ffffff" />
                </g>
              </g>
            </g>
          ))}
          {!single && (
            <g className="us-streak">
              <rect x="-92" y="-3" width="30" height="3" rx="1.5" fill="#7dd3fc" />
              <rect className="us-streak-2" x="-96" y="12" width="22" height="2.4" rx="1.2" fill="#38bdf8" />
              <rect className="us-streak-3" x="-90" y="22" width="18" height="2.4" rx="1.2" fill="#bae6fd" />
            </g>
          )}
        </g>
      </g>
    );
  }

  if (cardId === 'wasps') {
    const drones = single
      ? [{ x: 0, y: 0, rot: 0, d: '0s' }]
      : [
          { x: -42, y: -22, rot: -22, d: '0s' },
          { x: 26, y: -34, rot: 16, d: '0.2s' },
          { x: -2, y: 28, rot: -8, d: '0.4s' },
        ];
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="70" fill={`url(#${uid}-halo)`} />
          {drones.map((dr, i) => (
            <g key={i} transform={`translate(${dr.x}, ${dr.y}) rotate(${dr.rot})`}>
              <g className="us-float" style={{ animationDelay: dr.d }}>
                <g transform="rotate(-24 -12 -10)">
                  <ellipse className="us-wing" cx="-12" cy="-10" rx="22" ry="7.6" fill={`url(#${uid}-wing)`} stroke="#f5f3ff" strokeOpacity="0.65" strokeWidth="1.1" />
                </g>
                <g transform="rotate(24 -12 10)">
                  <ellipse className="us-wing us-wing-b" cx="-12" cy="10" rx="22" ry="7.6" fill={`url(#${uid}-wing)`} stroke="#f5f3ff" strokeOpacity="0.65" strokeWidth="1.1" />
                </g>
                <ellipse cx="-9" cy="0" rx="21" ry="10.5" fill={`url(#${uid}-abdomen)`} stroke="#ecfccb" strokeWidth="1.4" />
                <line x1="-17" y1="-7" x2="-17" y2="7" stroke="#ecfccb" strokeWidth="1.2" opacity="0.75" />
                <line x1="-4" y1="-9.5" x2="-4" y2="9.5" stroke="#ecfccb" strokeWidth="1.2" opacity="0.75" />
                <circle cx="10" cy="0" r="8.4" fill={i === 1 ? '#c084fc' : '#a3e635'} stroke="#f5f3ff" strokeWidth="1.3" />
                <circle cx="10" cy="0" r="3.1" fill="#ffffff" />
                <circle cx="20" cy="0" r="4.6" fill="#ede9fe" />
                <circle cx="21" cy="0" r="2" fill="#4c1d95" />
                <line x1="24" y1="0" x2="42" y2="0" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
                <polygon points="49,0 41,-3.2 41,3.2" fill="#f5f3ff" />
              </g>
            </g>
          ))}
          <g className="us-streak">
            <rect x="-120" y="-6" width="34" height="3" rx="1.5" fill="#a3e635" />
            <rect className="us-streak-2" x="-114" y="14" width="26" height="2.4" rx="1.2" fill="#c084fc" />
            <rect className="us-streak-3" x="-124" y="30" width="20" height="2.4" rx="1.2" fill="#ecfccb" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'raider') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="74" fill={`url(#${uid}-halo)`} />
          <g className="us-jet">
            <polygon points="-48,-12 -86,0 -48,12" fill={`url(#${uid}-jet)`} />
            <polygon points="-48,-5.5 -68,0 -48,5.5" fill="#fff7ed" opacity="0.9" />
          </g>
          <g transform="translate(-46, 3)">
            <g className="us-wheel">
              <circle r="19" fill="#0f172a" stroke="#f97316" strokeWidth="3" />
              <line x1="-19" y1="0" x2="19" y2="0" stroke="#fb923c" strokeWidth="1.8" />
              <line x1="0" y1="-19" x2="0" y2="19" stroke="#fb923c" strokeWidth="1.8" />
              <line x1="-13.4" y1="-13.4" x2="13.4" y2="13.4" stroke="#fb923c" strokeWidth="1.2" opacity="0.7" />
              <line x1="13.4" y1="-13.4" x2="-13.4" y2="13.4" stroke="#fb923c" strokeWidth="1.2" opacity="0.7" />
              <circle r="4.6" fill="#facc15" />
            </g>
            <circle r="26" fill="none" stroke="#f97316" strokeOpacity="0.32" strokeWidth="1.6" strokeDasharray="4 7" />
          </g>
          <path
            d="M-30,0 L-16,-20 L14,-24 L44,-12 L54,0 L44,12 L14,24 L-16,20 Z"
            fill={`url(#${uid}-hull)`}
            stroke="#fb923c"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M-26,-19 L-6,-21 L-6,-15 L-24,-13 Z" fill="#ef4444" opacity="0.9" />
          <path d="M-26,19 L-6,21 L-6,15 L-24,13 Z" fill="#ef4444" opacity="0.9" />
          <rect x="22" y="-15" width="5" height="30" fill="#fb923c" opacity="0.85" />
          <path d="M44,-12 L64,-4 L64,4 L44,12 Z" fill="#1e293b" stroke="#fb923c" strokeWidth="1.6" />
          <path d="M52,-8 L68,-24 L58,-2 Z" fill="#f8fafc" />
          <path d="M52,8 L68,24 L58,2 Z" fill="#f8fafc" />
          <g transform="translate(-6, 0)">
            <path d="M-4,-10 L-24,-18 L-18,0 L-24,18 L-2,10 Z" fill="#b91c1c" opacity="0.85" />
            <path d="M-14,-8 L2,-14 L16,-7 L12,2 L-2,6 L-14,3 Z" fill="#7f1d1d" stroke="#fb923c" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M-11,-6 L2,-11 L10,-6 L0,-2 L-11,-2 Z" fill="#dc2626" opacity="0.85" />
            <circle cx="2" cy="0" r="7.4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="2" y="-1.7" width="8.4" height="3.4" rx="1.5" fill="#38bdf8" />
            <circle cx="6" cy="-9" r="3" fill="#fb923c" />
            <circle cx="6" cy="9" r="3" fill="#fb923c" />
            <path d="M1,-5 L16,-13" stroke="#7f1d1d" strokeWidth="4.4" strokeLinecap="round" />
            <path d="M1,5 L16,-11" stroke="#7f1d1d" strokeWidth="4.4" strokeLinecap="round" />
          </g>
          <g transform="translate(-24, -14) rotate(-4)">
            <g className="us-lance">
              <rect x="0" y="-2.2" width="96" height="4.4" rx="2.2" fill="#94a3b8" />
              <rect x="0" y="-0.9" width="92" height="1.8" rx="0.9" fill="#fde68a" />
              <polygon points="114,0 96,-6.4 96,6.4" fill="#ffffff" />
              <circle cx="100" cy="0" r="6.6" fill="none" stroke="#f97316" strokeWidth="2" strokeDasharray="3 4" />
            </g>
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'pyromancer') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="80" fill={`url(#${uid}-halo)`} />
          <circle r="52" fill={`url(#${uid}-ember-glow)`} opacity="0.6" />
          {[0, 1, 2, 3].map((i) => {
            const a = (Math.PI * 2 * i) / 4 + 0.4;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 40}, ${Math.sin(a) * 32})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.28}s` }}>
                  <polygon points="0,-7 5,0 0,7 -5,0" fill={i % 2 === 0 ? '#fdba74' : '#e879f9'} />
                  <circle r="9" fill={i % 2 === 0 ? '#fdba74' : '#e879f9'} opacity="0.22" />
                </g>
              </g>
            );
          })}
          <path
            d="M14,0 C13,-20 -8,-25 -20,-15 L-32,-7 L-22,0 L-32,7 L-20,15 C-8,25 13,20 14,0 Z"
            fill={`url(#${uid}-robe)`}
            stroke="#c084fc"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M-14,13 L-24,22 L-8,19 L6,22 L-2,13 Z" fill="#2e1065" stroke="#a855f7" strokeWidth="1.4" />
          <polygon points="-4,-30 4,-40 12,-30 14,-16 -12,-16" fill="#2e1065" stroke="#c084fc" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="-8" y="-26" width="16" height="6" rx="3" fill="#f8fafc" fillOpacity="0.2" stroke="#e879f9" strokeWidth="1.2" />
          <circle cx="-3" cy="-23" r="2" fill="#fdba74" />
          <circle cx="3" cy="-23" r="2" fill="#fdba74" />
          <path d="M-2,4 L2,4 L4,20 L-4,20 Z" fill="#f97316" opacity="0.85" />
          <g transform="translate(6, 10)">
            <g className="us-wand">
              <line x1="0" y1="0" x2="62" y2="-16" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
              <line x1="0" y1="0" x2="62" y2="-16" stroke="#e2e8f0" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="66" cy="-17" r="15" fill={`url(#${uid}-wand)`} />
              <circle cx="66" cy="-17" r="6" fill="#ffffff" />
              <circle cx="66" cy="-17" r="19" fill="none" stroke="#fde047" strokeWidth="1.6" strokeDasharray="4 5" opacity="0.8" />
            </g>
          </g>
          {!single && (
            <g className="us-streak">
              <rect x="-96" y="-6" width="26" height="3" rx="1.5" fill="#fb923c" />
              <rect className="us-streak-2" x="-90" y="10" width="20" height="2.4" rx="1.2" fill="#e879f9" />
              <rect className="us-streak-3" x="-100" y="24" width="16" height="2.4" rx="1.2" fill="#fdba74" />
            </g>
          )}
        </g>
      </g>
    );
  }

  if (cardId === 'colossus') {
    const legs = [
      { x: -26, y: -1, d: '0s' },
      { x: 0, y: -1, d: '0.35s' },
      { x: 26, y: -1, d: '0.7s' },
      { x: -26, y: 1, d: '0.5s' },
      { x: 0, y: 1, d: '0.15s' },
      { x: 26, y: 1, d: '0.9s' },
    ];
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="86" fill={`url(#${uid}-halo)`} />
          {legs.map((leg, i) => (
            <g key={i} transform={`translate(${leg.x}, ${leg.y * 30}) scale(1, ${leg.y})`}>
              <g className="us-leg" style={{ animationDelay: leg.d }}>
                <path
                  d="M0,0 L10,18 L2,34"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="2" cy="34" r="4" fill="#facc15" />
              </g>
            </g>
          ))}
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${-38 - i * 10}, ${6 + i * 6})`}>
              <circle className="us-smoke" r={4 + i * 1.4} fill="#64748b" opacity="0.35" style={{ animationDelay: `${i * 0.3}s` }} />
            </g>
          ))}
          <path
            d="M40,0 L22,-24 L-18,-26 L-38,-12 L-38,12 L-18,26 L22,24 Z"
            fill={`url(#${uid}-steel)`}
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={-30 + i * 9} y={-16} width="6" height="32" fill={i % 2 === 0 ? '#facc15' : '#0f172a'} />
          ))}
          <rect x="16" y="-11" width="62" height="22" rx="4" fill="#0f172a" />
          <rect x="18" y="-3" width="58" height="2.6" fill="#f59e0b" />
          <rect x="18" y="1.4" width="58" height="2.6" fill="#f59e0b" />
          <rect x="16" y="-18" width="16" height="7" rx="2" fill="#334155" />
          <rect x="16" y="11" width="16" height="7" rx="2" fill="#334155" />
          <rect x="74" y="-7" width="8" height="14" fill="#fde68a" />
          <circle cx="-6" cy="0" r="7" fill="#f97316" />
          <circle cx="-6" cy="0" r="3" fill="#ffffff" />
          <line x1="-24" y1="-24" x2="-34" y2="-44" stroke="#facc15" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="-35" cy="-46" r="4" fill="#ef4444" />
          {!single && (
            <g className="us-streak">
              <rect x="-112" y="-10" width="30" height="3" rx="1.5" fill="#facc15" />
              <rect className="us-streak-2" x="-106" y="10" width="24" height="2.4" rx="1.2" fill="#94a3b8" />
              <rect className="us-streak-3" x="-116" y="26" width="18" height="2.4" rx="1.2" fill="#f59e0b" />
            </g>
          )}
        </g>
      </g>
    );
  }

  // Duelist
  return (
    <g className="us-bob">
      <g className="us-rig">
        <circle r="78" fill={`url(#${uid}-halo)`} />
        <path
          d="M-28,-30 L0,-40 L28,-30 L34,0 L22,32 L0,40 L-22,32 L-34,0 Z"
          fill={`url(#${uid}-plate)`}
          stroke="#0f172a"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M-10,-20 L10,-20 L17,0 L10,20 L-10,20 L-17,0 Z" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.6" />
        <polygon points="0,-11 6,0 0,11 -6,0" fill="#ffffff" />
        <g transform="translate(-12, -28)">
          <path d="M-26,-8 L-4,-18 L10,-6 L-2,6 L-26,4 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-22,-5 L-6,-13 L4,-6 L-4,1 L-22,-1 Z" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="-20" y="-6" width="16" height="4" rx="2" fill="#38bdf8" />
        </g>
        <g transform="translate(-12, 28)">
          <path d="M-26,8 L-4,18 L10,6 L-2,-6 L-26,-4 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-22,5 L-6,13 L4,6 L-4,-1 L-22,1 Z" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="-20" y="2" width="16" height="4" rx="2" fill="#38bdf8" />
        </g>
        <path d="M-6,-38 L20,-30 L16,-10 L-8,-12 Z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="-3" y="-27" width="20" height="4.4" rx="2" fill="#38bdf8" />
        <polygon points="-2,-40 4,-48 10,-40" fill="#facc15" />
        <path d="M-8,-10 L-2,-4 L2,-10" fill="none" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
        <g transform="translate(16, -26) rotate(-32)">
          <g className="us-swing">
            <g className="us-blade-glow" stroke="#38bdf8" strokeWidth="12" strokeLinecap="round" opacity="0.35">
              <line x1="12" y1="0" x2="96" y2="0" />
            </g>
            <rect x="0" y="-4" width="20" height="8" rx="3" fill="#0f172a" />
            <rect x="18" y="-14" width="5" height="28" rx="2" fill="#facc15" />
            <polygon points="22,-5 96,-2 108,0 96,2 22,5" fill={`url(#${uid}-blade)`} stroke="#ffffff" strokeWidth="1.2" />
            <line x1="26" y1="0" x2="96" y2="0" stroke="#ffffff" strokeWidth="1.4" />
          </g>
        </g>
        <g className="us-streak">
          <rect x="-114" y="-8" width="30" height="3" rx="1.5" fill="#bae6fd" />
          <rect className="us-streak-2" x="-108" y="12" width="24" height="2.4" rx="1.2" fill="#38bdf8" />
          <rect className="us-streak-3" x="-118" y="28" width="18" height="2.4" rx="1.2" fill="#e2e8f0" />
        </g>
      </g>
    </g>
  );
};

export const WaveAttackFx: React.FC<{ cardId: CardId; nonce: number }> = ({ cardId, nonce }) => (
  <g key={`${cardId}-${nonce}`}>
    {cardId === 'shards' && (
      <>
        <rect className="us-beam" x="4" y="-5" width="124" height="10" rx="5" fill="#38bdf8" opacity="0.55" />
        <rect className="us-beam" x="4" y="-1.8" width="124" height="3.6" rx="1.8" fill="#ffffff" />
        <circle className="us-flash" cx="16" cy="0" r="15" fill="#e0f2fe" opacity="0.8" />
        <circle className="us-shock" cx="4" cy="0" r="20" fill="none" stroke="#7dd3fc" strokeWidth="2.2" />
      </>
    )}
    {cardId === 'wasps' && (
      <>
        <rect className="us-beam" x="10" y="-12" width="120" height="3.2" rx="1.6" fill="#a3e635" opacity="0.9" />
        <rect className="us-beam" x="10" y="-1.6" width="124" height="3.2" rx="1.6" fill="#ffffff" />
        <rect className="us-beam" x="10" y="9" width="116" height="3.2" rx="1.6" fill="#c084fc" opacity="0.85" />
        <circle className="us-flash" cx="16" cy="0" r="18" fill="#ecfccb" opacity="0.85" />
      </>
    )}
    {cardId === 'raider' && (
      <>
        <circle className="us-shock" cx="58" cy="-26" r="24" fill="none" stroke="#f97316" strokeWidth="3" />
        <circle className="us-flash" cx="112" cy="-26" r="15" fill="#fdba74" opacity="0.85" />
        <polygon className="us-flash" points="120,-32 132,-26 120,-20" fill="#ffffff" />
        <rect className="us-beam" x="56" y="-28.5" width="56" height="5" rx="2.5" fill="#fb923c" opacity="0.8" />
      </>
    )}
    {cardId === 'duelist' && (
      <>
        <path className="us-slash" d="M-34,-44 A 56 56 0 0 1 52,-16" fill="none" stroke="#e0f2fe" strokeWidth="8" strokeLinecap="round" />
        <path className="us-slash us-slash-b" d="M-30,-40 A 52 52 0 0 1 48,-14" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
        <circle className="us-shock" cx="30" cy="-16" r="32" fill="none" stroke="#facc15" strokeWidth="2.6" />
        <circle className="us-flash" cx="36" cy="-18" r="14" fill="#ffffff" opacity="0.9" />
        <rect className="us-beam" x="28" y="-19.5" width="80" height="4" rx="2" fill="#38bdf8" opacity="0.85" />
      </>
    )}
    {cardId === 'pyromancer' && (
      <>
        <rect className="us-beam" x="16" y="-29" width="62" height="6" rx="3" fill="#fb923c" opacity="0.85" />
        <rect className="us-beam" x="16" y="-26.8" width="62" height="1.6" fill="#fde047" />
        <circle className="us-flash" cx="70" cy="-25" r="19" fill="#fdba74" opacity="0.9" />
        <circle className="us-shock" cx="70" cy="-25" r="26" fill="none" stroke="#f97316" strokeWidth="3" />
        <circle className="us-flash" cx="70" cy="-25" r="26" fill="#e879f9" opacity="0.35" />
      </>
    )}
    {cardId === 'colossus' && (
      <>
        <rect className="us-beam" x="56" y="-3" width="48" height="6" rx="3" fill="#f59e0b" opacity="0.9" />
        <rect className="us-beam" x="56" y="-1" width="48" height="2" fill="#fff7ed" />
        <circle className="us-flash" cx="104" cy="0" r="14" fill="#fde68a" opacity="0.9" />
        <circle className="us-shock" cx="104" cy="0" r="18" fill="none" stroke="#facc15" strokeWidth="2.8" />
        <polygon className="us-flash" points="96,-9 112,0 96,9" fill="#ffffff" opacity="0.7" />
      </>
    )}
    <g className="us-target-pulse" transform="translate(96, -8)">
      <circle r="26" fill="none" stroke="#facc15" strokeWidth="2.4" strokeDasharray="5 6" />
      <polygon points="0,-9 9,0 0,9 -9,0" fill="#facc15" opacity="0.6" />
    </g>
  </g>
);
