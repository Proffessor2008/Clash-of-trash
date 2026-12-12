import React, { useId } from 'react';
import { CARDS } from '../game/constants';
import type { CardId } from '../game/types';
import { WAVE_RIG_IDS, WaveAttackFx, WaveFigure } from './WaveRigs';

/**
 * Единый SVG-риг для всех карт: Idle / Move / Attack.
 *
 * Модели нарисованы в одном масштабе (viewBox 160×160, центр 80/88), поэтому
 * превью в коллекции, карточке и витрине выглядят одинаково. Анимации — CSS-классы
 * us-* из index.css; SVG не перерисовывается при смене состояния.
 */
export type RigState = 'idle' | 'move' | 'attack';
export type RigMode = 'stage' | 'thumb';

const WAVE_SET = new Set<string>(WAVE_RIG_IDS);

/** Ручная нормализация масштаба: тяжёлые модели чуть меньше, тонкие — крупнее. */
const RIG_SCALE: Partial<Record<CardId, number>> = {
  golem: 0.8,
  golemite: 1.12,
  leviathan: 0.84,
  dreadnought: 0.8,
  colossus: 0.9,
  sniper: 1.04,
  drill: 1.12,
  reactor: 1.1,
  log: 0.96,
  bulwark: 0.94,
  valkyrie: 0.98,
  mortar: 0.96,
  shards: 1.22,
  wasps: 1.02,
  raider: 1.02,
  duelist: 1.0,
  pyromancer: 1.12,
  pylon: 1.04,
  crossbow: 1.04,
  fighter: 1.02,
  archer: 1.06,
  interceptor: 0.98,
};

function parseHex(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function mix(hex: string, target: string, k: number): string {
  const [ar, ag, ab] = parseHex(hex);
  const [br, bg, bb] = parseHex(target);
  const to = (a: number, b: number) => Math.round(a + (b - a) * k).toString(16).padStart(2, '0');
  return '#' + to(ar, br) + to(ag, bg) + to(ab, bb);
}

const darkOf = (c: string) => mix(c, '#0b1220', 0.62);
const midOf = (c: string) => mix(c, '#94a3b8', 0.18);
const lightOf = (c: string) => mix(c, '#ffffff', 0.55);

type Family = 'melee' | 'ranged' | 'splash' | 'beam' | 'artillery' | 'heal' | 'none' | 'building' | 'spell';

function familyOf(cardId: CardId): Family {
  const def = CARDS[cardId];
  if (def.role === 'building') return 'building';
  if (def.role === 'spell') return 'spell';
  if (def.attackType === 'heal') return 'heal';
  if (def.attackType === 'artillery') return 'artillery';
  if (def.attackType === 'beam') return 'beam';
  if (def.attackType === 'splash') return 'splash';
  if ((def.range ?? 0) >= 70) return 'ranged';
  return 'melee';
}

interface UnitRigProps {
  cardId: CardId;
  state?: RigState;
  mode?: RigMode;
  className?: string;
  /** Стабильный ключ для перезапуска attack-эффекта; по умолчанию state. */
  nonce?: number;
}

export const UnitRig: React.FC<UnitRigProps> = ({ cardId, state = 'idle', mode = 'stage', className, nonce }) => {
  const uid = useId().replace(/:/g, '');
  const def = CARDS[cardId];
  const accent = def.accent;
  const dark = darkOf(accent);
  const light = lightOf(accent);
  const mid = midOf(accent);
  const family = familyOf(cardId);
  const isWave = WAVE_SET.has(cardId);

  const inner = isWave ? (
    <g transform="scale(0.62)">
      <WaveFigure cardId={cardId} uid={uid} />
    </g>
  ) : (
    <RigBody cardId={cardId} uid={uid} accent={accent} dark={dark} mid={mid} light={light} />
  );

  const viewBox = mode === 'thumb' ? '24 34 112 112' : '0 0 160 160';
  const fit = (mode === 'stage' ? 1.08 : 1) * (RIG_SCALE[cardId] ?? 1);

  return (
    <svg viewBox={viewBox} className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
          <stop offset="60%" stopColor={accent} stopOpacity="0.08" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor={light} />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-body`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={light} />
          <stop offset="55%" stopColor={mid} />
          <stop offset="100%" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${uid}-plate`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={accent} />
          <stop offset="100%" stopColor={dark} />
        </linearGradient>
      </defs>

      {mode === 'stage' && (
        <rect x="0" y="0" width="160" height="160" fill={`url(#${uid}-halo)`} opacity="0.55" />
      )}
      {mode === 'stage' && <ellipse cx="80" cy="136" rx="42" ry="12" fill="#020617" opacity="0.55" />}

      <g className={`us-state-${state} ${family === 'building' || family === 'spell' ? 'rig-fixed' : ''}`}>
        <g transform={`translate(80, 88) scale(${fit})`}>
          {inner}
          {state === 'attack' && (
            isWave ? (
              <g transform="scale(0.62)">
                <WaveAttackFx cardId={cardId} nonce={nonce ?? 1} />
              </g>
            ) : (
              <RigFx family={family} accent={accent} light={light} />
            )
          )}
        </g>
      </g>
    </svg>
  );
};

const RigFx: React.FC<{ family: Family; accent: string; light: string }> = ({ family, accent, light }) => {
  if (family === 'heal') {
    return (
      <>
        <circle className="us-shock" r="26" fill="none" stroke={light} strokeWidth="2.4" />
        <circle className="us-shock" r="18" fill="none" stroke={accent} strokeWidth="2" />
        <circle className="us-flash" cy="-14" r="10" fill="#86efac" opacity="0.9" />
      </>
    );
  }
  if (family === 'spell' || family === 'building') {
    return (
      <>
        <circle className="us-flash" cy="-30" r="14" fill={light} opacity="0.9" />
        <circle className="us-shock" cy="-30" r="20" fill="none" stroke={accent} strokeWidth="2.6" />
      </>
    );
  }
  if (family === 'melee') {
    return (
      <>
        <path className="us-slash" d="M26,-30 A 44 44 0 0 1 24,26" fill="none" stroke={light} strokeWidth="7" strokeLinecap="round" />
        <path className="us-slash" d="M28,-24 A 38 38 0 0 1 26,20" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle className="us-flash" cx="30" cy="0" r="12" fill="#ffffff" opacity="0.85" />
      </>
    );
  }
  if (family === 'beam') {
    return (
      <>
        <rect className="us-beam" x="28" y="-3" width="48" height="6" rx="3" fill={accent} opacity="0.9" />
        <rect className="us-beam" x="28" y="-1" width="48" height="2" fill="#ffffff" />
        <circle className="us-flash" cx="76" cy="0" r="9" fill={light} opacity="0.9" />
      </>
    );
  }
  if (family === 'artillery') {
    return (
      <>
        <circle className="us-flash" cx="52" cy="-20" r="14" fill={light} opacity="0.9" />
        <circle className="us-shock" cx="52" cy="-20" r="18" fill="none" stroke={accent} strokeWidth="2.4" />
      </>
    );
  }
  if (family === 'splash') {
    return (
      <>
        <circle className="us-flash" cx="50" cy="0" r="18" fill={accent} opacity="0.85" />
        <circle className="us-shock" cx="50" cy="0" r="24" fill="none" stroke={light} strokeWidth="2.4" />
      </>
    );
  }
  if (family === 'ranged') {
    return (
      <>
        <rect className="us-beam" x="26" y="-2" width="46" height="4" rx="2" fill={accent} opacity="0.9" />
        <circle className="us-flash" cx="72" cy="0" r="8" fill={light} opacity="0.9" />
      </>
    );
  }
  return (
    <>
      <circle className="us-flash" r="16" fill={light} opacity="0.85" />
      <circle className="us-shock" r="22" fill="none" stroke={accent} strokeWidth="2.4" />
    </>
  );
};

const RigBody: React.FC<{
  cardId: CardId;
  uid: string;
  accent: string;
  dark: string;
  mid: string;
  light: string;
}> = ({ cardId, uid, accent, dark, mid, light }) => {
  const bodyFill = `url(#${uid}-body)`;
  const plateFill = `url(#${uid}-plate)`;
  const coreFill = `url(#${uid}-core)`;

  if (cardId === 'fighter') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <path d="M-34,-20 A 36 36 0 0 0 -34,22" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" opacity="0.55" />
          <g transform="translate(8, -6)">
            <g className="us-swing">
              <rect x="10" y="-2.5" width="30" height="5" rx="2.5" fill={light} stroke={accent} strokeWidth="1.2" />
              <polygon points="40,-5 54,0 40,5" fill="#ffffff" />
              <rect x="4" y="-7" width="7" height="14" rx="2" fill={dark} stroke={accent} strokeWidth="1" />
            </g>
          </g>
          <polygon points="-24,-18 -8,-26 4,-14 -6,4 -26,0" fill={plateFill} stroke={dark} strokeWidth="2" />
          <polygon points="24,-18 8,-26 -4,-14 6,4 26,0" fill={plateFill} stroke={dark} strokeWidth="2" />
          <polygon points="0,-28 22,-15 20,14 0,28 -20,14 -22,-15" fill={bodyFill} stroke={light} strokeWidth="2" />
          <polygon points="0,-16 13,-9 13,8 0,17 -13,8 -13,-9" fill={dark} opacity="0.6" />
          <polygon points="4,-10 16,-5 4,2" fill={light} />
          <circle cx="0" cy="6" r="5" fill={accent} opacity="0.9" />
          <circle cx="0" cy="6" r="2.4" fill="#ffffff" />
        </g>
      </g>
    );
  }

  if (cardId === 'archer') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="42" fill={`url(#${uid}-halo)`} />
          <path d="M32,-30 C52,-14 52,14 32,30" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M32,-30 C50,-12 50,12 32,30" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
          <line x1="32" y1="-30" x2="14" y2="0" stroke={light} strokeWidth="1.2" />
          <line x1="32" y1="30" x2="14" y2="0" stroke={light} strokeWidth="1.2" />
          <line x1="8" y1="0" x2="52" y2="0" stroke={light} strokeWidth="2" strokeLinecap="round" />
          <polygon points="52,0 44,-3 44,3" fill="#ffffff" />
          <polygon points="0,-26 16,-16 14,12 0,24 -14,12 -16,-16" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <polygon points="2,-18 12,-12 10,4 2,12 -8,4 -10,-12" fill={dark} opacity="0.55" />
          <polygon points="0,-34 14,-26 6,-18 -8,-26" fill={light} stroke={accent} strokeWidth="1.4" />
          <circle cx="2" cy="-26" r="2.4" fill="#ffffff" />
          <path d="M-14,-6 L-26,-14 L-24,-2 Z" fill={accent} opacity="0.85" />
        </g>
      </g>
    );
  }

  if (cardId === 'bulwark') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-halo)`} />
          <polygon points="6,-32 22,-24 20,16 6,28 -8,16 -10,-24" fill={bodyFill} stroke={light} strokeWidth="2" />
          <polygon points="2,-24 14,-18 12,4 2,12 -8,4 -10,-18" fill={dark} opacity="0.6" />
          <polygon points="4,-36 18,-30 12,-20 -2,-26" fill={light} stroke={accent} strokeWidth="1.4" />
          <g transform="translate(-6, 2)">
            <g className="us-swing">
              <path d="M-26,-34 H22 Q28,-34 28,-26 V16 Q28,34 0,44 Q-28,34 -28,16 V-26 Q-28,-34 -22,-34 Z" fill={plateFill} stroke={dark} strokeWidth="3" />
              <path d="M-18,-24 H16 V12 Q16,26 0,32 Q-16,26 -16,12 Z" fill={dark} opacity="0.5" />
              <polygon points="0,-18 10,-10 0,6 -10,-10" fill={light} />
              <circle cx="0" cy="-10" r="3" fill="#ffffff" />
            </g>
          </g>
          <polygon points="-26,-12 -36,-4 -32,10 -22,4" fill={accent} opacity="0.7" />
        </g>
      </g>
    );
  }

  if (cardId === 'swarm') {
    const drones = [
      { x: -18, y: -10, s: 0.9, d: '0s' },
      { x: 18, y: -12, s: 0.9, d: '0.18s' },
      { x: -14, y: 16, s: 0.8, d: '0.36s' },
      { x: 16, y: 14, s: 0.85, d: '0.54s' },
    ];
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          {drones.map((d, i) => (
            <g key={i} transform={`translate(${d.x}, ${d.y}) scale(${d.s})`}>
              <g className="us-float" style={{ animationDelay: d.d }}>
                <polygon points="-10,4 0,14 10,4 0,-2" fill={dark} opacity="0.8" />
                <polygon points="18,0 2,-12 -14,0 2,12" fill={bodyFill} stroke={light} strokeWidth="1.6" />
                <polygon points="12,0 2,-6 -6,0 2,6" fill={accent} opacity="0.9" />
                <circle cx="2" cy="0" r="2.6" fill="#ffffff" />
                <circle cx="-6" cy="-10" r="4" fill={light} opacity="0.35" />
                <circle cx="-6" cy="10" r="4" fill={light} opacity="0.35" />
              </g>
            </g>
          ))}
        </g>
      </g>
    );
  }

  if (cardId === 'medic') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <g className="us-spin">
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`rotate(${i * 120})`}>
                <line x1="0" y1="0" x2="34" y2="-10" stroke={dark} strokeWidth="4" strokeLinecap="round" />
                <circle cx="36" cy="-11" r="7" fill={dark} stroke={accent} strokeWidth="2" />
                <circle cx="36" cy="-11" r="3" fill={light} opacity="0.7" />
              </g>
            ))}
          </g>
          <polygon points="0,-26 18,-15 18,15 0,26 -18,15 -18,-15" fill={bodyFill} stroke={light} strokeWidth="2.2" />
          <rect x="-3.6" y="-16" width="7.2" height="32" rx="2" fill="#ffffff" opacity="0.92" />
          <rect x="-16" y="-3.6" width="32" height="7.2" rx="2" fill="#ffffff" opacity="0.92" />
          <circle cx="0" cy="0" r="6" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'valkyrie') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-halo)`} />
          {[-1, 1].map((side) => (
            <path
              key={side}
              d={`M${side * 6},-16 L${side * 40},-34 L${side * 30},-8 L${side * 42},4 L${side * 8},10 Z`}
              fill={plateFill}
              stroke={light}
              strokeWidth="1.6"
              opacity="0.9"
            />
          ))}
          <g transform="translate(10, -2)">
            <g className="us-swing">
              <line x1="-4" y1="-30" x2="30" y2="26" stroke={light} strokeWidth="3.4" strokeLinecap="round" />
              <path d="M22,20 Q40,28 38,44 Q26,34 18,34 Z" fill={accent} stroke="#ffffff" strokeWidth="1.2" />
              <path d="M2,-34 Q-14,-22 -6,-8 Q4,-18 10,-16 Z" fill={accent} stroke="#ffffff" strokeWidth="1.2" />
            </g>
          </g>
          <polygon points="0,-26 20,-14 16,16 0,28 -16,16 -20,-14" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <polygon points="0,-16 12,-8 8,10 0,16 -8,10 -12,-8" fill={dark} opacity="0.6" />
          <circle cx="0" cy="0" r="5" fill="#fde047" />
          <circle cx="0" cy="0" r="2" fill="#ffffff" />
        </g>
      </g>
    );
  }

  if (cardId === 'stalker') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="42" fill={`url(#${uid}-halo)`} />
          <path d="M0,-32 C22,-28 26,-4 18,26 L0,38 L-18,26 C-26,-4 -22,-28 0,-32 Z" fill={bodyFill} stroke={accent} strokeWidth="2" opacity="0.95" />
          <path d="M0,-28 C14,-24 18,-8 12,16 L0,30 L-12,16 C-18,-8 -14,-24 0,-28 Z" fill={dark} opacity="0.65" />
          <path d="M0,-34 C14,-34 22,-24 20,-14 L0,-18 L-20,-14 C-22,-24 -14,-34 0,-34 Z" fill={dark} stroke={accent} strokeWidth="1.6" />
          <rect x="-9" y="-26" width="6" height="3" rx="1.5" fill={light} />
          <rect x="3" y="-26" width="6" height="3" rx="1.5" fill={light} />
          <g className="us-wand">
            <path d="M18,-6 Q30,4 26,18" fill="none" stroke={light} strokeWidth="3" strokeLinecap="round" />
            <path d="M-18,-6 Q-30,4 -26,18" fill="none" stroke={light} strokeWidth="3" strokeLinecap="round" />
            <polygon points="24,18 30,16 27,23" fill="#ffffff" />
            <polygon points="-24,18 -30,16 -27,23" fill="#ffffff" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'cryomage') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          {[0, 1, 2].map((i) => {
            const a = (Math.PI * 2 * i) / 3 + 0.4;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 32}, ${Math.sin(a) * 26})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.3}s` }}>
                  <polygon points="0,-6 5,0 0,6 -5,0" fill={light} stroke={accent} strokeWidth="1" />
                </g>
              </g>
            );
          })}
          <path d="M14,0 C12,-18 -8,-24 -18,-14 L-30,-6 L-20,0 L-30,6 L-18,14 C-8,24 12,18 14,0 Z" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <polygon points="0,-30 8,-40 16,-30 16,-18 -16,-18 -16,-30" fill={dark} stroke={accent} strokeWidth="1.6" />
          <rect x="-9" y="-28" width="18" height="6" rx="3" fill={light} opacity="0.35" />
          <circle cx="-4" cy="-25" r="1.8" fill="#ffffff" />
          <circle cx="4" cy="-25" r="1.8" fill="#ffffff" />
          <g transform="translate(4, -2)">
            <g className="us-wand">
              <line x1="0" y1="0" x2="44" y2="-14" stroke={light} strokeWidth="3" strokeLinecap="round" />
              <circle cx="48" cy="-15" r="8" fill={`url(#${uid}-core)`} />
              <circle cx="48" cy="-15" r="3" fill="#ffffff" />
              <polygon points="54,-30 62,-15 54,0 46,-15" fill="none" stroke={accent} strokeWidth="1.4" opacity="0.8" />
            </g>
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'mortar') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <rect x="-34" y="6" width="68" height="20" rx="10" fill={dark} stroke={accent} strokeWidth="2" />
          {[-24, -12, 0, 12, 24].map((x) => (
            <circle key={x} cx={x} cy="16" r="4.4" fill={mid} stroke={dark} strokeWidth="1" />
          ))}
          <rect x="-22" y="-12" width="44" height="22" rx="5" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <g transform="translate(-4, -10)">
            <g className="us-wand">
              <rect x="0" y="-5" width="46" height="10" rx="5" fill={dark} stroke={light} strokeWidth="1.6" transform="rotate(-36)" />
              <rect x="34" y="-10" width="10" height="20" rx="3" fill={accent} transform="rotate(-36)" />
            </g>
          </g>
          <circle cx="0" cy="-4" r="8" fill={dark} stroke={accent} strokeWidth="2" />
          <circle cx="0" cy="-4" r="3" fill={light} />
          <path d="M18,-14 L29,-26" stroke={light} strokeWidth="2" />
          <circle cx="30" cy="-28" r="3" fill="#fde68a" />
        </g>
      </g>
    );
  }

  if (cardId === 'interceptor') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-halo)`} />
          <g className="us-jet">
            <polygon points="-20,-8 -56,-2 -20,4" fill={accent} opacity="0.8" />
            <polygon points="-20,6 -56,2 -20,-2" fill={light} opacity="0.8" />
          </g>
          <polygon points="48,0 22,-9 8,-26 -4,-26 -2,-8 -24,-4 -30,0 -24,4 -2,8 -4,26 8,26 22,9" fill={bodyFill} stroke={light} strokeWidth="2" />
          <polygon points="-24,-4 4,-8 6,0 4,8 -24,4 -30,0" fill={dark} opacity="0.55" />
          <polygon points="30,0 12,-5 12,5" fill={accent} />
          <circle cx="34" cy="0" r="4" fill="#ffffff" />
          <line x1="-6" y1="-22" x2="14" y2="-10" stroke={light} strokeWidth="2" />
          <line x1="-6" y1="22" x2="14" y2="10" stroke={light} strokeWidth="2" />
        </g>
      </g>
    );
  }

  if (cardId === 'sniper') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="44" fill={`url(#${uid}-halo)`} />
          <g transform="translate(2, -4)">
            <g className="us-lance" style={{ transformOrigin: '20% 50%' }}>
              <rect x="-16" y="-6" width="58" height="4.5" rx="2" fill={dark} stroke={light} strokeWidth="1" />
              <rect x="-16" y="2" width="58" height="4.5" rx="2" fill={dark} stroke={light} strokeWidth="1" />
              <rect x="6" y="-2" width="34" height="4" fill={accent} />
              <rect x="10" y="-1" width="28" height="2" fill="#ffffff" />
              <polygon points="44,-8 54,0 44,8" fill={light} />
              <circle cx="6" cy="0" r="5" fill={dark} stroke={accent} strokeWidth="1.6" />
            </g>
          </g>
          <polygon points="-18,-18 2,-24 18,-12 16,14 0,24 -18,14" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <polygon points="-10,-12 4,-16 12,-8 8,6 -6,10 -14,2" fill={dark} opacity="0.55" />
          <circle cx="0" cy="-4" r="3" fill="#ffffff" />
          <line x1="-10" y1="16" x2="-24" y2="28" stroke={dark} strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="16" x2="20" y2="28" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'golem' || cardId === 'golemite') {
    const big = cardId === 'golem';
    const s = big ? 1 : 0.74;
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r={big ? 52 : 40} fill={`url(#${uid}-halo)`} />
          <g transform={`scale(${s})`}>
            <polygon points="-38,-14 -24,-22 -16,-8 -20,10 -34,14 -42,0" fill="#475569" stroke={light} strokeWidth="2.4" />
            <polygon points="38,-14 24,-22 16,-8 20,10 34,14 42,0" fill="#475569" stroke={light} strokeWidth="2.4" />
            <polygon points="-34,2 -26,-2 -24,8 -32,11" fill={accent} opacity="0.85" />
            <polygon points="34,2 26,-2 24,8 32,11" fill={accent} opacity="0.85" />
            <polygon points="0,-36 25,-20 22,16 0,38 -22,16 -25,-20" fill="#1e293b" stroke={accent} strokeWidth="2.6" />
            <path d="M-16,-20 L0,-6 L16,-20 M-12,14 L0,2 L12,14" stroke={accent} strokeWidth="2.2" fill="none" />
            <polygon points="-16,-40 -24,-56 -8,-46" fill={accent} />
            <polygon points="16,-40 24,-56 8,-46" fill={accent} />
            <polygon points="0,-12 12,0 0,13 -12,0" fill={coreFill} />
            <polygon points="0,-6 6,0 0,6 -6,0" fill="#ffffff" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'leviathan') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-halo)`} />
          {[-1, 1].map((side) => (
            <g key={side}>
              {[0, 1].map((i) => (
                <g key={i} transform={`translate(${-20 + i * 26}, ${side * 20})`}>
                  <g className="us-leg" style={{ animationDelay: `${i * 0.25 + (side > 0 ? 0.12 : 0)}s` }}>
                    <path d="M0,0 L6,14 L0,24" fill="none" stroke={dark} strokeWidth="5" strokeLinecap="round" />
                  </g>
                </g>
              ))}
            </g>
          ))}
          <g className="us-wand">
            <path d="M-26,10 Q-40,4 -44,-6 Q-34,-2 -28,-8" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <path d="M26,10 Q40,4 44,-6 Q34,-2 28,-8" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          </g>
          <ellipse rx="32" ry="24" fill={bodyFill} stroke={light} strokeWidth="2.4" />
          <path d="M-24,-6 Q0,-16 24,-6" fill="none" stroke={dark} strokeWidth="1.6" />
          <path d="M-26,6 Q0,-4 26,6" fill="none" stroke={dark} strokeWidth="1.6" />
          <path d="M32,-8 Q46,-14 48,-4 Q40,4 30,2 Z" fill={dark} stroke={accent} strokeWidth="1.6" />
          <circle cx="40" cy="-6" r="2.4" fill="#fde68a" />
          <circle cx="42" cy="0" r="2.4" fill="#fde68a" />
          <path d="M-30,-10 Q-38,-22 -44,-18 Q-38,-12 -34,-4" fill={accent} opacity="0.7" />
        </g>
      </g>
    );
  }

  if (cardId === 'dreadnought') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="54" fill={`url(#${uid}-halo)`} />
          <g className="us-jet">
            <polygon points="-26,6 -62,12 -26,18" fill={accent} opacity="0.7" />
            <polygon points="-26,2 -46,6 -26,10" fill={light} opacity="0.8" />
          </g>
          {[-1, 1].map((side) => (
            <g key={side} transform={`translate(-6, ${side * 34})`}>
              <rect x="-16" y="-3" width="26" height="6" fill={dark} />
              <g className="us-wheel">
                <circle r="13" fill={dark} stroke={accent} strokeWidth="2.2" />
                <circle r="6" fill={accent} opacity="0.8" />
                <circle r="2.4" fill="#ffffff" />
              </g>
              <circle r="18" fill="none" stroke={light} strokeWidth="1.2" opacity="0.45" />
            </g>
          ))}
          <polygon points="40,0 22,-14 6,-20 -20,-16 -32,-6 -32,6 -20,16 6,20 22,14" fill={bodyFill} stroke={light} strokeWidth="2.2" />
          <polygon points="-20,-16 4,-20 12,-8 -8,-2 -22,0" fill={dark} opacity="0.45" />
          <rect x="-6" y="-9" width="24" height="18" rx="4" fill={dark} stroke={accent} strokeWidth="1.6" />
          <polygon points="6,-4 12,0 6,4 0,0" fill={light} />
          <polygon points="40,0 28,-7 28,7" fill={accent} />
          <polygon points="-30,-6 -42,-16 -28,-14" fill={accent} />
          <polygon points="-30,6 -42,16 -28,14" fill={accent} />
          <rect x="-18" y="-4" width="8" height="8" rx="2" fill={`url(#${uid}-core)`} />
        </g>
      </g>
    );
  }

  if (cardId === 'imp') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="40" fill={`url(#${uid}-halo)`} />
          {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={Math.cos(a) * 20}
                y1={Math.sin(a) * 20}
                x2={Math.cos(a) * 30}
                y2={Math.sin(a) * 30}
                stroke={dark}
                strokeWidth="3.4"
                strokeLinecap="round"
              />
            );
          })}
          <circle r="22" fill={bodyFill} stroke={light} strokeWidth="2.2" />
          <circle r="14" fill={dark} opacity="0.35" />
          <circle cx="7" cy="0" r="7" fill="#fff7ed" />
          <circle cx="9" cy="0" r="3.2" fill={dark} />
          <g className="us-core">
            <circle cx="-2" cy="-30" r="6" fill={coreFill} />
            <circle cx="-2" cy="-30" r="2.4" fill="#ffffff" />
          </g>
          <path d="M-8,-20 C-14,-32 -6,-38 0,-44" fill="none" stroke={mid} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'pylon') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.4s' }}>
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <polygon points="-32,26 -22,14 22,14 32,26 22,38 -22,38" fill={mid} stroke={light} strokeWidth="2" />
          <polygon points="-20,14 -12,4 12,4 20,14 12,22 -12,22" fill={bodyFill} stroke={accent} strokeWidth="1.6" />
          <g className="us-spin">
            <ellipse rx="21" ry="7" cy="-8" fill="none" stroke={light} strokeWidth="2.4" opacity="0.9" />
          </g>
          <ellipse rx="14" ry="4.6" cy="-18" fill="none" stroke={accent} strokeWidth="2" />
          <polygon points="0,-54 14,-34 0,-14 -14,-34" fill={coreFill} />
          <polygon points="0,-46 7,-34 0,-24 -7,-34" fill="#ffffff" />
          <path d="M-30,-24 L-18,-30 L-24,-18" fill="none" stroke={light} strokeWidth="2" />
          <path d="M30,-24 L18,-30 L24,-18" fill="none" stroke={light} strokeWidth="2" />
          <path d="M-30,-24 L-18,-30 L-24,-18" fill="none" stroke={light} strokeWidth="1.6" />
          <path d="M30,-24 L18,-30 L24,-18" fill="none" stroke={light} strokeWidth="1.6" />
        </g>
      </g>
    );
  }

  if (cardId === 'crossbow') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.6s' }}>
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <polygon points="-30,26 -20,14 20,14 30,26 20,38 -20,38" fill={dark} stroke={accent} strokeWidth="2" />
          <rect x="-8" y="6" width="16" height="16" rx="4" fill={bodyFill} stroke={accent} strokeWidth="1.6" />
          <g transform="translate(0, -6)">
            <g className="us-wand">
              <path d="M-30,4 Q0,-28 30,4" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
              <line x1="-30" y1="4" x2="0" y2="12" stroke={light} strokeWidth="1.2" />
              <line x1="30" y1="4" x2="0" y2="12" stroke={light} strokeWidth="1.2" />
              <line x1="0" y1="12" x2="0" y2="-18" stroke={light} strokeWidth="2.4" strokeLinecap="round" />
              <polygon points="0,-26 4,-16 -4,-16" fill="#ffffff" />
              <circle cx="0" cy="12" r="3.4" fill="#ffffff" />
            </g>
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'drill') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.2s' }}>
        <g className="us-rig">
          <circle r="44" fill={`url(#${uid}-halo)`} />
          <path d="M-24,28 L-14,10 M24,28 L14,10 M0,32 L0,12" stroke={dark} strokeWidth="5" strokeLinecap="round" />
          <rect x="-20" y="-10" width="40" height="24" rx="5" fill={bodyFill} stroke={accent} strokeWidth="2" />
          <rect x="-10" y="-24" width="20" height="16" rx="3" fill={dark} stroke={light} strokeWidth="1.4" />
          <circle cx="0" cy="-16" r="4" fill={accent} />
          <g transform="translate(0, 14)">
            <g className="us-wheel" style={{ animationDuration: '0.9s' }}>
              <polygon points="0,0 10,6 10,18 0,24 -10,18 -10,6" fill={dark} stroke={light} strokeWidth="1.4" />
              <polygon points="0,4 5,8 5,16 0,20 -5,16 -5,8" fill={accent} opacity="0.8" />
            </g>
          </g>
          <circle className="us-smoke" cx="-24" cy="22" r="6" fill={mid} opacity="0.3" />
        </g>
      </g>
    );
  }

  if (cardId === 'reactor') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.8s' }}>
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-halo)`} />
          <polygon points="0,-38 30,-22 30,20 0,38 -30,20 -30,-22" fill={dark} stroke={accent} strokeWidth="2.6" />
          <circle r="24" fill={coreFill} />
          <circle r="24" fill="none" stroke={light} strokeWidth="1.6" opacity="0.7" />
          <g className="us-spin">
            <polygon points="0,-30 8,-14 0,-4 -8,-14" fill={light} opacity="0.9" />
            <polygon points="0,30 8,14 0,4 -8,14" fill={accent} opacity="0.9" />
          </g>
          <polygon points="0,-10 8,0 0,10 -8,0" fill="#ffffff" />
          <circle className="us-core" cy="-14" r="5" fill={light} />
        </g>
      </g>
    );
  }

  if (cardId === 'orb') {
    return (
      <g className="us-bob" style={{ animationDuration: '2.4s' }}>
        <g className="us-rig">
          <circle r="52" fill={`url(#${uid}-halo)`} />
          <g className="us-jet">
            <polygon points="-14,-20 -56,-34 -50,-18 -62,0 -48,10 -56,28 -14,20" fill={accent} opacity="0.55" />
          </g>
          <circle r="24" fill={coreFill} />
          <circle r="15" fill="#ffffff" />
          <circle r="24" fill="none" stroke={light} strokeWidth="1.6" strokeDasharray="4 6" opacity="0.7" />
          <circle r="34" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.4" />
        </g>
      </g>
    );
  }

  if (cardId === 'frost') {
    return (
      <g className="us-bob" style={{ animationDuration: '3s' }}>
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-halo)`} />
          {[0, 60, 120].map((deg) => (
            <g key={deg} transform={`rotate(${deg})`}>
              <line x1="0" y1="-36" x2="0" y2="36" stroke={light} strokeWidth="3" strokeLinecap="round" />
              <polyline points="-7,-24 0,-16 7,-24" fill="none" stroke="#ffffff" strokeWidth="2.2" />
              <polyline points="-7,24 0,16 7,24" fill="none" stroke="#ffffff" strokeWidth="2.2" />
            </g>
          ))}
          <polygon points="0,-18 15,-9 15,9 0,18 -15,9 -15,-9" fill={accent} stroke="#ffffff" strokeWidth="2" />
          <circle className="us-core" r="6" fill="#ffffff" />
        </g>
      </g>
    );
  }

  if (cardId === 'log') {
    return (
      <g className="us-bob" style={{ animationDuration: '2.6s' }}>
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-halo)`} />
          <g className="us-streak">
            <rect x="-70" y="-8" width="24" height="3" rx="1.5" fill={light} />
            <rect className="us-streak-2" x="-64" y="10" width="20" height="2.4" rx="1.2" fill={accent} />
          </g>
          <g className="us-wheel" style={{ animationDuration: '2.2s' }}>
            <rect x="-30" y="-16" width="60" height="32" rx="16" fill={bodyFill} stroke={dark} strokeWidth="2.4" />
            <line x1="-12" y1="-14" x2="-12" y2="14" stroke={dark} strokeWidth="1.4" opacity="0.6" />
            <line x1="0" y1="-14" x2="0" y2="14" stroke={dark} strokeWidth="1.4" opacity="0.6" />
            <line x1="12" y1="-14" x2="12" y2="14" stroke={dark} strokeWidth="1.4" opacity="0.6" />
            <circle cx="-30" cy="0" r="15" fill={light} stroke={dark} strokeWidth="2" />
            <circle cx="-30" cy="0" r="6" fill={dark} />
            <circle cx="30" cy="0" r="15" fill={light} stroke={dark} strokeWidth="2" />
            <circle cx="30" cy="0" r="6" fill={dark} />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'haste') {
    return (
      <g className="us-bob" style={{ animationDuration: '2.2s' }}>
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-halo)`} />
          <g className="us-spin" style={{ animationDuration: '6s' }}>
            <circle r="34" fill="none" stroke={accent} strokeWidth="3" strokeDasharray="12 8" opacity="0.9" />
          </g>
          <circle r="22" fill="none" stroke={light} strokeWidth="1.2" opacity="0.5" />
          <polyline points="-16,10 0,-8 16,10" fill="none" stroke={light} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="-16,-4 0,-22 16,-4" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="us-core" r="5" fill="#ffffff" />
        </g>
      </g>
    );
  }

  if (cardId === 'flak') {
    return (
      <g className="us-bob" style={{ animationDuration: '2.8s' }}>
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-halo)`} />
          <g className="us-streak">
            <line x1="-54" y1="18" x2="-18" y2="4" stroke={accent} strokeWidth="2.4" strokeDasharray="5 6" />
            <line x1="-50" y1="30" x2="-14" y2="14" stroke={light} strokeWidth="1.8" strokeDasharray="4 6" />
          </g>
          {[
            { x: -6, y: -6, r: 10 },
            { x: 10, y: 6, r: 7 },
            { x: -2, y: 14, r: 6 },
          ].map((b, i) => (
            <g key={i} className="us-float" style={{ animationDelay: `${i * 0.2}s` }}>
              <circle cx={b.x} cy={b.y} r={b.r + 4} fill={accent} opacity="0.18" />
              <circle cx={b.x} cy={b.y} r={b.r} fill={bodyFill} stroke={light} strokeWidth="1.6" />
              <circle cx={b.x + b.r * 0.3} cy={b.y - b.r * 0.3} r={b.r * 0.35} fill="#ffffff" />
            </g>
          ))}
          <circle r="30" fill="none" stroke={accent} strokeWidth="1.4" strokeDasharray="4 7" opacity="0.7" />
        </g>
      </g>
    );
  }

  if (cardId === 'glitch') {
    return (
      <g className="us-bob" style={{ animationDuration: '2.6s' }}>
        <g className="us-rig">
          <circle r="52" fill={`url(#${uid}-halo)`} />
          <g className="us-spin" style={{ animationDuration: '7s' }}>
            <circle r="40" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="4 9" opacity="0.8" />
            <circle r="32" fill="none" stroke={light} strokeWidth="1" strokeDasharray="2 10" opacity="0.6" />
          </g>
          <polygon points="0,-40 34,-20 34,20 0,40 -34,20 -34,-20" fill={bodyFill} stroke={accent} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="0,-28 22,-14 22,14 0,28 -22,14 -22,-14" fill={dark} stroke={light} strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="0,-16 12,-8 12,8 0,16 -12,8 -12,-8" fill="none" stroke={accent} strokeWidth="1.8" />
          <path d="M0,-32 L-6,-14 L6,-6 L-3,10 L6,24 L0,34" fill="none" stroke="#22d3ee" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="0,-8 7,-2 0,8 -7,-2" fill="#ffffff" />
          {[
            { x: -26, y: -30 },
            { x: 24, y: -26 },
            { x: 30, y: 18 },
            { x: -28, y: 22 },
            { x: 8, y: 34 },
          ].map((p, i) => (
            <g key={i} className="us-float" style={{ animationDelay: `${i * 0.22}s` }}>
              <rect x={p.x} y={p.y} width={3 + (i % 3)} height={3 + (i % 2)} fill={i % 2 === 0 ? '#22d3ee' : '#e879f9'} />
            </g>
          ))}
          <circle className="us-core" r="6" fill="#ffffff" />
        </g>
      </g>
    );
  }

  return null;
};

export default UnitRig;