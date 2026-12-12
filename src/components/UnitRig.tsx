import React, { useId } from 'react';
import { CARDS } from '../game/constants';
import type { CardId, Team } from '../game/types';
import { WAVE_RIG_IDS, WaveAttackFx, WaveFigure } from './WaveRigs';

/**
 * Единый SVG-риг для всех карт: Idle / Move / Attack.
 *
 * Модели нарисованы в одном масштабе (viewBox 160×160, центр 80/88), поэтому
 * превью в коллекции, карточке и витрине выглядят одинаково. Анимации — CSS-классы
 * us-* из index.css; SVG не перерисовывается при смене состояния.
 */
/** Second accent per old card: armor plates and weapons use it, so models read as two-tone. */
const TRIM: Partial<Record<CardId, string>> = {
  fighter: '#facc15',
  archer: '#f0abfc',
  bulwark: '#e2e8f0',
  swarm: '#a3e635',
  medic: '#ffffff',
  valkyrie: '#facc15',
  stalker: '#e879f9',
  cryomage: '#22d3ee',
  mortar: '#fbbf24',
  interceptor: '#22d3ee',
  sniper: '#c084fc',
  golem: '#fbbf24',
  golemite: '#fbbf24',
  leviathan: '#2dd4bf',
  dreadnought: '#facc15',
  imp: '#fb923c',
  pylon: '#22d3ee',
  crossbow: '#fbbf24',
  drill: '#facc15',
  reactor: '#34d399',
  orb: '#fdba74',
  frost: '#7dd3fc',
  log: '#d97706',
  haste: '#f0abfc',
};

export type RigState = 'idle' | 'move' | 'attack';
export type RigMode = 'stage' | 'thumb' | 'sprite';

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
const midOf = (c: string) => mix(c, '#0b1220', 0.24);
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
  /** Сторона: тонкое кольцо и подсветка ауры в цвете команды (как на поле боя). */
  team?: Team;
}

export const UnitRig: React.FC<UnitRigProps> = ({ cardId, state = 'idle', mode = 'stage', className, nonce, team }) => {
  const uid = useId().replace(/:/g, '');
  const def = CARDS[cardId];
  const accent = def.accent;
  const dark = darkOf(accent);
  const mid = midOf(accent);
  const light = lightOf(accent);
  const family = familyOf(cardId);
  const isWave = WAVE_SET.has(cardId);
  const trim = TRIM[cardId] ?? accent;
  const trimLight = lightOf(trim);
  const trimDark = darkOf(trim);

  const inner = isWave ? (
    <g transform="scale(0.62)">
      <WaveFigure cardId={cardId} uid={uid} />
    </g>
  ) : (
    <RigBody cardId={cardId} uid={uid} accent={accent} dark={dark} light={light} trim={trim} />
  );

  const viewBox = mode === 'thumb' ? '24 34 112 112' : '0 0 160 160';
  const fit = (mode === 'stage' ? 1.08 : 1) * (RIG_SCALE[cardId] ?? 1);
  const teamColor = team === 'red' ? '#fb7185' : '#38bdf8';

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
        <linearGradient id={`${uid}-trim`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={trimLight} />
          <stop offset="55%" stopColor={trim} />
          <stop offset="100%" stopColor={trimDark} />
        </linearGradient>
        <linearGradient id={`${uid}-metal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="45%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={`${uid}-shade`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0b1220" stopOpacity="0" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={`${uid}-edge`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
          <stop offset="55%" stopColor={accent} stopOpacity="0.12" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>

      {mode === 'stage' && (
        <rect x="0" y="0" width="160" height="160" fill={`url(#${uid}-halo)`} opacity="0.55" />
      )}
      {mode === 'stage' && <ellipse cx="80" cy="136" rx="42" ry="12" fill="#020617" opacity="0.14" />}

      <g className={`us-state-${state} ${family === 'building' || family === 'spell' ? 'rig-fixed' : ''}`}>
        <g transform={`translate(80, 88) scale(${fit})`}>
          {team && mode !== 'sprite' && (
            <g>
              <ellipse cy="34" rx="30" ry="9" fill={teamColor} opacity="0.16" />
              <ellipse cy="34" rx="30" ry="9" fill="none" stroke={teamColor} strokeWidth="1.8" opacity="0.75" />
            </g>
          )}
          {inner}
          {state === 'attack' && (
            isWave ? (
              <g transform="scale(0.62)">
                <WaveAttackFx cardId={cardId} nonce={nonce ?? 1} />
              </g>
            ) : (
              <RigFx cardId={cardId} family={family} accent={accent} light={light} />
            )
          )}
        </g>
      </g>
    </svg>
  );
};

const RigFx: React.FC<{ cardId: CardId; family: Family; accent: string; light: string }> = ({ cardId, family, accent, light }) => {
  if (cardId === 'pylon') {
    return (
      <>
        <path className="us-beam" d="M8,-46 L44,-52 L60,-46 L44,-40 L8,-38 Z" fill={light} opacity="0.85" />
        <path className="us-beam" d="M8,-46 L60,-52 L70,-44" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle className="us-flash" cy="-48" r="12" fill="#ffffff" />
        <circle className="us-shock" cy="-44" r="22" fill="none" stroke={accent} strokeWidth="2.2" />
      </>
    );
  }
  if (cardId === 'crossbow') {
    return (
      <>
        <rect className="us-beam" x="18" y="-4" width="56" height="5" rx="2.5" fill={light} />
        <polygon className="us-beam" points="78,-8 90,0 78,8" fill="#ffffff" />
        <circle className="us-flash" cx="20" cy="6" r="9" fill={accent} />
        <path className="us-shock" d="M-18,8 Q0,-4 18,8" fill="none" stroke={light} strokeWidth="1.6" />
      </>
    );
  }
  if (cardId === 'drill') {
    return (
      <>
        <circle className="us-shock" cy="22" r="18" fill="none" stroke={light} strokeWidth="3" />
        <circle className="us-shock" cy="22" r="30" fill="none" stroke={accent} strokeWidth="2" />
        <circle className="us-flash" cy="22" r="12" fill={light} opacity="0.9" />
        {[-18, -6, 6, 18].map((x) => (
          <rect key={x} x={x} y="10" width="4" height="4" fill="#facc15" opacity="0.8" />
        ))}
      </>
    );
  }
  if (cardId === 'reactor') {
    return (
      <>
        <circle className="us-shock" r="26" fill="none" stroke={light} strokeWidth="2.6" />
        <circle className="us-shock" r="36" fill="none" stroke={accent} strokeWidth="2" />
        <circle className="us-flash" r="14" fill="#ffffff" opacity="0.9" />
        <polygon className="us-float" points="-34,-20 -26,-26 -22,-18" fill={light} />
        <polygon className="us-float" points="30,18 38,14 40,22" fill={accent} />
      </>
    );
  }
  if (cardId === 'orb') {
    return (
      <>
        <polygon className="us-beam" points="-30,-70 -6,-40 -18,-34 -38,-56" fill={accent} opacity="0.85" />
        <circle className="us-flash" cy="0" r="22" fill="#fde68a" />
        <circle className="us-shock" cy="0" r="30" fill="none" stroke={light} strokeWidth="2.8" />
      </>
    );
  }
  if (cardId === 'frost') {
    return (
      <>
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <line key={a} className="us-beam" x1="0" y1="0" x2={Math.cos((a * Math.PI) / 180) * 48} y2={Math.sin((a * Math.PI) / 180) * 48} stroke={light} strokeWidth="2.4" strokeLinecap="round" />
        ))}
        <circle className="us-shock" r="26" fill="none" stroke={accent} strokeWidth="2.6" />
        <circle className="us-shock" r="40" fill="none" stroke={light} strokeWidth="1.6" />
        <circle className="us-flash" r="12" fill="#e0f2fe" />
      </>
    );
  }
  if (cardId === 'log') {
    return (
      <>
        <path className="us-beam" d="M-44,0 L-10,-2" stroke={light} strokeWidth="6" strokeLinecap="round" />
        <path className="us-beam" d="M-40,10 L-14,8" stroke={accent} strokeWidth="4" strokeLinecap="round" />
        <circle className="us-flash" cx="8" cy="0" r="16" fill={accent} />
        <circle className="us-shock" cx="8" cy="0" r="22" fill="none" stroke={light} strokeWidth="2.4" />
      </>
    );
  }
  if (cardId === 'haste') {
    return (
      <>
        <circle className="us-shock" r="28" fill="none" stroke={accent} strokeWidth="2.6" />
        <circle className="us-shock" r="42" fill="none" stroke={light} strokeWidth="1.6" />
        <polygon className="us-float" points="-6,-26 6,-26 0,-14" fill="#ffffff" />
        <polygon className="us-float" points="-6,26 6,26 0,14" fill="#ffffff" />
        <circle className="us-flash" r="10" fill="#f0abfc" />
      </>
    );
  }
  if (cardId === 'flak') {
    return (
      <>
        <circle className="us-flash" cy="-34" r="16" fill="#fde68a" />
        <circle className="us-shock" cy="-34" r="26" fill="none" stroke={light} strokeWidth="2.4" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <line key={a} className="us-beam" x1="0" y1="-34" x2={Math.cos((a * Math.PI) / 180) * 34} y2={-34 + Math.sin((a * Math.PI) / 180) * 34} stroke={accent} strokeWidth="2" strokeLinecap="round" />
        ))}
      </>
    );
  }
  if (cardId === 'glitch') {
    return (
      <>
        <circle className="us-shock" r="30" fill="none" stroke="#a855f7" strokeWidth="2.6" />
        <circle className="us-shock" r="42" fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeDasharray="4 6" />
        {[-24, -12, 0, 12, 24].map((x, i) => (
          <rect key={x} className="us-flash" x={x} y={-22 + (i % 3) * 8} width={4} height={4} fill={i % 2 ? '#22d3ee' : '#e879f9'} />
        ))}
      </>
    );
  }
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
  light: string;
  trim: string;
}> = ({ cardId, uid, accent, dark, light }) => {
  const bodyFill = `url(#${uid}-body)`;
  const plateFill = TRIM[cardId] ? `url(#${uid}-trim)` : `url(#${uid}-plate)`;
  const coreFill = `url(#${uid}-core)`;

  if (cardId === 'fighter') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="26" ry="7" fill="#020617" opacity="0.45" />
          <g className="us-float">
            <path d="M-12,-10 C-30,0 -36,20 -28,34 L-8,28 L-12,4 Z" fill={`url(#${uid}-plate)`} opacity="0.9" stroke={accent} strokeWidth="1.4" />
            <path d="M-8,-8 C-20,2 -24,16 -18,26 L-6,21" fill="none" stroke={light} strokeWidth="1.1" opacity="0.7" />
          </g>
          <g transform="translate(8, -6)">
            <g className="us-swing">
              <rect x="6" y="-2.8" width="34" height="5.6" rx="2.8" fill={`url(#${uid}-plate)`} stroke={accent} strokeWidth="1" />
              <polygon points="40,-6 56,0 40,6" fill={`url(#${uid}-metal)`} stroke="#ffffff" strokeWidth="1" />
              <polygon points="42,-2.4 53,0 42,2.4" fill="#ffffff" />
              <rect x="0" y="-7.5" width="8" height="15" rx="2.4" fill={`url(#${uid}-metal)`} stroke={dark} strokeWidth="1" />
            </g>
          </g>
          <path d="M-30,-22 A 42 42 0 0 0 -30,24" fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round" opacity="0.55" />
          <path d="M-30,-22 A 42 42 0 0 0 -30,24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
          <g>
            <polygon points="-24,-18 -8,-27 4,-14 -5,5 -26,1" fill={`url(#${uid}-plate)`} stroke={accent} strokeWidth="1.8" />
            <polygon points="-20,-15 -10,-20 -3,-12 -9,0 -21,-1" fill={light} opacity="0.35" />
            <polygon points="24,-18 8,-27 -4,-14 5,5 26,1" fill={`url(#${uid}-plate)`} stroke={accent} strokeWidth="1.8" />
            <polygon points="20,-15 10,-20 3,-12 9,0 21,-1" fill={light} opacity="0.35" />
          </g>
          <polygon points="0,-28 22,-15 20,14 0,28 -20,14 -22,-15" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <polygon points="0,-28 22,-15 20,14 0,28 -20,14 -22,-15" fill={`url(#${uid}-shade)`} />
          <polygon points="0,-22 14,-12 12,10 0,20 -12,10 -14,-12" fill={dark} opacity="0.45" />
          <polygon points="-14,-10 0,-18 14,-10 10,6 0,14 -10,6" fill="none" stroke={light} strokeWidth="1.2" opacity="0.7" />
          <polygon points="0,-12 12,-4 8,10 0,16 -8,10 -12,-4" fill={plateFill} opacity="0.55" />
          <polygon points="0,-34 14,-27 8,-17 -8,-26" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.6" />
          <polygon points="0,-30 8,-26 4,-20 -4,-24" fill={dark} />
          <rect x="-6" y="-26" width="12" height="3.4" rx="1.7" fill={light} />
          <circle cx="0" cy="-26" r="1.6" fill="#ffffff" />
          <polygon points="-2,-36 2,-44 6,-36" fill="#facc15" />
          {[
            { x: -36, y: 0 },
            { x: 36, y: 0 },
            { x: 0, y: 40 },
          ].map((p, i) => (
            <g key={i} className="us-float" style={{ animationDelay: `${i * 0.3}s` }}>
              <polygon points={`${p.x},${p.y - 5} ${p.x + 5},${p.y} ${p.x},${p.y + 5} ${p.x - 5},${p.y}`} fill={light} opacity="0.9" />
              <polygon points={`${p.x},${p.y - 2.4} ${p.x + 2.4},${p.y} ${p.x},${p.y + 2.4} ${p.x - 2.4},${p.y}`} fill="#ffffff" />
            </g>
          ))}
          <g className="us-core">
            <circle r="7" fill={`url(#${uid}-core)`} />
            <circle r="2.8" fill="#ffffff" />
          </g>
          <path d="M-20,16 L-26,26 M20,16 L26,26" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'archer') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="24" ry="6.5" fill="#020617" opacity="0.45" />
          <g className="us-float">
            <path d="M-10,-6 C-28,4 -30,24 -20,34 L-4,28 L-6,6 Z" fill={`url(#${uid}-plate)`} opacity="0.9" stroke={accent} strokeWidth="1.2" />
          </g>
          <g transform="translate(-6, 4)">
            <rect x="-6" y="-2" width="26" height="7" rx="3.5" fill={`url(#${uid}-plate)`} stroke={dark} strokeWidth="1" transform="rotate(-34)" />
            {[-1, 0, 1].map((i) => (
              <line key={i} x1={12 + i * 5} y1={-16 - i * 4} x2={20 + i * 5} y2={-24 - i * 4} stroke={light} strokeWidth="2" strokeLinecap="round" />
            ))}
          </g>
          <g transform="translate(2, -26)">
            <polygon points="-4,-6 6,-10 12,-2 2,4" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
            <circle cx="4" cy="-3" r="1.8" fill="#ffffff" />
          </g>
          <polygon points="0,-28 18,-16 16,14 0,26 -16,14 -18,-16" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <polygon points="0,-28 18,-16 16,14 0,26 -16,14 -18,-16" fill={`url(#${uid}-shade)`} />
          <polygon points="0,-20 11,-12 10,8 0,18 -10,8 -11,-12" fill={dark} opacity="0.5" />
          <path d="M0,-8 L8,2 L0,14 L-8,2 Z" fill={accent} opacity="0.85" />
          <path d="M0,-2 L3,2 L0,7 L-3,2 Z" fill="#ffffff" />
          <path d="M-8,-22 C-2,-34 12,-34 18,-26 L12,-18 L-2,-18 Z" fill={`url(#${uid}-plate)`} stroke={accent} strokeWidth="1.6" />
          <path d="M-2,-24 L10,-24 L6,-18 L-4,-18 Z" fill={dark} />
          <rect x="-1" y="-23" width="4" height="2.4" rx="1.2" fill={light} />
          <rect x="6" y="-23" width="4" height="2.4" rx="1.2" fill={light} />
          <g transform="translate(6, -2)">
            <g className="us-wand">
              <g className="us-bowflex">
                <path d="M12,-20 C30,-8 30,8 12,20" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
                <path d="M12,-20 C32,-6 32,6 12,20" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
              </g>
              <line x1="12" y1="-20" x2="-2" y2="0" stroke={light} strokeWidth="1" />
              <line x1="12" y1="20" x2="-2" y2="0" stroke={light} strokeWidth="1" />
              <g className="us-draw">
                <line x1="4" y1="0" x2="34" y2="0" stroke={light} strokeWidth="1.7" strokeLinecap="round" />
                <polygon points="38,0 33.4,-2.6 33.4,2.6" fill={light} />
                <circle cx="34" cy="0" r="1.6" fill="#ffffff" />
              </g>
            </g>
          </g>
          <path d="M-16,10 L-24,18" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'bulwark') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="28" ry="7" fill="#020617" opacity="0.45" />
          <polygon points="6,-34 22,-26 20,16 4,30 -10,16 -12,-26" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.8" />
          <polygon points="6,-34 22,-26 20,16 4,30 -10,16 -12,-26" fill={`url(#${uid}-shade)`} />
          <polygon points="2,-26 14,-20 12,2 2,10 -8,2 -10,-20" fill={dark} opacity="0.55" />
          <polygon points="4,-38 20,-32 14,-22 -2,-28" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
          <rect x="0" y="-34" width="10" height="2.6" rx="1.3" fill={light} />
          <polygon points="-24,-14 -36,-6 -32,10 -20,4" fill={`url(#${uid}-plate)`} stroke={accent} strokeWidth="1.2" />
          <g transform="translate(-6, 2)">
            <g className="us-swing">
              <path d="M-28,-36 H22 Q30,-36 30,-28 V16 Q30,36 0,46 Q-30,36 -30,16 V-28 Q-30,-36 -22,-36 Z" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="3" />
              <path d="M-22,-30 H16 Q22,-30 22,-24 V14 Q22,28 0,37 Q-22,28 -22,14 V-24 Q-22,-30 -16,-30 Z" fill={`url(#${uid}-body)`} stroke={accent} strokeWidth="2" />
              <path d="M-22,-30 H16 Q22,-30 22,-24 V14 Q22,28 0,37 Q-22,28 -22,14 V-24 Q-22,-30 -16,-30 Z" fill={`url(#${uid}-shade)`} />
              <path d="M-16,-22 H10 V10 Q10,20 0,26 Q-10,20 -10,10 V-22 Z" fill={dark} opacity="0.45" />
              <path d="M-20,-18 H14 M-20,-6 H14 M-20,6 H14" stroke={light} strokeWidth="1.2" opacity="0.55" />
              <polygon points="0,-16 10,-8 0,8 -10,-8" fill={accent} opacity="0.9" />
              <polygon points="0,-10 5,-4 0,4 -5,-4" fill="#ffffff" />
              {[-18, -6, 6].map((x) => (
                <circle key={x} cx={x} cy={-26} r="1.8" fill={light} />
              ))}
              <circle cx="-18" cy="-26" r="3.4" fill="none" stroke={light} strokeWidth="0.8" opacity="0.5" />
              <circle cx="-6" cy="-26" r="3.4" fill="none" stroke={light} strokeWidth="0.8" opacity="0.5" />
              <circle cx="6" cy="-26" r="3.4" fill="none" stroke={light} strokeWidth="0.8" opacity="0.5" />
              <path d="M-30,16 L-38,30 M30,16 L38,30" stroke={dark} strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>
          <g className="us-core">
            <circle cx="-6" cy="-2" r="6" fill={`url(#${uid}-core)`} />
            <circle cx="-6" cy="-2" r="2.4" fill="#ffffff" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'swarm') {
    const drones = [
      { x: -20, y: -14, s: 0.92, d: '0s' },
      { x: 18, y: -18, s: 0.86, d: '0.18s' },
      { x: -14, y: 16, s: 0.8, d: '0.36s' },
      { x: 18, y: 12, s: 0.88, d: '0.54s' },
    ];
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="28" ry="7" fill="#020617" opacity="0.35" />
          <g className="us-streak">
            <rect x="-60" y="-6" width="22" height="2.6" rx="1.3" fill={light} opacity="0.6" />
            <rect x="-54" y="14" width="18" height="2.2" rx="1.1" fill={accent} opacity="0.6" />
          </g>
          {drones.map((d, i) => (
            <g key={i} transform={`translate(${d.x}, ${d.y}) scale(${d.s})`}>
              <g className="us-float" style={{ animationDelay: d.d }}>
                <ellipse cx="0" cy="0" rx="17" ry="6" fill={light} opacity="0.14" transform="rotate(-18)" />
                <ellipse cx="0" cy="0" rx="17" ry="6" fill={light} opacity="0.14" transform="rotate(18)" />
                <polygon points="10,0 2,-6 -8,-9 -14,-2 -8,7 2,6" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.4" />
                <polygon points="10,0 2,-6 -8,-9 -14,-2 -8,7 2,6" fill={`url(#${uid}-shade)`} opacity="0.6" />
                <path d="M-12,-4 L2,-7 L6,0 L2,5 L-10,3 Z" fill={dark} opacity="0.5" />
                <polygon points="11,0 4,-3 4,3" fill={accent} />
                <circle cx="4" cy="0" r="2.6" fill="#ffffff" />
                <line x1="-14" y1="-2" x2="-22" y2="-8" stroke={light} strokeWidth="1.2" />
                <line x1="-14" y1="2" x2="-22" y2="7" stroke={light} strokeWidth="1.2" />
                <circle cx="-23" cy="-9" r="1.8" fill={accent} />
                <polygon points="-10,7 -6,13 -12,12" fill={accent} opacity="0.8" />
              </g>
            </g>
          ))}
          <circle r="3" fill={light} opacity="0.6" className="us-core" />
        </g>
      </g>
    );
  }

  if (cardId === 'medic') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="24" ry="6.5" fill="#020617" opacity="0.4" />
          <g className="us-spin">
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`rotate(${i * 120})`}>
                <line x1="0" y1="0" x2="36" y2="-12" stroke={dark} strokeWidth="4.5" strokeLinecap="round" />
                <line x1="0" y1="0" x2="36" y2="-12" stroke={light} strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
                <ellipse cx="38" cy="-13" rx="12" ry="4" fill={light} opacity="0.2" transform="rotate(-18 38 -13)" />
                <ellipse cx="38" cy="-13" rx="12" ry="4" fill={light} opacity="0.2" transform="rotate(18 38 -13)" />
                <circle cx="38" cy="-13" r="4.4" fill={dark} stroke={accent} strokeWidth="1.4" />
                <circle cx="38" cy="-13" r="1.8" fill="#ffffff" />
              </g>
            ))}
          </g>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`rotate(${i * 120 + 60})`}>
              <path d="M0,14 L4,24 L0,30" fill="none" stroke={dark} strokeWidth="3" strokeLinecap="round" />
            </g>
          ))}
          <polygon points="0,-28 20,-16 20,16 0,28 -20,16 -20,-16" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2.2" />
          <polygon points="0,-28 20,-16 20,16 0,28 -20,16 -20,-16" fill={`url(#${uid}-shade)`} />
          <polygon points="0,-22 14,-12 14,10 0,22 -14,10 -14,-12" fill={dark} opacity="0.45" />
          <rect x="-3.8" y="-16" width="7.6" height="32" rx="2.2" fill="#ffffff" opacity="0.95" />
          <rect x="-16" y="-3.8" width="32" height="7.6" rx="2.2" fill="#ffffff" opacity="0.95" />
          <rect x="-2.4" y="-14" width="4.8" height="28" rx="2" fill="#dcfce7" opacity="0.9" />
          <rect x="-14" y="-2.4" width="28" height="4.8" rx="2" fill="#dcfce7" opacity="0.9" />
          <circle className="us-core" r="7" fill={`url(#${uid}-core)`} />
          <circle r="2.6" fill="#ffffff" />
          {[0, 1].map((i) => {
            const a = (Math.PI * 2 * i) / 2 + 0.6;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 34}, ${Math.sin(a) * 28})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.4}s` }}>
                  <polygon points="0,-4 4,0 0,4 -4,0" fill={light} />
                  <circle r="6" fill={accent} opacity="0.2" />
                </g>
              </g>
            );
          })}
          <circle cx="-18" cy="-24" r="2" fill="#ef4444" />
        </g>
      </g>
    );
  }

  if (cardId === 'valkyrie') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="26" ry="7" fill="#020617" opacity="0.4" />
          {[-1, 1].map((side) => (
            <g key={side} className="us-float" style={{ animationDelay: side > 0 ? '0.3s' : '0s' }}>
              <path
                d={`M${side * 8},-14 L${side * 44},-36 L${side * 34},-10 L${side * 46},4 L${side * 12},10 Z`}
                fill={`url(#${uid}-plate)`}
                stroke={light}
                strokeWidth="1.8"
                opacity="0.95"
              />
              <path d={`M${side * 14},-8 L${side * 34},-26 L${side * 28},-12 L${side * 36},-2 Z`} fill="#ffffff" opacity="0.28" />
              <path d={`M${side * 12},4 L${side * 30},10`} stroke={accent} strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}
          <g className="us-float">
            <path d="M-6,10 C-18,20 -20,30 -12,36" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
            <path d="M6,12 C16,22 18,30 12,36" fill="none" stroke={light} strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          </g>
          <g transform="translate(10, -2)">
            <g className="us-swing">
              <line x1="-6" y1="-34" x2="30" y2="28" stroke={`url(#${uid}-metal)`} strokeWidth="4" strokeLinecap="round" />
              <line x1="-6" y1="-34" x2="30" y2="28" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
              <path d="M24,22 Q44,28 42,46 Q32,36 18,36 Z" fill={`url(#${uid}-plate)`} stroke="#ffffff" strokeWidth="1.2" />
              <path d="M0,-36 Q-18,-22 -8,-6 Q4,-18 12,-14 Z" fill={`url(#${uid}-plate)`} stroke="#ffffff" strokeWidth="1.2" />
              <circle cx="12" cy="-2" r="3" fill="#facc15" />
            </g>
          </g>
          <polygon points="0,-28 20,-14 16,16 0,28 -16,16 -20,-14" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <polygon points="0,-28 20,-14 16,16 0,28 -16,16 -20,-14" fill={`url(#${uid}-shade)`} />
          <polygon points="0,-20 12,-10 10,10 0,20 -10,10 -12,-10" fill={dark} opacity="0.45" />
          <path d="M0,-10 L10,0 L0,12 L-10,0 Z" fill={accent} />
          <path d="M0,-4 L4,0 L0,5 L-4,0 Z" fill="#ffffff" />
          <path d="M-16,-20 Q-26,-28 -24,-14" fill="none" stroke={light} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16,-20 Q26,-28 24,-14" fill="none" stroke={light} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="0" cy="-34" r="7" fill="none" stroke="#facc15" strokeWidth="2" />
          <circle cx="0" cy="-44" r="2.2" fill="#facc15" />
        </g>
      </g>
    );
  }

  if (cardId === 'stalker') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="24" ry="6.5" fill="#020617" opacity="0.45" />
          <g className="us-float">
            <path d="M0,-34 C26,-30 32,-4 22,26 L0,40 L-22,26 C-32,-4 -26,-30 0,-34 Z" fill={`url(#${uid}-plate)`} stroke={light} strokeWidth="1.6" opacity="0.95" />
            <path d="M0,-28 C18,-24 22,-4 14,18 L0,32 L-14,18 C-22,-4 -18,-24 0,-28 Z" fill={dark} opacity="0.6" />
            <path d="M0,-26 L0,30 M-10,-18 L-4,24 M10,-18 L4,24" stroke={light} strokeWidth="1" opacity="0.35" />
          </g>
          <path d="M-14,-20 C-8,-34 8,-34 14,-20 L10,-10 L-10,-10 Z" fill={dark} stroke={accent} strokeWidth="1.6" />
          <path d="M-8,-22 L-2,-18 L-8,-14 Z" fill={light} />
          <path d="M8,-22 L2,-18 L8,-14 Z" fill={light} />
          <path d="M0,-10 L6,-2 L0,10 L-6,-2 Z" fill={accent} opacity="0.85" />
          <g className="us-wand">
            <g transform="translate(16, -4) rotate(24)">
              <polygon points="0,-3 22,-1 30,0 22,1 0,3" fill={`url(#${uid}-metal)`} stroke={light} strokeWidth="0.8" />
              <rect x="-4" y="-4" width="5" height="8" rx="1.4" fill={dark} />
              <circle cx="30" cy="0" r="1.8" fill="#ffffff" />
            </g>
            <g transform="translate(-16, -4) rotate(156)">
              <polygon points="0,-3 22,-1 30,0 22,1 0,3" fill={`url(#${uid}-metal)`} stroke={light} strokeWidth="0.8" />
              <rect x="-4" y="-4" width="5" height="8" rx="1.4" fill={dark} />
              <circle cx="30" cy="0" r="1.8" fill="#ffffff" />
            </g>
          </g>
          {[
            { x: -30, y: 10, r: 5 },
            { x: 28, y: 18, r: 4 },
            { x: -22, y: -24, r: 3 },
          ].map((p, i) => (
            <g key={i} className="us-float" style={{ animationDelay: `${i * 0.35}s` }}>
              <circle cx={p.x} cy={p.y} r={p.r} fill={accent} opacity="0.16" />
              <circle cx={p.x} cy={p.y} r={p.r * 0.4} fill={light} opacity="0.4" />
            </g>
          ))}
          <path d="M-10,30 L-16,40 M10,30 L16,40" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'cryomage') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="24" ry="6.5" fill="#020617" opacity="0.4" />
          {[0, 1, 2].map((i) => {
            const a = (Math.PI * 2 * i) / 3 + 0.5;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 36}, ${Math.sin(a) * 28})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.3}s` }}>
                  <circle r="7" fill={accent} opacity="0.16" />
                  <polygon points="0,-7 4,0 0,7 -4,0" fill={light} stroke={accent} strokeWidth="1" />
                </g>
              </g>
            );
          })}
          <path d="M14,0 C12,-20 -10,-26 -20,-16 L-32,-8 L-22,0 L-32,8 L-20,16 C-10,26 12,20 14,0 Z" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.8" />
          <path d="M14,0 C12,-20 -10,-26 -20,-16 L-32,-8 L-22,0 L-32,8 L-20,16 C-10,26 12,20 14,0 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-20,-10 L0,-4 L-14,4 L0,10 L-20,14" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.7" />
          <path d="M0,-34 C10,-34 16,-26 14,-18 L0,-22 L-14,-18 C-16,-26 -10,-34 0,-34 Z" fill={`url(#${uid}-plate)`} stroke={light} strokeWidth="1.4" />
          <path d="M-8,-28 L8,-28 L5,-22 L-5,-22 Z" fill={dark} />
          <rect x="-6" y="-27" width="4" height="2" rx="1" fill="#ffffff" />
          <rect x="2" y="-27" width="4" height="2" rx="1" fill="#ffffff" />
          <path d="M0,-16 L8,-6 L0,8 L-8,-6 Z" fill={accent} opacity="0.8" />
          <path d="M0,-10 L3.4,-4 L0,2 L-3.4,-4 Z" fill="#ffffff" />
          <g transform="translate(4, -2)">
            <g className="us-wand">
              <line x1="0" y1="4" x2="40" y2="-18" stroke={`url(#${uid}-metal)`} strokeWidth="3.4" strokeLinecap="round" />
              <line x1="0" y1="4" x2="40" y2="-18" stroke="#ffffff" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
              <polygon points="46,-20 52,-30 58,-20 52,-10" fill={light} stroke="#ffffff" strokeWidth="1" />
              <polygon points="52,-26 55,-20 52,-14 49,-20" fill="#ffffff" />
              <ellipse cx="52" cy="-20" rx="14" ry="5" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.8" transform="rotate(-24 52 -20)" />
            </g>
          </g>
          <path d="M-12,16 L-18,28 L-4,24 L8,28 L2,16 Z" fill={dark} stroke={accent} strokeWidth="1" />
        </g>
      </g>
    );
  }

  if (cardId === 'mortar') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="34" rx="30" ry="8" fill="#020617" opacity="0.45" />
          <g>
            <rect x="-36" y="8" width="72" height="18" rx="9" fill={dark} stroke="#0f172a" strokeWidth="2" />
            <rect x="-36" y="8" width="72" height="18" rx="9" fill={`url(#${uid}-shade)`} />
            {[-26, -13, 0, 13, 26].map((x) => (
              <g key={x}>
                <circle cx={x} cy="17" r="5.4" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1" />
                <circle cx={x} cy="17" r="2.2" fill={dark} />
              </g>
            ))}
            {[-22, -9, 4, 17].map((x) => (
              <rect key={x} x={x} y="11" width="6" height="12" rx="2" fill="#facc15" opacity="0.75" />
            ))}
          </g>
          <rect x="-24" y="-14" width="48" height="24" rx="6" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.8" />
          <rect x="-24" y="-14" width="48" height="24" rx="6" fill={`url(#${uid}-shade)`} />
          <rect x="-18" y="-10" width="18" height="16" rx="3" fill={dark} opacity="0.5" />
          <rect x="6" y="-10" width="12" height="16" rx="2" fill={accent} opacity="0.6" />
          <circle cx="0" cy="-4" r="8" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="0" cy="-4" r="3.2" fill={accent} />
          <g transform="translate(-4, -10)">
            <g className="us-wand">
              <rect x="0" y="-5" width="50" height="10" rx="5" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.4" transform="rotate(-36)" />
              <rect x="0" y="-3" width="46" height="3" fill="#ffffff" opacity="0.35" transform="rotate(-36)" />
              <rect x="38" y="-9" width="9" height="18" rx="3" fill={dark} stroke={accent} strokeWidth="1.2" transform="rotate(-36)" />
              <circle cx="47" cy="-10" r="4" fill={accent} opacity="0.7" />
            </g>
          </g>
          <path d="M18,-16 L30,-28" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="31" cy="-30" r="3" fill="#fde68a" />
          <path d="M-26,6 L-34,4" stroke={dark} strokeWidth="3" strokeLinecap="round" />
          <circle cx="-36" cy="4" r="2.4" fill="#94a3b8" opacity="0.5" />
        </g>
      </g>
    );
  }

  if (cardId === 'interceptor') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <ellipse cy="34" rx="32" ry="8" fill="#020617" opacity="0.4" />
          <g className="us-jet">
            <polygon points="-22,-8 -60,-3 -22,3" fill={`url(#${uid}-plate)`} opacity="0.85" />
            <polygon points="-22,-3 -52,0 -22,3" fill="#ffffff" opacity="0.85" />
            <polygon points="-22,6 -60,3 -22,-2" fill={`url(#${uid}-plate)`} opacity="0.6" />
          </g>
          <path d="M8,-4 L-18,-30 L-30,-30 L-16,-4 Z" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.6" />
          <path d="M8,4 L-18,30 L-30,30 L-16,4 Z" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.6" />
          <path d="M8,-4 L-18,-30 L-30,-30 L-16,-4 Z" fill={`url(#${uid}-shade)`} />
          <path d="M8,4 L-18,30 L-30,30 L-16,4 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-26,-28 L-30,-30 L-27,-24" fill={accent} />
          <path d="M-26,28 L-30,30 L-27,24" fill={accent} />
          <polygon points="52,0 24,-10 6,-22 -12,-18 -20,0 -12,18 6,22 24,10" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <polygon points="52,0 24,-10 6,-22 -12,-18 -20,0 -12,18 6,22 24,10" fill={`url(#${uid}-shade)`} />
          <path d="M-14,-6 L18,-10 L34,0 L18,10 L-14,6 Z" fill={dark} opacity="0.45" />
          <path d="M18,-8 Q34,-12 44,0 Q34,12 18,8 Z" fill="#bae6fd" opacity="0.85" stroke="#ffffff" strokeWidth="1" />
          <path d="M22,-4 Q32,-6 38,0 L22,0 Z" fill="#ffffff" opacity="0.8" />
          <polygon points="40,0 30,-4 30,4" fill={accent} />
          <circle cx="40" cy="0" r="2" fill="#ffffff" />
          <polygon points="18,-7 26,0 18,7 10,0" fill="#e0f2fe" stroke="#ffffff" strokeWidth="1" />
          <polygon points="18,-3.4 21.6,0 18,3.4 14.4,0" fill="#ffffff" />
          <rect x="-4" y="-24" width="16" height="5" rx="2.5" fill={dark} stroke={accent} strokeWidth="1" transform="rotate(-14)" />
          <rect x="-4" y="19" width="16" height="5" rx="2.5" fill={dark} stroke={accent} strokeWidth="1" transform="rotate(14)" />
          <circle cx="-24" cy="-22" r="2.4" fill="#ef4444" />
          <circle cx="-24" cy="22" r="2.4" fill="#22c55e" />
          <path d="M-18,0 L-4,0" stroke={light} strokeWidth="1.4" opacity="0.6" />
        </g>
      </g>
    );
  }

  if (cardId === 'sniper') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="26" ry="7" fill="#020617" opacity="0.45" />
          <g className="us-float">
            <path d="M-10,-10 C-26,0 -30,20 -22,32 L-6,26 L-8,4 Z" fill={`url(#${uid}-plate)`} opacity="0.9" stroke={accent} strokeWidth="1.2" />
          </g>
          <g>
            <path d="M-12,18 L-22,32" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M10,18 L20,32" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M0,22 L0,34" stroke={dark} strokeWidth="3" strokeLinecap="round" />
            <circle cx="-23" cy="33" r="2.6" fill={light} />
            <circle cx="21" cy="33" r="2.6" fill={light} />
            <circle cx="0" cy="35" r="2.4" fill={light} />
          </g>
          <polygon points="-18,-18 2,-26 18,-14 16,14 0,24 -18,14" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.8" />
          <polygon points="-18,-18 2,-26 18,-14 16,14 0,24 -18,14" fill={`url(#${uid}-shade)`} />
          <polygon points="-10,-14 4,-18 12,-10 8,6 -6,10 -14,2" fill={dark} opacity="0.5" />
          <polygon points="-20,-20 -8,-28 2,-20 -8,-12" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.2" />
          <path d="M-8,-24 C0,-34 12,-32 16,-22 L10,-16 L-4,-16 Z" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.2" />
          <rect x="-4" y="-23" width="12" height="2.8" rx="1.4" fill={accent} />
          <rect x="-2" y="-22.4" width="6" height="1.4" fill="#ffffff" />
          <line x1="12" y1="-30" x2="18" y2="-40" stroke={dark} strokeWidth="2" strokeLinecap="round" />
          <circle cx="19" cy="-42" r="2" fill="#ef4444" />
          <g transform="translate(2, -6)">
            <g className="us-wand">
              <rect x="-14" y="-4" width="18" height="8" rx="2" fill={dark} stroke={accent} strokeWidth="0.8" />
              <rect x="2" y="-2.2" width="62" height="2" rx="1" fill={`url(#${uid}-metal)`} />
              <rect x="2" y="0.6" width="62" height="2" rx="1" fill={`url(#${uid}-metal)`} />
              <rect x="6" y="-0.6" width="52" height="1.6" fill={accent} opacity="0.9" />
              {[14, 28, 42].map((x) => (
                <g key={x}>
                  <circle cx={x} cy="0.2" r="4" fill="none" stroke={light} strokeWidth="1.2" opacity="0.8" />
                  <circle cx={x} cy="0.2" r="1.6" fill="#ffffff" />
                </g>
              ))}
              <polygon points="66,-3 76,0 66,3" fill={light} />
              <circle cx="70" cy="0" r="1.6" fill="#ffffff" />
              <rect x="-6" y="-10" width="22" height="6" rx="2" fill={dark} stroke={accent} strokeWidth="1" />
              <circle cx="6" cy="-7" r="2.6" fill={light} opacity="0.9" />
            </g>
          </g>
          <circle className="us-core" cx="0" cy="-2" r="5" fill={`url(#${uid}-core)`} />
          <circle cx="0" cy="-2" r="2" fill="#ffffff" />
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
          <circle r={big ? 54 : 42} fill={`url(#${uid}-aura)`} />
          <ellipse cy={big ? 40 : 34} rx={big ? 30 : 22} ry="8" fill="#020617" opacity="0.45" />
          <g transform={`scale(${s})`}>
            <path d="M-32,-16 C-40,-24 -46,-20 -44,-10 C-42,-2 -36,0 -32,-4 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.6" />
            <path d="M32,-16 C40,-24 46,-20 44,-10 C42,-2 36,0 32,-4 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.6" />
            <g>
              <polygon points="-38,-14 -24,-22 -16,-8 -20,10 -34,14 -42,0" fill={`url(#${uid}-metal)`} stroke="#cbd5e1" strokeWidth="2" />
              <polygon points="-38,-14 -24,-22 -16,-8 -20,10 -34,14 -42,0" fill={`url(#${uid}-shade)`} opacity="0.5" />
              <polygon points="-34,-8 -26,-13 -22,-6 -26,4 -35,5" fill={accent} opacity="0.85" />
              <polygon points="38,-14 24,-22 16,-8 20,10 34,14 42,0" fill={`url(#${uid}-metal)`} stroke="#cbd5e1" strokeWidth="2" />
              <polygon points="38,-14 24,-22 16,-8 20,10 34,14 42,0" fill={`url(#${uid}-shade)`} opacity="0.5" />
              <polygon points="34,-8 26,-13 22,-6 26,4 35,5" fill={accent} opacity="0.85" />
            </g>
            <polygon points="0,-38 26,-22 22,16 0,40 -22,16 -26,-22" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.2" />
            <polygon points="0,-38 26,-22 22,16 0,40 -22,16 -26,-22" fill={`url(#${uid}-shade)`} />
            <path d="M-18,-24 L0,-8 L18,-24 M-14,12 L0,0 L14,12" stroke={accent} strokeWidth="2.4" fill="none" />
            <polygon points="-14,-30 -8,-18 2,-26 10,-18 16,-30" fill="#334155" stroke={accent} strokeWidth="1.4" />
            <polygon points="-16,-44 -24,-60 -8,-50" fill={accent} />
            <polygon points="16,-44 24,-60 8,-50" fill={accent} />
            <polygon points="0,-14 14,0 0,15 -14,0" fill={`url(#${uid}-core)`} />
            <polygon points="0,-7 7,0 0,7 -7,0" fill="#ffffff" />
            <circle className="us-core" r="10" fill={accent} opacity="0.18" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'leviathan') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="52" fill={`url(#${uid}-aura)`} />
          <ellipse cy="34" rx="34" ry="9" fill="#020617" opacity="0.45" />
          {[-1, 1].map((side) =>
            [0, 1, 2].map((i) => (
              <g key={side + '-' + i} transform={`translate(${-22 + i * 22}, ${side * 20})`}>
                <g className="us-leg" style={{ animationDelay: `${i * 0.22 + (side > 0 ? 0.11 : 0)}s` }}>
                  <path d="M0,0 L7,14 L0,26" fill="none" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
                  <circle cx="0" cy="26" r="3" fill={accent} />
                </g>
              </g>
            ))
          )}
          <g className="us-wand">
            <path d="M-28,8 Q-44,2 -48,-10 Q-38,-4 -30,-12" fill="none" stroke={`url(#${uid}-metal)`} strokeWidth="5" strokeLinecap="round" />
            <path d="M28,8 Q44,2 48,-10 Q38,-4 30,-12" fill="none" stroke={`url(#${uid}-metal)`} strokeWidth="5" strokeLinecap="round" />
            <circle cx="-46" cy="-8" r="4" fill={accent} />
            <circle cx="46" cy="-8" r="4" fill={accent} />
          </g>
          <ellipse rx="34" ry="26" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2.2" />
          <ellipse rx="34" ry="26" fill={`url(#${uid}-shade)`} />
          <ellipse rx="24" ry="17" fill={dark} opacity="0.45" />
          <path d="M-26,-8 Q0,-20 26,-8" fill="none" stroke={light} strokeWidth="1.6" opacity="0.7" />
          <path d="M-28,4 Q0,-8 28,4" fill="none" stroke={accent} strokeWidth="1.6" opacity="0.8" />
          <path d="M-24,14 Q0,4 24,14" fill="none" stroke={light} strokeWidth="1.2" opacity="0.5" />
          <path d="M30,-10 Q46,-16 50,-4 Q42,4 30,2 Z" fill={`url(#${uid}-plate)`} stroke={light} strokeWidth="1.4" />
          <circle cx="40" cy="-8" r="2.6" fill="#fde68a" />
          <circle cx="43" cy="-1" r="2.2" fill="#fde68a" />
          <path d="M30,6 Q42,10 44,18 Q36,16 30,12 Z" fill={dark} stroke={accent} strokeWidth="1.2" />
          <polygon points="-6,-30 6,-30 0,-40" fill={accent} />
          <path d="M-34,-12 Q-42,-24 -48,-18 Q-42,-12 -38,-4" fill={accent} opacity="0.65" />
        </g>
      </g>
    );
  }

  if (cardId === 'dreadnought') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="56" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="34" ry="9" fill="#020617" opacity="0.4" />
          <g className="us-jet">
            <polygon points="-28,4 -64,10 -28,16" fill={`url(#${uid}-plate)`} opacity="0.85" />
            <polygon points="-28,7 -50,10 -28,13" fill="#ffffff" opacity="0.8" />
          </g>
          {[-1, 1].map((side) => (
            <g key={side} transform={`translate(-8, ${side * 34})`}>
              <rect x="-18" y="-4" width="28" height="8" rx="3" fill={dark} />
              <rect x="-18" y="-2" width="24" height="2" fill={accent} opacity="0.7" />
              <g className="us-wheel">
                <circle r="14" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.6" />
                <circle r="9" fill={dark} stroke={accent} strokeWidth="1.6" />
                <circle r="4" fill={accent} opacity="0.9" />
                <circle r="1.6" fill="#ffffff" />
              </g>
              <circle r="19" fill="none" stroke={light} strokeWidth="1" opacity="0.4" />
            </g>
          ))}
          <polygon points="44,0 26,-16 8,-24 -20,-20 -34,-8 -34,8 -20,20 8,24 26,16" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2.2" />
          <polygon points="44,0 26,-16 8,-24 -20,-20 -34,-8 -34,8 -20,20 8,24 26,16" fill={`url(#${uid}-shade)`} />
          <polygon points="-20,-16 6,-20 14,-8 -8,-2 -24,0" fill={dark} opacity="0.5" />
          <path d="M-18,-12 L10,-14 M-20,10 L12,12" stroke={accent} strokeWidth="1.4" opacity="0.8" />
          <rect x="-8" y="-10" width="26" height="20" rx="4" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.4" />
          <rect x="-4" y="-6" width="16" height="5" rx="2" fill={accent} opacity="0.8" />
          <polygon points="8,-4 14,0 8,4 2,0" fill="#ffffff" />
          <polygon points="44,0 32,-8 32,8" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1" />
          <polygon points="-32,-8 -46,-18 -30,-16" fill={accent} />
          <polygon points="-32,8 -46,18 -30,16" fill={accent} />
          {[-10, 0, 10].map((x) => (
            <circle key={x} cx={x} cy="18" r="2.4" fill="#fde68a" opacity="0.9" />
          ))}
          <rect x="-2" y="14" width="20" height="7" rx="3" fill={dark} stroke={accent} strokeWidth="1" />
          <circle cx="0" cy="0" r="6" fill={`url(#${uid}-core)`} />
        </g>
      </g>
    );
  }

  if (cardId === 'imp') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="42" fill={`url(#${uid}-aura)`} />
          <ellipse cy="32" rx="22" ry="6" fill="#020617" opacity="0.45" />
          {[-1, 1].map((side) =>
            [0, 1].map((i) => (
              <g key={side + '-' + i} transform={`translate(${-10 + i * 20}, ${side * 16})`}>
                <g className="us-leg" style={{ animationDelay: `${i * 0.25 + (side > 0 ? 0.12 : 0)}s` }}>
                  <path d="M0,0 L4,10 L-2,16" fill="none" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
                  <circle cx="-2" cy="16" r="2" fill={accent} />
                </g>
              </g>
            ))
          )}
          {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <g key={i}>
                <line x1={Math.cos(a) * 19} y1={Math.sin(a) * 19} x2={Math.cos(a) * 30} y2={Math.sin(a) * 30} stroke="#7c2d12" strokeWidth="4" strokeLinecap="round" />
                <line x1={Math.cos(a) * 22} y1={Math.sin(a) * 22} x2={Math.cos(a) * 29} y2={Math.sin(a) * 29} stroke={light} strokeWidth="1.4" strokeLinecap="round" />
              </g>
            );
          })}
          <circle r="22" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <circle r="22" fill={`url(#${uid}-shade)`} />
          <circle r="15" fill={dark} opacity="0.4" />
          <path d="M-12,-6 Q-2,-14 8,-4" fill="none" stroke="#7c2d12" strokeWidth="2" />
          <circle cx="8" cy="0" r="7.5" fill="#fff7ed" />
          <circle cx="10" cy="0" r="3.4" fill="#7c2d12" />
          <circle cx="11" cy="-1" r="1.2" fill="#ffffff" />
          <path d="M-6,-14 Q0,-26 8,-18" fill="none" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
          <g className="us-core">
            <circle cx="2" cy="-26" r="6" fill={`url(#${uid}-core)`} />
            <circle cx="2" cy="-26" r="2.4" fill="#ffffff" />
          </g>
          <circle cx="-10" cy="10" r="4" fill={accent} opacity="0.25" />
        </g>
      </g>
    );
  }

  if (cardId === 'pylon') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.4s' }}>
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="26" ry="7" fill="#020617" opacity="0.45" />
          <polygon points="-34,24 -24,12 24,12 34,24 24,38 -24,38" fill={dark} stroke={accent} strokeWidth="2" />
          <polygon points="-34,24 -24,12 24,12 34,24 24,30 -24,30" fill={`url(#${uid}-shade)`} />
          <polygon points="-22,12 -14,2 14,2 22,12 14,20 -14,20" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.6" />
          <polygon points="-22,12 -14,2 14,2 22,12 14,20 -14,20" fill={`url(#${uid}-shade)`} />
          <g className="us-spin">
            <ellipse cy="-6" rx="24" ry="8" fill="none" stroke={`url(#${uid}-edge)`} strokeWidth="2.4" />
            <ellipse cy="-6" rx="24" ry="8" fill="none" stroke={accent} strokeWidth="1" opacity="0.8" />
          </g>
          <ellipse cy="-16" rx="16" ry="5" fill="none" stroke={light} strokeWidth="1.6" opacity="0.8" />
          <polygon points="0,-16 13,-32 0,-56 -13,-32" fill={`url(#${uid}-body)`} stroke="#ffffff" strokeWidth="1.6" />
          <polygon points="0,-16 13,-32 0,-56" fill={light} opacity="0.5" />
          <polygon points="0,-24 7,-32 0,-44 -7,-32" fill="#ffffff" />
          <circle className="us-core" cy="-32" r="12" fill={`url(#${uid}-core)`} />
          <g className="us-spin">
            <circle cy="-32" r="22" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="4 7" opacity="0.8" />
          </g>
          <path d="M-30,-22 L-18,-28 L-24,-16" fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M30,-22 L18,-28 L24,-16" fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="-24" cy="30" r="2.2" fill={accent} />
          <circle cx="24" cy="30" r="2.2" fill={accent} />
        </g>
      </g>
    );
  }

  if (cardId === 'crossbow') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.6s' }}>
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="28" ry="7" fill="#020617" opacity="0.45" />
          <polygon points="-32,24 -22,12 22,12 32,24 22,38 -22,38" fill={dark} stroke={accent} strokeWidth="2" />
          <polygon points="-32,24 -22,12 22,12 32,24 22,30 -22,30" fill={`url(#${uid}-shade)`} />
          <rect x="-10" y="0" width="20" height="18" rx="4" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.4" />
          <rect x="-4" y="4" width="8" height="8" rx="2" fill={accent} opacity="0.7" />
          <g transform="translate(0, -8)">
            <g className="us-wand">
              <path d="M-32,6 Q0,-30 32,6" fill="none" stroke={`url(#${uid}-metal)`} strokeWidth="5" strokeLinecap="round" />
              <path d="M-32,6 Q0,-30 32,6" fill="none" stroke={accent} strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
              <line x1="-32" y1="6" x2="0" y2="14" stroke={light} strokeWidth="1.4" />
              <line x1="32" y1="6" x2="0" y2="14" stroke={light} strokeWidth="1.4" />
              <line x1="0" y1="14" x2="0" y2="-20" stroke={`url(#${uid}-metal)`} strokeWidth="3" strokeLinecap="round" />
              <polygon points="0,-28 5,-16 -5,-16" fill={light} />
              <circle cx="0" cy="14" r="4" fill={dark} stroke={accent} strokeWidth="1.2" />
              <circle cx="0" cy="14" r="1.6" fill="#ffffff" />
              <circle cx="-20" cy="-8" r="2.4" fill={accent} />
              <circle cx="20" cy="-8" r="2.4" fill={accent} />
            </g>
          </g>
          <path d="M-22,14 L-30,22 M22,14 L30,22" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'drill') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.2s' }}>
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="26" ry="7" fill="#020617" opacity="0.45" />
          <path d="M-26,30 L-16,12 M26,30 L16,12 M0,34 L0,14" stroke={dark} strokeWidth="5" strokeLinecap="round" />
          <circle cx="-27" cy="31" r="3" fill={light} />
          <circle cx="27" cy="31" r="3" fill={light} />
          <circle cx="0" cy="35" r="2.6" fill={light} />
          <rect x="-22" y="-10" width="44" height="26" rx="6" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2" />
          <rect x="-22" y="-10" width="44" height="26" rx="6" fill={`url(#${uid}-shade)`} />
          {[-16, -6, 4, 14].map((x) => (
            <rect key={x} x={x} y="-6" width="5" height="18" rx="2" fill="#facc15" opacity="0.7" />
          ))}
          <rect x="-12" y="-26" width="24" height="16" rx="3" fill={`url(#${uid}-metal)`} stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="0" cy="-18" r="4.4" fill={accent} />
          <circle cx="0" cy="-18" r="1.8" fill="#ffffff" />
          <path d="M-10,-28 L-14,-38" stroke={dark} strokeWidth="2" strokeLinecap="round" />
          <circle cx="-15" cy="-40" r="2" fill="#ef4444" />
          <g transform="translate(0, 16)">
            <g className="us-wheel" style={{ animationDuration: '0.9s' }}>
              <polygon points="0,0 11,6 11,19 0,25 -11,19 -11,6" fill={`url(#${uid}-metal)`} stroke={light} strokeWidth="1.4" />
              <polygon points="0,4 5,8 5,17 0,21 -5,17 -5,8" fill={accent} opacity="0.85" />
              <circle cx="0" cy="6" r="2" fill="#ffffff" />
            </g>
          </g>
          <circle className="us-smoke" cx="-28" cy="24" r="7" fill="#94a3b8" opacity="0.3" />
          <circle className="us-smoke" cx="26" cy="26" r="5" fill="#94a3b8" opacity="0.22" />
        </g>
      </g>
    );
  }

  if (cardId === 'reactor') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.8s' }}>
        <g className="us-rig">
          <circle r="52" fill={`url(#${uid}-aura)`} />
          <ellipse cy="36" rx="30" ry="8" fill="#020617" opacity="0.4" />
          <polygon points="0,-42 34,-24 34,22 0,42 -34,22 -34,-24" fill={dark} stroke={accent} strokeWidth="2.6" />
          <polygon points="0,-34 26,-19 26,17 0,34 -26,17 -26,-19" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.6" />
          <polygon points="0,-34 26,-19 26,17 0,34 -26,17 -26,-19" fill={`url(#${uid}-shade)`} />
          <polygon points="0,-24 18,-13 18,12 0,24 -18,12 -18,-13" fill={dark} opacity="0.5" />
          <circle r="20" fill={`url(#${uid}-core)`} />
          <circle r="20" fill="none" stroke={light} strokeWidth="1.4" opacity="0.7" />
          <g className="us-spin">
            <polygon points="0,-28 8,-12 0,-2 -8,-12" fill={light} opacity="0.9" />
            <polygon points="0,28 8,12 0,2 -8,12" fill={accent} opacity="0.9" />
          </g>
          <polygon points="0,-8 9,0 0,9 -9,0" fill="#ffffff" />
          <g className="us-spin">
            <circle r="26" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="5 7" opacity="0.85" />
          </g>
          {[0, 1, 2].map((i) => {
            const a = (Math.PI * 2 * i) / 3 + 0.6;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 38}, ${Math.sin(a) * 30})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.3}s` }}>
                  <polygon points="0,-5 6,0 0,5 -6,0" fill={light} />
                  <circle r="7" fill={accent} opacity="0.2" />
                </g>
              </g>
            );
          })}
          <path d="M-34,-10 L-26,-14 M34,-10 L26,-14" stroke={light} strokeWidth="2" strokeLinecap="round" />
          <circle cx="-30" cy="-6" r="2.4" fill="#fde68a" />
          <circle cx="30" cy="-6" r="2.4" fill="#fde68a" />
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