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
  fighter: 1.28,
  archer: 1.28,
  bulwark: 1.16,
  valkyrie: 1.22,
  stalker: 1.3,
  cryomage: 1.24,
  sniper: 1.24,
  mortar: 1.2,
  medic: 1.26,
  interceptor: 1.2,
  imp: 1.24,
  golem: 1.06,
  golemite: 1.28,
  leviathan: 1.0,
  dreadnought: 1.06,
  colossus: 1.24,
  drill: 1.12,
  reactor: 1.1,
  log: 0.96,
  shards: 1.22,
  wasps: 1.02,
  raider: 1.02,
  duelist: 1.0,
  pyromancer: 1.12,
  pylon: 1.04,
  crossbow: 1.04,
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
      <WaveFigure cardId={cardId} uid={uid} single={mode === 'sprite'} />
    </g>
  ) : (
    <RigBody cardId={cardId} uid={uid} accent={accent} dark={dark} light={light} trim={trim} single={mode === 'sprite'} />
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
        <radialGradient id={`${uid}-core-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-crystal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f0f9ff" />
          <stop offset="45%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#0c4a6e" />
        </linearGradient>
        <linearGradient id={`${uid}-wing`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f5f3ff" />
          <stop offset="55%" stopColor="#d8b4fe" />
          <stop offset="100%" stopColor="#9333ea" />
        </linearGradient>
        <linearGradient id={`${uid}-abdomen`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ecfccb" />
          <stop offset="55%" stopColor="#a3e635" />
          <stop offset="100%" stopColor="#3f6212" />
        </linearGradient>
        <linearGradient id={`${uid}-hull`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="50%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#7c2d12" />
        </linearGradient>
        <linearGradient id={`${uid}-jet`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="55%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={`${uid}-robe`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#2e1065" />
        </linearGradient>
        <radialGradient id={`${uid}-ember-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fdba74" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-wand`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#fde047" />
          <stop offset="80%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="45%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id={`${uid}-blade`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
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
  single?: boolean;
}> = ({ cardId, uid, accent, dark, light, single }) => {
  const bodyFill = `url(#${uid}-body)`;
  const plateFill = TRIM[cardId] ? `url(#${uid}-trim)` : `url(#${uid}-plate)`;
  const coreFill = `url(#${uid}-core)`;

  if (cardId === 'fighter') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          {/* Cape trails behind the shoulders */}
          <path d="M-12,-9 L-32,0 L-12,9 Z" fill="#1e293b" stroke={accent} strokeWidth="1.4" opacity="0.95" />
          <path d="M-14,-3 L-26,0" stroke={light} strokeWidth="1" opacity="0.4" />
          <path d="M-20,-2 C-30,0 -33,5 -28,9" fill="none" stroke={light} strokeWidth="1" opacity="0.45" />
          {/* Kite shield on the left flank, overlapping the torso */}
          <g transform="translate(0,-15)">
            <path d="M-16,-12 L0,-16 L16,-12 L18,0 L16,12 L0,6 L-16,12 L-18,0 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="3" strokeLinejoin="round" />
            <path d="M-12,-9 L0,-12 L12,-9 L13,0 L12,8 L0,3 L-12,8 L-13,0 Z" fill={dark} stroke={accent} strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="0" cy="-1" r="5" fill={coreFill} stroke={light} strokeWidth="1" />
            <path d="M-6,6 L0,10 L6,6" fill="none" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="-9" cy="-7" r="1.5" fill={light} />
            <circle cx="9" cy="-7" r="1.5" fill={light} />
          </g>
          {/* Torso */}
          <path d="M-17,0 L-8,-13 L8,-14 L18,-6 L18,6 L8,14 L-8,13 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="3" strokeLinejoin="round" />
          <path d="M-17,0 L-8,-13 L8,-14 L18,-6 L18,6 L8,14 L-8,13 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-11,0 L-5,-8 L7,-9 L13,-4 L13,4 L7,9 L-5,8 Z" fill="none" stroke={light} strokeWidth="1.1" opacity="0.5" />
          <path d="M-6,0 L0,-6 L6,0 L0,6 Z" fill={coreFill} />
          {/* Pauldrons */}
          <ellipse cx="-3" cy="-13" rx="9.5" ry="5.5" fill={`url(#${uid}-metal)`} stroke="#facc15" strokeWidth="2" />
          <ellipse cx="-3" cy="13" rx="9.5" ry="5.5" fill={`url(#${uid}-metal)`} stroke="#facc15" strokeWidth="2" />
          <path d="M-10,-13 L4,-13" stroke={light} strokeWidth="1" opacity="0.6" />
          <path d="M-10,13 L4,13" stroke={light} strokeWidth="1" opacity="0.6" />
          {/* Helmet with visor and crest fin */}
          <path d="M9,-8 L21,-6 L25,0 L21,6 L9,8 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M14,-2 L23,-1.5 L23,1.5 L14,2 Z" fill={dark} />
          <rect x="15" y="-1.2" width="7" height="1.5" fill="#ffffff" opacity="0.9" />
          <path d="M10,-9 L14,-17 L18,-9 Z" fill="#facc15" />
          <path d="M11,-1 L20,-0.8 L20,0.8 L11,1 Z" fill="#facc15" opacity="0.8" />
          {/* Arm and sword */}
          <path d="M0,10 L8,9 L10,13 L2,14 Z" fill={dark} stroke={accent} strokeWidth="1.2" />
          <g transform="translate(8,11)">
            <g className="us-swing">
              <rect x="-3" y="-2.4" width="9" height="4.8" rx="1.6" fill={dark} stroke={light} strokeWidth="0.8" />
              <rect x="5" y="-7" width="4" height="14" rx="1.6" fill="#facc15" stroke="#7c2d12" strokeWidth="0.8" />
              <path d="M9,-3 L38,-2.4 L44,-1.2 L44,1.2 L38,2.4 L9,3 Z" fill={light} stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
              <path d="M10,-0.5 L42,-0.2" stroke="#ffffff" strokeWidth="0.8" opacity="0.9" />
            </g>
          </g>
          <circle className="us-core" r="5" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'archer') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="44" fill={`url(#${uid}-aura)`} />
          <path d="M-12,-8 L-30,0 L-12,8 Z" fill="#241436" stroke={accent} strokeWidth="1.4" opacity="0.95" />
          <path d="M-14,0 L-6,-11 L7,-12 L15,-6 L15,6 L7,12 L-6,11 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M-14,0 L-6,-11 L7,-12 L15,-6 L15,6 L7,12 L-6,11 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-9,0 L-3,-7 L7,-7 L11,0 L7,7 L-3,7 Z" fill="none" stroke={light} strokeWidth="1" opacity="0.45" />
          <path d="M-5,0 L0,-5 L5,0 L0,5 Z" fill={accent} />
          <ellipse cx="-4" cy="-10" rx="8" ry="5" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.6" />
          <ellipse cx="-4" cy="10" rx="8" ry="5" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.6" />
          <path d="M6,-8 C14,-14 24,-8 22,1 L15,-2 Z" fill={plateFill} stroke="#0b1220" strokeWidth="2" strokeLinejoin="round" />
          <path d="M10,-4 L19,-3.4 L19,1.6 L10,1 Z" fill={dark} />
          <rect x="11" y="-1.6" width="7" height="1.4" fill="#ffffff" opacity="0.9" />
          <path d="M6,-11 L10,-17 L14,-11 Z" fill="#f0abfc" />
          <g transform="translate(14,9)">
            <g className="us-bowflex">
              <path d="M2,-14 Q18,0 2,14" fill="none" stroke={`url(#${uid}-metal)`} strokeWidth="3" strokeLinecap="round" />
              <path d="M2,-14 Q20,0 2,14" fill="none" stroke={accent} strokeWidth="1.1" strokeLinecap="round" />
            </g>
            <line x1="2" y1="-14" x2="2" y2="14" stroke={light} strokeWidth="0.9" opacity="0.8" />
            <g className="us-draw">
              <line x1="-2" y1="0" x2="20" y2="0" stroke={light} strokeWidth="1.6" strokeLinecap="round" />
              <polygon points="23,0 18,-2.6 18,2.6" fill="#ffffff" />
              <circle cx="20" cy="0" r="1.2" fill="#ffffff" />
            </g>
          </g>
          <circle className="us-core" r="4.6" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'bulwark') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <path d="M-13,-10 L-32,0 L-13,10 Z" fill="#1b2739" stroke={accent} strokeWidth="1.4" opacity="0.95" />
          <path d="M-14,0 L-6,-12 L6,-13 L13,-6 L13,6 L6,13 L-6,12 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-14,0 L-6,-12 L6,-13 L13,-6 L13,6 L6,13 L-6,12 Z" fill={`url(#${uid}-shade)`} />
          <ellipse cx="-4" cy="-11" rx="8" ry="5" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.5" />
          <ellipse cx="-4" cy="11" rx="8" ry="5" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.5" />
          <circle cx="4" cy="0" r="7" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.8" />
          <rect x="8" y="-1.6" width="8" height="3.2" rx="1" fill={dark} />
          <rect x="9" y="-0.8" width="6" height="1.2" fill="#ffffff" opacity="0.9" />
          <g transform="translate(14,0)">
            <g className="us-swing">
              <path d="M0,-24 Q16,-27 22,-15 L22,15 Q16,27 0,24 Q-10,0 0,-24 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="3" strokeLinejoin="round" />
              <path d="M2,-17 Q12,-20 16,-11 L16,11 Q12,20 2,17 Q-5,0 2,-17 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="1.6" />
              <path d="M2,-17 Q12,-20 16,-11 L16,11 Q12,20 2,17 Q-5,0 2,-17 Z" fill={`url(#${uid}-shade)`} />
              <path d="M5,-10 H13 M5,0 H13 M5,10 H13" stroke={light} strokeWidth="1.1" opacity="0.55" />
              <circle cx="9" cy="0" r="4.4" fill={coreFill} />
              {[-15, 0, 15].map((y) => (
                <circle key={y} cx="19" cy={y} r="1.6" fill="#facc15" />
              ))}
            </g>
          </g>
          <circle className="us-core" r="4.4" fill={coreFill} opacity="0.7" />
        </g>
      </g>
    );
  }

  if (cardId === 'swarm') {
    const drones = single
      ? [{ x: 0, y: 0, s: 1.08, d: '0s' }]
      : [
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
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <g className="us-spin">
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`rotate(${i * 120})`}>
                <line x1="0" y1="0" x2="26" y2="0" stroke={dark} strokeWidth="4" strokeLinecap="round" />
                <ellipse cx="30" cy="0" rx="8" ry="3.4" fill={light} opacity="0.22" />
                <circle cx="30" cy="0" r="3.4" fill={dark} stroke={accent} strokeWidth="1.2" />
                <circle cx="30" cy="0" r="1.2" fill="#ffffff" />
              </g>
            ))}
          </g>
          <path d="M-12,0 L-4,-9 L8,-9 L13,-3 L13,3 L8,9 L-4,9 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-12,0 L-4,-9 L8,-9 L13,-3 L13,3 L8,9 L-4,9 Z" fill={`url(#${uid}-shade)`} />
          <rect x="-4" y="-7.6" width="4.4" height="15.2" rx="1.6" fill="#ffffff" opacity="0.95" />
          <rect x="-8.6" y="-2.4" width="15.2" height="4.8" rx="1.6" fill="#ffffff" opacity="0.95" />
          <circle r="31" fill="none" stroke={accent} strokeWidth="1.4" strokeDasharray="3 6" opacity="0.7" />
          <circle className="us-core" r="4.6" fill={coreFill} />
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${-10 + i * 9},8 L${-12 + i * 9},14`} stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
          ))}
        </g>
      </g>
    );
  }

  if (cardId === 'valkyrie') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          {[-1, 1].map((side) => (
            <g key={side} className="us-float" style={{ animationDelay: side > 0 ? '0.3s' : '0s' }}>
              {[0, 1, 2].map((i) => (
                <path
                  key={i}
                  d={`M${side * 5},${-5 + i * 5} Q${side * 22},${-20 + i * 7} ${side * 34},${-14 + i * 9} Q${side * 20},${-6 + i * 6} ${side * 5},${1 + i * 5} Z`}
                  fill={`url(#${uid}-trim)`}
                  stroke="#fef3c7"
                  strokeWidth="1"
                  opacity={0.34 + i * 0.1}
                />
              ))}
              <path d={`M${side * 7},0 L${side * 30},${-7}`} stroke="#facc15" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          ))}
          <path d="M-13,0 L-5,-10 L7,-11 L13,-5 L13,5 L7,11 L-5,10 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-13,0 L-5,-10 L7,-11 L13,-5 L13,5 L7,11 L-5,10 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-6,0 L0,-5 L6,0 L0,5 Z" fill={coreFill} />
          <ellipse cx="-2" cy="-9" rx="7" ry="4.6" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
          <ellipse cx="-2" cy="9" rx="7" ry="4.6" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
          <path d="M7,-7 C13,-12 21,-7 20,0 L14,-2 Z" fill={plateFill} stroke="#0b1220" strokeWidth="1.8" />
          <path d="M10,-3 L18,-3 L18,1 L10,1 Z" fill={dark} />
          <rect x="11" y="-1.6" width="6" height="1.2" fill="#ffffff" opacity="0.9" />
          <path d="M7,-9 L10,-16 L13,-9 Z" fill="#facc15" />
          <g transform="translate(8,9)">
            <g className="us-swing">
              <line x1="0" y1="0" x2="34" y2="-6" stroke={`url(#${uid}-metal)`} strokeWidth="3.4" strokeLinecap="round" />
              <path d="M30,-8 Q42,-12 44,-3 Q36,-1 30,-4 Z" fill={light} stroke="#ffffff" strokeWidth="1" />
              <circle cx="6" cy="-1" r="2.4" fill="#facc15" />
            </g>
          </g>
          <circle className="us-core" r="4.4" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'stalker') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="44" fill={`url(#${uid}-aura)`} />
          <path d="M-12,-9 L-34,0 L-12,9 Z" fill="#1b1030" stroke={accent} strokeWidth="1.5" />
          <path d="M-12,0 L-26,-6" stroke={light} strokeWidth="1" opacity="0.4" />
          <path d="M-14,0 L-6,-10 L6,-11 L14,-5 L14,5 L6,11 L-6,10 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-14,0 L-6,-10 L6,-11 L14,-5 L14,5 L6,11 L-6,10 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-5,0 L0,-6 L5,0 L0,6 Z" fill={coreFill} />
          <path d="M6,-8 L18,-6 L22,0 L18,6 L6,8 Z" fill={dark} stroke={accent} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12,-3 L18,-2.4 L18,2.4 L12,3 Z" fill={light} />
          <path d="M7,-10 L10,-17 L13,-10 Z" fill={accent} />
          <g className="us-wand">
            <g transform="translate(10,9) rotate(12)">
              <path d="M0,-2 L22,-1 L28,0 L22,1 L0,2 Z" fill={`url(#${uid}-metal)`} stroke="#ffffff" strokeWidth="0.8" />
              <rect x="-4" y="-3" width="5" height="6" rx="1.4" fill={dark} />
            </g>
            <g transform="translate(10,-9) rotate(-12)">
              <path d="M0,-2 L22,-1 L28,0 L22,1 L0,2 Z" fill={`url(#${uid}-metal)`} stroke="#ffffff" strokeWidth="0.8" />
              <rect x="-4" y="-3" width="5" height="6" rx="1.4" fill={dark} />
            </g>
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'cryomage') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          {[0, 1, 2].map((i) => {
            const a = (Math.PI * 2 * i) / 3 + 0.4;
            return (
              <g key={i} transform={`translate(${Math.cos(a) * 30}, ${Math.sin(a) * 24})`}>
                <g className="us-float" style={{ animationDelay: `${i * 0.3}s` }}>
                  <polygon points="0,-6 4,0 0,6 -4,0" fill={light} stroke={accent} strokeWidth="1" />
                  <circle r="7" fill={accent} opacity="0.18" />
                </g>
              </g>
            );
          })}
          <path d="M-18,0 L-6,-13 L10,-14 L18,-4 L14,8 L0,14 L-12,10 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-18,0 L-6,-13 L10,-14 L18,-4 L14,8 L0,14 L-12,10 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-8,0 L0,-7 L8,0 L0,7 Z" fill={accent} opacity="0.8" />
          <path d="M7,-7 C14,-12 22,-8 21,-1 L15,-3 Z" fill={dark} stroke={accent} strokeWidth="1.6" />
          <rect x="12" y="-2.6" width="7" height="1.8" fill="#ffffff" opacity="0.9" />
          <path d="M7,-9 L10,-16 L13,-9 Z" fill="#22d3ee" />
          <g transform="translate(6,8)">
            <g className="us-wand">
              <line x1="0" y1="0" x2="34" y2="-10" stroke={`url(#${uid}-metal)`} strokeWidth="3" strokeLinecap="round" />
              <polygon points="38,-14 44,-22 48,-12 42,-6" fill={light} stroke="#ffffff" strokeWidth="1" />
              <circle cx="42" cy="-13" r="2.4" fill="#ffffff" />
            </g>
          </g>
          <circle className="us-core" r="4.6" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'mortar') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <path d="M-22,-14 L16,-14 L24,0 L16,14 L-22,14 L-28,0 Z" fill={dark} stroke="#0b1220" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-22,-14 L16,-14 L24,0 L16,14 L-22,14 L-28,0 Z" fill={`url(#${uid}-shade)`} />
          {[-8, 4, 16].map((x) => (
            <rect key={x} x={x} y="-12" width="5" height="24" rx="2" fill="#facc15" opacity="0.65" />
          ))}
          <ellipse cx="0" cy="0" rx="15" ry="10" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="1.8" />
          <ellipse cx="0" cy="0" rx="15" ry="10" fill={`url(#${uid}-shade)`} />
          <circle cx="2" cy="0" r="5" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.2" />
          <circle cx="2" cy="0" r="2" fill={accent} />
          <g transform="translate(6,0)">
            <g className="us-wand">
              <rect x="0" y="-3.4" width="34" height="6.8" rx="3.4" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.2" />
              <rect x="28" y="-5" width="8" height="10" rx="2" fill={dark} stroke={accent} strokeWidth="1" />
              <circle cx="36" cy="0" r="2.6" fill={accent} opacity="0.8" />
            </g>
          </g>
          <path d="M-14,12 L-20,18 M-2,12 L-6,20 M10,12 L8,20" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  if (cardId === 'interceptor') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          {[-1, 1].map((s) => (
            <g key={'n' + s} transform={`translate(0, ${s * 15})`}>
              <rect x="-30" y="-6.2" width="44" height="12.4" rx="5.4" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.8" />
              <rect x="-24" y="-3.6" width="34" height="1.8" fill={light} opacity="0.55" />
              <rect x="-2" y="-8.8" width="12" height="3" rx="1.5" fill="#991b1b" opacity="0.95" />
              <circle cx="11" cy="0" r="6.2" fill={dark} stroke={accent} strokeWidth="1.6" />
              <circle cx="11" cy="0" r="3" fill={accent} />
              <circle cx="11" cy="0" r="1.2" fill="#ffffff" />
              <g className="us-jet">
                <polygon points="-29,-4.2 -44,0 -29,4.2" fill={accent} opacity="0.8" />
                <polygon points="-29,-2 -37,0 -29,2" fill="#ffffff" opacity="0.9" />
              </g>
              <circle cx="-22" cy="0" r="1.6" fill="#f97316" />
            </g>
          ))}
          {[-1, 1].map((s) => (
            <g key={'w' + s}>
              <path
                d={`M9,${s * 8} L-3,${s * 30} L-19,${s * 32} L-15,${s * 10} Z`}
                fill={`url(#${uid}-body)`}
                stroke="#0b1220"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d={`M6,${s * 10} L-6,${s * 28} L-15,${s * 29}`} fill="none" stroke="#991b1b" strokeWidth="2.6" strokeLinejoin="round" />
              <path d={`M0,${s * 14} L-10,${s * 27}`} fill="none" stroke={light} strokeWidth="0.9" opacity="0.55" />
              <path d={`M-9,${s * 31} L-17,${s * 32}`} fill="none" stroke="#991b1b" strokeWidth="2" />
              <rect x="-6" y={`${s > 0 ? 18 : -20}`} width="8" height="2.4" rx="1.2" fill={dark} opacity="0.8" />
            </g>
          ))}
          <path
            d="M46,0 L26,-6.4 L8,-9.6 L-14,-8 L-23,0 L-14,8 L8,9.6 L26,6.4 Z"
            fill={`url(#${uid}-body)`}
            stroke="#0b1220"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M46,0 L26,-6.4 L8,-9.6 L-14,-8 L-23,0 L-14,8 L8,9.6 L26,6.4 Z" fill={`url(#${uid}-shade)`} />
          <path d="M30,-2.6 L44,0 L30,2.6 Z" fill="#991b1b" />
          <path d="M22,-1 L40,-0.4" stroke={light} strokeWidth="1" opacity="0.6" />
          <path d="M14,-4.4 L3,-6 L-4,0 L3,6 L14,4.4 Z" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.2" />
          <path d="M11,-3.2 L5,-4 L1,0" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.75" />
          <path d="M-14,-7 L-21,0 L-14,7" fill="none" stroke={accent} strokeWidth="1.4" />
          {[-1, 1].map((s) => (
            <g key={'c' + s} transform={`translate(0, ${s * 30})`}>
              <rect x="2" y="-1.6" width="30" height="3.2" rx="1.6" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="0.8" />
              <circle cx="33" cy="0" r="2.2" fill="#991b1b" />
              <circle cx="-8" cy="0" r="2" fill={accent} opacity="0.8" />
            </g>
          ))}
          <g className="us-jet">
            <polygon points="-23,-5 -36,0 -23,5" fill={accent} opacity="0.55" />
          </g>
          <circle className="us-core" cx="-6" cy="0" r="4.4" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'sniper') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <path d="M-14,-8 L-32,0 L-14,8 Z" fill="#1b1030" stroke={accent} strokeWidth="1.4" />
          <path d="M-15,0 L-7,-11 L6,-12 L14,-6 L14,6 L6,12 L-7,11 Z" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-15,0 L-7,-11 L6,-12 L14,-6 L14,6 L6,12 L-7,11 Z" fill={`url(#${uid}-shade)`} />
          <ellipse cx="-3" cy="-10" rx="7" ry="4.4" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
          <ellipse cx="-3" cy="10" rx="7" ry="4.4" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.4" />
          <path d="M6,-8 L18,-6 L22,0 L18,6 L6,8 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2" />
          <rect x="10" y="-1.6" width="8" height="1.6" fill={accent} />
          <path d="M6,-10 L9,-17 L12,-10 Z" fill={accent} />
          <g transform="translate(12,-2)">
            <g className="us-wand">
              <rect x="-6" y="-3.4" width="16" height="6.8" rx="2" fill={dark} stroke="#0b1220" strokeWidth="1" />
              <rect x="6" y="-1.8" width="44" height="1.8" rx="0.9" fill={`url(#${uid}-metal)`} />
              <rect x="6" y="0.6" width="44" height="1.8" rx="0.9" fill={`url(#${uid}-metal)`} />
              <rect x="10" y="-0.6" width="38" height="1.2" fill={accent} />
              {[16, 28, 40].map((x) => (
                <circle key={x} cx={x} cy="0.6" r="2.2" fill="none" stroke={light} strokeWidth="1" opacity="0.85" />
              ))}
              <rect x="-2" y="-8" width="18" height="5" rx="2" fill={dark} stroke={accent} strokeWidth="1" />
              <circle cx="6" cy="-5.6" r="1.8" fill={light} />
            </g>
          </g>
          <circle className="us-core" cx="0" cy="0" r="4.4" fill={coreFill} />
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
          <g transform={`scale(${s})`}>
            <g className="us-swing">
              <path d="M-10,-16 L-32,-28 L-40,-12 L-22,2 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M-10,16 L-32,28 L-40,12 L-22,-2 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M-12,-14 L-28,-24" stroke={light} strokeWidth="1.4" opacity="0.5" />
              <path d="M-12,14 L-28,24" stroke={light} strokeWidth="1.4" opacity="0.5" />
              <path d="M-20,-18 L-26,-30 L-12,-24 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
              <path d="M-20,18 L-26,30 L-12,24 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
              <circle cx="-32" cy="-20" r="8" fill="#facc15" opacity="0.9" />
              <circle cx="-32" cy="20" r="8" fill="#facc15" opacity="0.9" />
            </g>
            <path d="M-20,0 L-8,-16 L14,-18 L24,-6 L24,6 L14,18 L-8,16 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M-20,0 L-8,-16 L14,-18 L24,-6 L24,6 L14,18 L-8,16 Z" fill={`url(#${uid}-shade)`} />
            <path d="M-10,-10 L4,-6 L-2,2 L-14,4 Z" fill="#334155" />
            <path d="M2,2 L16,-4 L20,4 L8,10 Z" fill="#334155" />
            <path d="M-6,-14 L2,-6 L-6,0" stroke="#facc15" strokeWidth="2.2" fill="none" />
            <path d="M8,6 L16,10" stroke="#facc15" strokeWidth="2" />
            <polygon points="14,-14 20,-24 26,-14" fill="#facc15" />
            <path d="M14,-9 L25,-7 L28,0 L25,7 L14,9 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="21" cy="-3" r="2.2" fill="#facc15" />
            <circle cx="21" cy="3" r="2.2" fill="#facc15" />
            <circle cx="22" cy="-3" r="0.9" fill="#ffffff" />
            <circle cx="22" cy="3" r="0.9" fill="#ffffff" />
            <circle cx="8" cy="-2" r="9" fill={`url(#${uid}-core)`} />
            <circle cx="8" cy="-2" r="3.4" fill="#ffffff" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'leviathan') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <g className="us-float">
            <path d="M-28,0 L-48,-16 L-42,0 L-48,16 Z" fill={plateFill} stroke={light} strokeWidth="1.6" />
            <path d="M-32,0 L-45,-9 L-41,0 L-45,9 Z" fill={accent} opacity="0.85" />
          </g>
          <g className="us-wand">
            <path d="M8,-18 Q22,-34 34,-26 Q26,-18 14,-12 Z" fill={plateFill} stroke={light} strokeWidth="1.4" />
            <path d="M8,18 Q22,34 34,26 Q26,18 14,12 Z" fill={plateFill} stroke={light} strokeWidth="1.4" />
            <path d="M10,-16 Q20,-28 28,-24" fill="none" stroke={light} strokeWidth="1" opacity="0.7" />
            <path d="M10,16 Q20,28 28,24" fill="none" stroke={light} strokeWidth="1" opacity="0.7" />
          </g>
          <ellipse rx="34" ry="24" fill={`url(#${uid}-body)`} stroke={light} strokeWidth="2.2" />
          <ellipse rx="34" ry="24" fill={`url(#${uid}-shade)`} />
          <ellipse rx="25" ry="16" fill={dark} opacity="0.35" />
          <path d="M-28,-10 Q0,-20 28,-10" fill="none" stroke={light} strokeWidth="1.4" opacity="0.6" />
          <path d="M-30,0 Q0,-10 30,0" fill="none" stroke={accent} strokeWidth="1.8" opacity="0.85" />
          <path d="M-28,10 Q0,20 28,10" fill="none" stroke={light} strokeWidth="1.2" opacity="0.45" />
          <path d="M-34,-8 L-46,-20 L-42,-6 Z" fill={accent} opacity="0.9" />
          <path d="M-34,8 L-46,20 L-42,6 Z" fill={accent} opacity="0.9" />
          <circle cx="22" cy="-8" r="5" fill="#fef9c3" stroke="#0f172a" strokeWidth="1.2" />
          <circle cx="22" cy="8" r="5" fill="#fef9c3" stroke="#0f172a" strokeWidth="1.2" />
          <circle cx="24" cy="-8" r="2.4" fill="#0f172a" />
          <circle cx="24" cy="8" r="2.4" fill="#0f172a" />
          <path d="M32,0 Q40,-3 42,0 Q40,3 32,0 Z" fill={dark} stroke={accent} strokeWidth="1" />
          <path d="M-6,-16 L-2,-22 M-6,16 L-2,22" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <circle className="us-core" cx="0" cy="0" r="5" fill={`url(#${uid}-core)`} />
        </g>
      </g>
    );
  }

  if (cardId === 'dreadnought') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="56" fill={`url(#${uid}-aura)`} />
          <g className="us-jet">
            {[-8, 0, 8].map((y) => (
              <polygon key={y} points={`-36,${y - 4} -50,${y} -36,${y + 4}`} fill={accent} opacity="0.65" />
            ))}
          </g>
          <path
            d="M52,0 L20,-16 L-16,-28 L-34,-28 L-36,-10 L-36,10 L-34,28 L-16,28 L20,16 Z"
            fill={`url(#${uid}-metal)`}
            stroke="#0b1220"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M52,0 L20,-16 L-16,-28 L-34,-28 L-36,-10 L-36,10 L-34,28 L-16,28 L20,16 Z"
            fill={`url(#${uid}-shade)`}
          />
          <path d="M44,-1 L18,-10 L-14,-20 L-30,-20 L-32,-7 L-32,7 L-30,20 L-14,20 L18,10 Z" fill={light} opacity="0.16" />
          <path d="M46,0 L20,-11 L-16,-22 M46,0 L20,11 L-16,22" fill="none" stroke={dark} strokeWidth="1.2" opacity="0.7" />
          <path d="M36,-6 L8,-14 M36,6 L8,14 M26,-9 L-6,-18 M26,9 L-6,18" fill="none" stroke={dark} strokeWidth="1" opacity="0.55" />
          {[-24, -14, -4, 6, 16].map((x, i) => (
            <g key={x}>
              <rect x={x} y={-6 - i * 0.6} width="5" height="2" fill={accent} opacity="0.5" />
              <rect x={x} y={4 + i * 0.6} width="5" height="2" fill={accent} opacity="0.5" />
            </g>
          ))}
          <path d="M-34,-12 L-22,-16 L-22,-8 L-34,-6 Z" fill={`url(#${uid}-steel)`} stroke="#0b1220" strokeWidth="1.4" />
          <path d="M-34,12 L-22,16 L-22,8 L-34,6 Z" fill={`url(#${uid}-steel)`} stroke="#0b1220" strokeWidth="1.4" />
          <path d="M-22,-15 L-4,-10 L-4,10 L-22,15 Z" fill={`url(#${uid}-steel)`} stroke="#0b1220" strokeWidth="2" strokeLinejoin="round" />
          <path d="M-22,-15 L-4,-10 L-4,10 L-22,15 Z" fill={`url(#${uid}-shade)`} />
          <path d="M-18,-9 L-8,-7 L-8,7 L-18,9 Z" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.4" />
          <path d="M-16,-4 L-10,-3 L-10,3 L-16,4 Z" fill={accent} opacity="0.9" />
          <circle cx="-17" cy="-12" r="4" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.2" />
          <circle cx="-17" cy="12" r="4" fill={`url(#${uid}-metal)`} stroke={accent} strokeWidth="1.2" />
          <circle cx="-17" cy="-12" r="1.6" fill={accent} />
          <circle cx="-17" cy="12" r="1.6" fill={accent} />
          <rect x="-2" y="-5" width="16" height="10" rx="2" fill="#0b1220" stroke={accent} strokeWidth="1.2" />
          <rect x="2" y="-2.4" width="10" height="2" fill="#38bdf8" opacity="0.9" />
          <rect x="2" y="0.6" width="10" height="2" fill="#38bdf8" opacity="0.6" />
          <path d="M-36,-8 L-40,-6 L-40,6 L-36,8 Z" fill={`url(#${uid}-steel)`} stroke="#0b1220" strokeWidth="1.4" />
          {[-8, 0, 8].map((y) => (
            <g key={'e' + y}>
              <circle cx="-37" cy={y} r="4.6" fill="#0b1220" stroke={accent} strokeWidth="1.2" />
              <circle cx="-37" cy={y} r="2.8" fill="#38bdf8" />
              <circle cx="-37" cy={y} r="1.2" fill="#ffffff" />
            </g>
          ))}
          {[
            [10, -9],
            [10, 9],
            [-2, -12],
            [-2, 12],
            [24, -7],
            [24, 7],
          ].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="2.2" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="0.8" />
              <rect x={x - 0.6} y={y - 4} width="1.2" height="3" fill={accent} />
            </g>
          ))}
          <circle className="us-core" cx="-10" cy="0" r="3.4" fill={coreFill} />
        </g>
      </g>
    );
  }

  if (cardId === 'imp') {
    return (
      <g className="us-bob">
        <g className="us-rig">
          <circle r="42" fill={`url(#${uid}-aura)`} />
          {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <line key={i} x1={Math.cos(a) * 17} y1={Math.sin(a) * 17} x2={Math.cos(a) * 27} y2={Math.sin(a) * 27} stroke="#7c2d12" strokeWidth="4" strokeLinecap="round" />
            );
          })}
          <circle r="20" fill={bodyFill} stroke="#0b1220" strokeWidth="2.6" />
          <circle r="20" fill={`url(#${uid}-shade)`} />
          <circle r="13" fill={dark} opacity="0.4" />
          <path d="M2,-12 Q10,-4 8,6" fill="none" stroke="#7c2d12" strokeWidth="2" />
          <path d="M1,6 Q7,11 13,5" fill="none" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M4,7 L5,9 M8,8.6 L8.6,10.4" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="10" cy="-4" r="6.4" fill="#fff7ed" />
          <circle cx="12" cy="-4" r="2.8" fill="#7c2d12" />
          <circle cx="13" cy="-5" r="1" fill="#ffffff" />
          <path d="M-4,-16 Q-8,-26 -2,-30" fill="none" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
          <circle className="us-core" cx="-2" cy="-30" r="5.4" fill={coreFill} />
          <path d="M-6,12 L-10,20 M6,12 L10,20" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="-10" cy="21" r="2" fill={accent} />
          <circle cx="10" cy="21" r="2" fill={accent} />
        </g>
      </g>
    );
  }

  if (cardId === 'pylon') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.4s' }}>
        <g className="us-rig">
          <circle r="48" fill={`url(#${uid}-aura)`} />
          <circle r="35" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.6" />
          <circle r="35" fill={`url(#${uid}-shade)`} />
          <circle r="28" fill={bodyFill} stroke={accent} strokeWidth="1.8" />
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <rect x="-3.4" y="-36" width="6.8" height="12" rx="2.4" fill={accent} />
              <circle cx="0" cy="-38" r="3" fill={light} />
            </g>
          ))}
          <g className="us-spin">
            <circle r="24" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="5 7" opacity="0.8" />
          </g>
          <circle r="16" fill={dark} opacity="0.55" />
          <polygon points="0,-22 11,0 0,22 -11,0" fill={bodyFill} stroke="#ffffff" strokeWidth="1.6" strokeLinejoin="round" />
          <polygon points="0,-16 5,0 0,16" fill="#ffffff" opacity="0.85" />
          <circle className="us-core" r="8" fill={coreFill} />
          {[45, 135, 225, 315].map((a) => (
            <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 31} cy={Math.sin((a * Math.PI) / 180) * 31} r="1.8" fill={light} />
          ))}
        </g>
      </g>
    );
  }

  if (cardId === 'crossbow') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.6s' }}>
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <circle r="36" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.6" />
          <circle r="36" fill={`url(#${uid}-shade)`} />
          <circle r="28" fill={dark} stroke={accent} strokeWidth="1.8" />
          <g className="us-bowflex">
            <path d="M-32,10 Q0,-26 32,10" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
            <path d="M-32,10 Q0,-24 32,10" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <line x1="-32" y1="10" x2="0" y2="16" stroke={light} strokeWidth="1.4" />
          <line x1="32" y1="10" x2="0" y2="16" stroke={light} strokeWidth="1.4" />
          <g className="us-draw">
            <rect x="-2.4" y="-30" width="4.8" height="44" rx="2.4" fill={`url(#${uid}-metal)`} stroke="#ffffff" strokeWidth="0.8" />
            <polygon points="0,-40 6,-28 -6,-28" fill="#ffffff" />
          </g>
          <rect x="-14" y="8" width="28" height="14" rx="5" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.6" />
          <circle cx="0" cy="15" r="4.6" fill={accent} stroke="#0b1220" strokeWidth="1.2" />
          <circle className="us-core" cx="0" cy="15" r="2" fill="#ffffff" />
          {[0, 90, 180, 270].map((a) => (
            <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 31} cy={Math.sin((a * Math.PI) / 180) * 31} r="1.8" fill={light} />
          ))}
        </g>
      </g>
    );
  }

  if (cardId === 'drill') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.2s' }}>
        <g className="us-rig">
          <circle r="46" fill={`url(#${uid}-aura)`} />
          <circle r="34" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.6" />
          <circle r="34" fill={`url(#${uid}-shade)`} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <rect key={a} x="-4" y="-34" width="8" height="10" rx="2" fill="#facc15" opacity="0.75" transform={`rotate(${a})`} />
          ))}
          <circle r="24" fill={dark} stroke={accent} strokeWidth="1.8" />
          <g className="us-wheel" style={{ animationDuration: '1.1s' }}>
            <circle r="20" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="1.6" />
            <path d="M0,-20 L6,-6 L20,0 L6,6 L0,20 L-6,6 L-20,0 L-6,-6 Z" fill={accent} opacity="0.9" />
            <circle r="6" fill={dark} />
            <circle r="2.6" fill="#ffffff" />
          </g>
          <circle r="27" fill="none" stroke={light} strokeWidth="1.2" strokeDasharray="3 6" opacity="0.6" />
          <g className="us-smoke">
            <circle cx="-22" cy="24" r="6" fill="#94a3b8" opacity="0.28" />
            <circle cx="20" cy="26" r="4.6" fill="#94a3b8" opacity="0.22" />
          </g>
        </g>
      </g>
    );
  }

  if (cardId === 'reactor') {
    return (
      <g className="us-bob" style={{ animationDuration: '3.8s' }}>
        <g className="us-rig">
          <circle r="50" fill={`url(#${uid}-aura)`} />
          <polygon points="0,-38 33,-19 33,19 0,38 -33,19 -33,-19" fill={`url(#${uid}-metal)`} stroke="#0b1220" strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="0,-32 27,-16 27,16 0,32 -27,16 -27,-16" fill={bodyFill} stroke={accent} strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="0,-24 20,-12 20,12 0,24 -20,12 -20,-12" fill={dark} opacity="0.55" />
          <g className="us-spin">
            <polygon points="0,-20 7,-5 0,5 -7,-5" fill={light} opacity="0.9" />
            <polygon points="0,20 7,5 0,-5 -7,5" fill={accent} opacity="0.9" />
          </g>
          <circle r="14" fill={`url(#${uid}-core)`} />
          <circle r="5" fill="#ffffff" />
          <g className="us-spin">
            <circle r="30" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="5 8" opacity="0.8" />
          </g>
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={`rotate(${a}) translate(0,-34)`}>
              <polygon points="0,-5 6,0 0,5 -6,0" fill={light} />
              <circle r="8" fill={accent} opacity="0.16" />
            </g>
          ))}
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