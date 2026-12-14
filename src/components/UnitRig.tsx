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
  icebreaker: 1.15,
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
          {team && mode !== 'sprite' && family !== 'building' && (
            <g>
              <ellipse cy="34" rx="30" ry="9" fill={teamColor} opacity="0.16" />
              <ellipse cy="34" rx="30" ry="9" fill="none" stroke={teamColor} strokeWidth="1.8" opacity="0.75" />
            </g>
          )}
          {inner}
          {state === 'attack' &&
            cardId !== 'fighter' &&
            cardId !== 'archer' &&
            cardId !== 'bulwark' &&
            cardId !== 'swarm' &&
            cardId !== 'medic' &&
            cardId !== 'valkyrie' &&
            cardId !== 'stalker' &&
            cardId !== 'cryomage' &&
            cardId !== 'mortar' &&
            cardId !== 'sniper' &&
            cardId !== 'golem' &&
            cardId !== 'golemite' &&
            cardId !== 'leviathan' &&
            cardId !== 'pylon' &&
            cardId !== 'crossbow' &&
            cardId !== 'log' &&
            cardId !== 'drill' &&
            cardId !== 'imp' &&
            cardId !== 'shards' &&
            cardId !== 'wasps' &&
            cardId !== 'raider' &&
            cardId !== 'duelist' &&
            cardId !== 'pyromancer' &&
            cardId !== 'colossus' &&
            cardId !== 'dreadnought' &&
            cardId !== 'interceptor' &&
            cardId !== 'necromancer' &&
            cardId !== 'drake' &&
            cardId !== 'rocket' &&
            cardId !== 'desant' &&
            cardId !== 'fang' &&
            cardId !== 'crater' &&
            cardId !== 'icebreaker' && (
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
    // The factory rig animates its own hatch/portal burst, so no generic FX here.
    return <></>;
  }

  if (cardId === 'orb') {
    // The meteor rig animates its own fall and impact, so no generic FX here.
    return <></>;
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
    // The cluster rig animates its own airburst, so no generic FX here.
    return <></>;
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

  if (cardId === 'fighter') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-armor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c8d2dc" />
              <stop offset="50%" stopColor="#8b99a8" />
              <stop offset="100%" stopColor="#535f6d" />
            </linearGradient>
            <linearGradient id={`${uid}-dplate`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2c3545" />
              <stop offset="100%" stopColor="#181e28" />
            </linearGradient>
            <linearGradient id={`${uid}-crystal2`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7ef9f5" />
              <stop offset="50%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
            <linearGradient id={`${uid}-plasma`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="60%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-guard-body">
            <g className="us-guard-sword">
              <polygon points="115,134 182,138 192,143 182,148 115,146" fill={`url(#${uid}-plasma)`} filter={`url(#${uid}-glow)`} />
              <polygon points="115,138 184,142 184,144 115,143" fill="#ffffff" opacity="0.85" />
              <rect x="108" y="130" width="10" height="22" rx="2" fill="#f59e0b" stroke="#0b0f17" strokeWidth="3.5" />
              <circle cx="113" cy="141" r="3" fill="#38bdf8" />
            </g>
            <g className="us-guard-shield">
              <path d="M 95,46 L 138,52 L 150,74 L 132,84 L 95,72 Z" fill={`url(#${uid}-dplate)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <path d="M 104,52 L 134,57 L 142,72 L 128,78 L 104,68 Z" fill={`url(#${uid}-crystal2)`} stroke="#0b0f17" strokeWidth="2.5" />
              <path d="M 140,49 Q 158,64 136,87" fill="none" stroke="#4deeea" strokeWidth="3.5" strokeLinecap="round" filter={`url(#${uid}-glow)`} />
              <circle cx="105" cy="54" r="3.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
              <circle cx="129" cy="76" r="3.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <polygon points="56,74 78,66 78,134 56,126 64,100" fill="#0f766e" stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="62,82 76,77 76,123 62,118 68,100" fill="#14b8a6" />
            <polygon points="74,64 122,72 130,100 122,128 74,136 68,100" fill={`url(#${uid}-armor)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <polygon points="95,78 118,86 118,114 95,122" fill={`url(#${uid}-crystal2)`} stroke="#0b0f17" strokeWidth="3" />
            <g className="us-guard-shoulder-l">
              <polygon points="78,54 114,58 110,80 74,76" fill={`url(#${uid}-armor)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <line x1="82" y1="62" x2="108" y2="65" stroke="#f59e0b" strokeWidth="3" />
            </g>
            <g className="us-guard-shoulder-r">
              <polygon points="78,146 114,142 110,120 74,124" fill={`url(#${uid}-armor)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <line x1="82" y1="138" x2="108" y2="135" stroke="#f59e0b" strokeWidth="3" />
            </g>
            <polygon points="86,84 114,88 122,100 114,112 86,116 80,100" fill={`url(#${uid}-dplate)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="110,91 119,100 110,109 106,100" fill="#4deeea" filter={`url(#${uid}-glow)`} />
            <polygon points="84,97 106,98 106,102 84,103" fill="#f59e0b" stroke="#0b0f17" strokeWidth="1.5" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'archer') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-suit`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b475c" />
              <stop offset="100%" stopColor="#1b2230" />
            </linearGradient>
            <linearGradient id={`${uid}-cloakg`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#14b8a6" />
            </linearGradient>
            <linearGradient id={`${uid}-bowmetal`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
            <linearGradient id={`${uid}-prism`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="50%" stopColor="#4deeea" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glow2`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-ranger-body">
            <g className="us-ranger-cloak">
              <polygon points="38,76 80,68 80,132 38,124 48,100" fill={`url(#${uid}-cloakg)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="44,83 76,77 76,123 44,117 53,100" fill="#2dd4bf" opacity="0.45" />
              <line x1="48" y1="88" x2="72" y2="85" stroke="#dc2626" strokeWidth="2.5" />
              <line x1="48" y1="112" x2="72" y2="115" stroke="#dc2626" strokeWidth="2.5" />
            </g>
            <g transform="rotate(-18 68 82)">
              <rect x="52" y="75" width="28" height="12" rx="3" fill="#1e293b" stroke="#0b0f17" strokeWidth="3.5" />
              <circle cx="54" cy="79" r="2.2" fill="#4deeea" filter={`url(#${uid}-glow2)`} />
              <circle cx="54" cy="83" r="2.2" fill="#4deeea" filter={`url(#${uid}-glow2)`} />
            </g>
            <path d="M 96,74 L 128,96" stroke="#1e293b" strokeWidth="11" strokeLinecap="round" />
            <path d="M 96,74 L 128,96" stroke="#0b0f17" strokeWidth="4" strokeLinecap="round" fill="none" />
            <polygon points="74,72 110,78 116,100 110,122 74,128 68,100" fill={`url(#${uid}-suit)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="94,88 110,94 110,106 94,112" fill="#4deeea" stroke="#0b0f17" strokeWidth="2.5" />
            <g className="us-ranger-shoulder-l">
              <polygon points="76,65 104,69 101,85 73,82" fill={`url(#${uid}-bowmetal)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="80" y1="71" x2="99" y2="73" stroke="#dc2626" strokeWidth="2.5" />
            </g>
            <g className="us-ranger-shoulder-r">
              <polygon points="76,135 104,131 101,115 73,118" fill={`url(#${uid}-bowmetal)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="80" y1="129" x2="99" y2="127" stroke="#dc2626" strokeWidth="2.5" />
            </g>
            <polygon points="78,86 104,89 113,100 104,111 78,114 73,100" fill="#0f766e" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="101,92 111,100 101,108 97,100" fill="#4deeea" filter={`url(#${uid}-glow2)`} />
            <g className="us-ranger-limb-top">
              <path d="M 128,94 L 136,64 L 116,44" fill="none" stroke="#0b0f17" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 128,94 L 136,64 L 116,44" fill="none" stroke={`url(#${uid}-bowmetal)`} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="116" cy="44" r="3.5" fill="#dc2626" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <g className="us-ranger-limb-bot">
              <path d="M 128,106 L 136,136 L 116,156" fill="none" stroke="#0b0f17" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 128,106 L 136,136 L 116,156" fill="none" stroke={`url(#${uid}-bowmetal)`} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="116" cy="156" r="3.5" fill="#dc2626" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <rect x="123" y="91" width="9" height="18" rx="2" fill="#dc2626" stroke="#0b0f17" strokeWidth="3" />
            <polygon points="132,96 140,100 132,104" fill="#4deeea" filter={`url(#${uid}-glow2)`} />
            <polyline points="116,44 116,100 116,156" fill="none" stroke="#4deeea" strokeWidth="2" filter={`url(#${uid}-glow2)`} />
            <g className="us-ranger-draw">
              <path d="M 96,125 L 116,100" stroke="#1e293b" strokeWidth="10" strokeLinecap="round" />
              <circle cx="116" cy="100" r="5" fill="#e2e8f0" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
            <g className="us-ranger-arrow-ready">
              <line x1="114" y1="100" x2="152" y2="100" stroke={`url(#${uid}-prism)`} strokeWidth="3" filter={`url(#${uid}-glow2)`} />
              <polygon points="148,95 162,100 148,105 151,100" fill="#ffffff" />
            </g>
            <g className="us-ranger-arrow-shot" opacity="0">
              <line x1="114" y1="100" x2="158" y2="100" stroke={`url(#${uid}-prism)`} strokeWidth="3.5" filter={`url(#${uid}-glow2)`} />
              <polygon points="152,94 168,100 152,106 156,100" fill="#ffffff" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'bulwark') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-steelh`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`${uid}-armord`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-shieldface`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="65%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <filter id={`${uid}-glow3`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-bastion-body">
            <g>
              <rect x="40" y="64" width="24" height="16" rx="3" fill={`url(#${uid}-armord)`} stroke="#0b0f17" strokeWidth="4" />
              <circle cx="44" cy="72" r="5" fill="#f59e0b" />
              <circle cx="44" cy="72" r="2.5" fill="#38bdf8" filter={`url(#${uid}-glow3)`} />
              <rect x="40" y="120" width="24" height="16" rx="3" fill={`url(#${uid}-armord)`} stroke="#0b0f17" strokeWidth="4" />
              <circle cx="44" cy="128" r="5" fill="#f59e0b" />
              <circle cx="44" cy="128" r="2.5" fill="#38bdf8" filter={`url(#${uid}-glow3)`} />
            </g>
            <polygon points="56,52 118,58 130,100 118,142 56,148 48,100" fill={`url(#${uid}-steelh)`} stroke="#0b0f17" strokeWidth="5.5" strokeLinejoin="round" />
            <rect x="62" y="76" width="28" height="48" rx="4" fill={`url(#${uid}-armord)`} stroke="#0b0f17" strokeWidth="4" />
            <rect x="68" y="84" width="16" height="12" rx="2" fill="#38bdf8" filter={`url(#${uid}-glow3)`} />
            <rect x="68" y="104" width="16" height="12" rx="2" fill="#38bdf8" filter={`url(#${uid}-glow3)`} />
            <g className="us-bastion-pauldron-l">
              <polygon points="66,40 116,44 112,72 62,68" fill={`url(#${uid}-steelh)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <circle cx="88" cy="56" r="6" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
            <g className="us-bastion-pauldron-r">
              <polygon points="66,160 116,156 112,128 62,132" fill={`url(#${uid}-steelh)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <circle cx="88" cy="144" r="6" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
            <polygon points="88,82 114,86 120,100 114,114 88,118 82,100" fill={`url(#${uid}-armord)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <line x1="112" y1="90" x2="112" y2="110" stroke="#4deeea" strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glow3)`} />
            <g className="us-bastion-shield">
              <path d="M 122,30 L 146,38 L 156,100 L 146,162 L 122,170 L 116,100 Z" fill={`url(#${uid}-shieldface)`} stroke="#0b0f17" strokeWidth="5.5" strokeLinejoin="round" />
              <polygon points="126,46 142,52 148,100 142,148 126,154" fill={`url(#${uid}-armord)`} stroke="#0b0f17" strokeWidth="3" />
              <circle cx="136" cy="56" r="5.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
              <circle cx="138" cy="100" r="6.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
              <circle cx="136" cy="144" r="5.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
              <path className="us-bastion-barrier" d="M 152,28 Q 174,100 152,172" fill="none" stroke="#4deeea" strokeWidth="4.5" strokeLinecap="round" filter={`url(#${uid}-glow3)`} />
            </g>
            <path className="us-bastion-wave" opacity="0" d="M 164,34 Q 192,100 164,166" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" filter={`url(#${uid}-glow3)`} />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'swarm') {
    const drones = single
      ? [{ x: 100, y: 100, cls: 'us-swarm-d1' }]
      : [
          { x: 115, y: 58, cls: 'us-swarm-d1' },
          { x: 115, y: 142, cls: 'us-swarm-d2' },
          { x: 65, y: 82, cls: 'us-swarm-d3' },
          { x: 65, y: 118, cls: 'us-swarm-d4' },
        ];
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-dronehull`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="60%" stopColor="#2dd4bf" />
              <stop offset="100%" stopColor="#99f6e4" />
            </linearGradient>
            <linearGradient id={`${uid}-wingd`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <filter id={`${uid}-glow4`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <g id={`${uid}-drone`}>
              <polygon className="us-swarm-flame" points="-14,-4 -26,0 -14,4" fill="#4deeea" filter={`url(#${uid}-glow4)`} />
              <polygon points="-10,-16 8,-7 2,-2 -12,-6" fill={`url(#${uid}-wingd)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <polygon points="-10,16 8,7 2,2 -12,6" fill={`url(#${uid}-wingd)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <line x1="-8" y1="-13" x2="3" y2="-8" stroke="#dc2626" strokeWidth="2" />
              <line x1="-8" y1="13" x2="3" y2="8" stroke="#dc2626" strokeWidth="2" />
              <polygon points="-14,-6 6,-8 18,0 6,8 -14,6 -10,0" fill={`url(#${uid}-dronehull)`} stroke="#0b0f17" strokeWidth="3.2" strokeLinejoin="round" />
              <line x1="8" y1="-6" x2="21" y2="-4" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="8" y1="6" x2="21" y2="4" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
              <polygon points="4,-3 12,0 4,3 2,0" fill="#ffffff" filter={`url(#${uid}-glow4)`} />
              <g className="us-swarm-laser" opacity="0">
                <line x1="18" y1="-4" x2="32" y2="-4" stroke="#4deeea" strokeWidth="2.5" strokeLinecap="round" filter={`url(#${uid}-glow4)`} />
                <line x1="18" y1="4" x2="32" y2="4" stroke="#4deeea" strokeWidth="2.5" strokeLinecap="round" filter={`url(#${uid}-glow4)`} />
              </g>
            </g>
          </defs>
          {drones.map((d, i) => (
            <g key={i} transform={`translate(${d.x}, ${d.y})`}>
              <use href={`#${uid}-drone`} className={d.cls} style={{ animationDelay: `${i * 0.15}s` }} />
            </g>
          ))}
        </svg>
      </g>
    );
  }

  if (cardId === 'medic') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-medhull`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="55%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
            <linearGradient id={`${uid}-techd`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-healg`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#a7f3d0" />
            </linearGradient>
            <filter id={`${uid}-glow5`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-repair-drone">
            <g>
              <polygon className="us-repair-flame" points="42,74 26,80 42,86" fill="#38bdf8" filter={`url(#${uid}-glow5)`} />
              <polygon className="us-repair-flame" points="42,114 26,120 42,126" fill="#38bdf8" filter={`url(#${uid}-glow5)`} />
              <rect x="42" y="72" width="18" height="16" rx="3" fill={`url(#${uid}-techd)`} stroke="#0b0f17" strokeWidth="4" />
              <rect x="42" y="112" width="18" height="16" rx="3" fill={`url(#${uid}-techd)`} stroke="#0b0f17" strokeWidth="4" />
            </g>
            <polygon points="68,54 104,64 98,78 62,72" fill={`url(#${uid}-techd)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="68,146 104,136 98,122 62,128" fill={`url(#${uid}-techd)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <g className="us-repair-arm-top">
              <path d="M 110,76 L 136,72 L 146,84" fill="none" stroke="#0b0f17" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 110,76 L 136,72 L 146,84" fill="none" stroke="#94a3b8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="146" cy="84" r="4.5" fill="#34d399" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <g className="us-repair-arm-bot">
              <path d="M 110,124 L 136,128 L 146,116" fill="none" stroke="#0b0f17" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 110,124 L 136,128 L 146,116" fill="none" stroke="#94a3b8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="146" cy="116" r="4.5" fill="#34d399" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <polygon points="56,74 108,68 128,86 128,114 108,132 56,126 50,100" fill={`url(#${uid}-medhull)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="66,82 102,79 112,100 102,121 66,118" fill={`url(#${uid}-techd)`} stroke="#0b0f17" strokeWidth="3" />
            <g className="us-repair-core" filter={`url(#${uid}-glow5)`}>
              <rect x="83" y="88" width="8" height="24" rx="1.5" fill={`url(#${uid}-healg)`} />
              <rect x="75" y="96" width="24" height="8" rx="1.5" fill={`url(#${uid}-healg)`} />
            </g>
            <polygon points="122,91 136,94 136,106 122,109" fill="#34d399" stroke="#0b0f17" strokeWidth="3" />
            <g className="us-repair-beam" opacity="0">
              <line x1="136" y1="100" x2="188" y2="100" stroke="#34d399" strokeWidth="5" strokeLinecap="round" filter={`url(#${uid}-glow5)`} />
              <line x1="136" y1="100" x2="188" y2="100" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            </g>
            <g className="us-repair-spark" opacity="0">
              <rect x="181" y="90" width="6" height="20" rx="1" fill="#34d399" filter={`url(#${uid}-glow5)`} />
              <rect x="174" y="97" width="20" height="6" rx="1" fill="#34d399" filter={`url(#${uid}-glow5)`} />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'valkyrie') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-varmor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-bladefire`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ea580c" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fef08a" />
            </linearGradient>
            <linearGradient id={`${uid}-shaft`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <filter id={`${uid}-glow6`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-vortex-ring">
            <circle cx="100" cy="100" r="82" fill="none" stroke="#f59e0b" strokeWidth="8" strokeDasharray="190 70 160 80" strokeLinecap="round" filter={`url(#${uid}-glow6)`} />
            <circle cx="100" cy="100" r="74" fill="none" stroke="#fef08a" strokeWidth="3" strokeDasharray="140 120 120 120" strokeLinecap="round" />
          </g>
          <g className="us-vortex-body">
            <polygon points="48,74 76,78 74,90 42,84" fill="#ea580c" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="48,126 76,122 74,110 42,116" fill="#ea580c" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="74,70 112,76 120,100 112,124 74,130 68,100" fill={`url(#${uid}-varmor)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="94,88 112,94 112,106 94,112" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
            <g className="us-vortex-shoulder-l">
              <polygon points="74,58 108,65 103,82 70,76" fill={`url(#${uid}-shaft)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="78" y1="65" x2="101" y2="70" stroke="#f59e0b" strokeWidth="2.5" />
            </g>
            <g className="us-vortex-shoulder-r">
              <polygon points="74,142 108,135 103,118 70,124" fill={`url(#${uid}-shaft)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="78" y1="135" x2="101" y2="130" stroke="#f59e0b" strokeWidth="2.5" />
            </g>
            <polygon points="82,84 108,88 117,100 108,112 82,116 76,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="105,91 115,100 105,109 101,100" fill="#f59e0b" filter={`url(#${uid}-glow6)`} />
          </g>
          <g className="us-vortex-glaive">
            <circle cx="116" cy="84" r="5.5" fill="#cbd5e1" stroke="#0b0f17" strokeWidth="2.5" />
            <circle cx="116" cy="116" r="5.5" fill="#cbd5e1" stroke="#0b0f17" strokeWidth="2.5" />
            <rect x="112" y="42" width="8" height="116" rx="3" fill={`url(#${uid}-shaft)`} stroke="#0b0f17" strokeWidth="3.5" />
            <rect x="110" y="92" width="12" height="16" rx="2" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
            <path d="M 116,44 C 132,34 148,18 142,10 C 128,16 114,28 112,44 Z" fill={`url(#${uid}-bladefire)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" filter={`url(#${uid}-glow6)`} />
            <path d="M 118,40 C 130,30 140,18 139,14" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <path d="M 116,156 C 100,166 84,182 90,190 C 104,184 118,172 120,156 Z" fill={`url(#${uid}-bladefire)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" filter={`url(#${uid}-glow6)`} />
            <path d="M 114,160 C 102,170 92,182 93,186" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'stalker') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-obsidian`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#090d16" />
            </linearGradient>
            <linearGradient id={`${uid}-phase`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7e22ce" />
              <stop offset="55%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <linearGradient id={`${uid}-shadowcloak`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#4c1d95" />
            </linearGradient>
            <filter id={`${uid}-glow7`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <circle className="us-shadow-ring" cx="100" cy="100" r="64" fill="none" stroke="#c084fc" strokeWidth="2.5" strokeDasharray="12 12" opacity="0" />
          <circle className="us-shadow-burst" cx="100" cy="100" r="62" fill="none" stroke="#e879f9" strokeWidth="5" opacity="0" filter={`url(#${uid}-glow7)`} />
          <g className="us-shadow-unit">
            <g className="us-shadow-body">
              <g className="us-shadow-cloak">
                <polygon points="34,70 78,74 74,94 42,88" fill={`url(#${uid}-shadowcloak)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="34,130 78,126 74,106 42,112" fill={`url(#${uid}-shadowcloak)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <line x1="42" y1="78" x2="68" y2="81" stroke="#c084fc" strokeWidth="2" />
                <line x1="42" y1="122" x2="68" y2="119" stroke="#c084fc" strokeWidth="2" />
              </g>
              <g className="us-shadow-blade-l">
                <polygon points="106,68 158,62 170,68 156,74 106,76" fill={`url(#${uid}-phase)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" filter={`url(#${uid}-glow7)`} />
                <line x1="112" y1="69" x2="160" y2="68" stroke="#ffffff" strokeWidth="1.8" />
                <rect x="96" y="64" width="16" height="14" rx="3" fill="#1e293b" stroke="#0b0f17" strokeWidth="3.5" />
              </g>
              <g className="us-shadow-blade-r">
                <polygon points="106,132 158,138 170,132 156,126 106,124" fill={`url(#${uid}-phase)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" filter={`url(#${uid}-glow7)`} />
                <line x1="112" y1="131" x2="160" y2="132" stroke="#ffffff" strokeWidth="1.8" />
                <rect x="96" y="122" width="16" height="14" rx="3" fill="#1e293b" stroke="#0b0f17" strokeWidth="3.5" />
              </g>
              <polygon points="72,72 110,78 118,100 110,122 72,128 66,100" fill={`url(#${uid}-obsidian)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="82,90 100,94 100,106 82,110" fill="#a855f7" stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glow7)`} />
              <polygon points="74,62 104,68 100,83 70,78" fill="#334155" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="74,138 104,132 100,117 70,122" fill="#334155" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="78,84 108,88 118,100 108,112 78,116 72,100" fill="#090d16" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="104,91 115,100 104,109 100,100" fill="#e879f9" filter={`url(#${uid}-glow7)`} />
            </g>
            <g className="us-shadow-cross" opacity="0">
              <path d="M 136,68 Q 168,94 176,126" fill="none" stroke="#e879f9" strokeWidth="5" strokeLinecap="round" filter={`url(#${uid}-glow7)`} />
              <path d="M 136,132 Q 168,106 176,74" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glow7)`} />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'cryomage') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-frostrobe`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e3a8a" />
              <stop offset="60%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id={`${uid}-iceplate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="55%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id={`${uid}-crystalice`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="50%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glow8`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-cryo-body">
            <ellipse cx="95" cy="100" rx="48" ry="52" fill="#0ea5e9" opacity="0.18" />
            <g className="us-cryo-robe">
              <polygon points="36,72 80,68 80,132 36,128 46,100" fill={`url(#${uid}-frostrobe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="44,82 76,78 76,122 44,118 52,100" fill="#7dd3fc" opacity="0.4" />
              <line x1="46" y1="88" x2="72" y2="85" stroke="#e0f2fe" strokeWidth="2" />
              <line x1="46" y1="112" x2="72" y2="115" stroke="#e0f2fe" strokeWidth="2" />
            </g>
            <g className="us-cryo-hand">
              <path d="M 98,74 L 128,84" stroke="#1e3a8a" strokeWidth="11" strokeLinecap="round" />
              <path d="M 98,74 L 128,84" stroke="#0b0f17" strokeWidth="4" strokeLinecap="round" fill="none" />
              <circle cx="130" cy="85" r="5.5" fill="#7dd3fc" stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glow8)`} />
            </g>
            <g className="us-cryo-staff">
              <line x1="88" y1="126" x2="146" y2="128" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" />
              <line x1="88" y1="126" x2="146" y2="128" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
              <polygon className="us-cryo-crystal" points="142,120 158,128 142,136 136,128" fill={`url(#${uid}-crystalice)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glow8)`} />
            </g>
            <polygon points="72,68 112,75 120,100 112,125 72,132 66,100" fill={`url(#${uid}-frostrobe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="94,88 112,94 112,106 94,112" fill={`url(#${uid}-iceplate)`} stroke="#0b0f17" strokeWidth="2.5" />
            <g>
              <polygon points="72,54 106,62 100,80 68,74" fill={`url(#${uid}-iceplate)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="62,56 76,50 74,66" fill="#ffffff" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
            <g>
              <polygon points="72,146 106,138 100,120 68,126" fill={`url(#${uid}-iceplate)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="62,144 76,150 74,134" fill="#ffffff" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
            <polygon points="78,84 108,88 117,100 108,112 78,116 72,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="104,91 115,100 104,109 100,100" fill="#7dd3fc" filter={`url(#${uid}-glow8)`} />
            <polygon points="74,97 96,98 96,102 74,103" fill="#38bdf8" />
          </g>
          <g className="us-cryo-shard" opacity="0">
            <polygon points="118,95 142,100 118,105 123,100" fill={`url(#${uid}-crystalice)`} stroke="#0b0f17" strokeWidth="2" filter={`url(#${uid}-glow8)`} />
          </g>
          <g className="us-cryo-splash" opacity="0">
            <circle cx="178" cy="100" r="20" fill="#38bdf8" opacity="0.35" filter={`url(#${uid}-glow8)`} />
            <circle cx="178" cy="100" r="20" fill="none" stroke="#7dd3fc" strokeWidth="3" strokeDasharray="10 6" />
            <polygon points="178,76 181,96 202,100 181,104 178,124 175,104 154,100 175,96" fill="#ffffff" opacity="0.9" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'mortar') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-hullsteel`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`${uid}-gundark`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="50%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-barrelg`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="45%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id={`${uid}-shellg`} cx="40%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#ea580c" />
            </radialGradient>
            <filter id={`${uid}-glow9`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-spg-unit">
            <g>
              <polygon className="us-spg-flame" points="36,72 20,78 36,84" fill="#38bdf8" opacity="0.55" filter={`url(#${uid}-glow9)`} />
              <polygon className="us-spg-flame" points="36,116 20,122 36,128" fill="#38bdf8" opacity="0.55" filter={`url(#${uid}-glow9)`} />
              <rect x="34" y="70" width="10" height="16" rx="2" fill="#0f172a" stroke="#0b0f17" strokeWidth="3.5" />
              <rect x="34" y="114" width="10" height="16" rx="2" fill="#0f172a" stroke="#0b0f17" strokeWidth="3.5" />
            </g>
            <g>
              <rect x="36" y="42" width="108" height="22" rx="6" fill="#1e293b" stroke="#0b0f17" strokeWidth="4.5" />
              <line className="us-spg-treads" x1="42" y1="53" x2="138" y2="53" stroke="#94a3b8" strokeWidth="10" strokeDasharray="6 10" />
              <polygon points="44,58 136,58 130,66 50,66" fill={`url(#${uid}-hullsteel)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            </g>
            <g>
              <rect x="36" y="136" width="108" height="22" rx="6" fill="#1e293b" stroke="#0b0f17" strokeWidth="4.5" />
              <line className="us-spg-treads" x1="42" y1="147" x2="138" y2="147" stroke="#94a3b8" strokeWidth="10" strokeDasharray="6 10" />
              <polygon points="44,142 136,142 130,134 50,134" fill={`url(#${uid}-hullsteel)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            </g>
            <polygon points="42,62 128,62 142,76 142,124 128,138 42,138" fill={`url(#${uid}-hullsteel)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <polygon points="124,66 138,78 138,122 124,134" fill={`url(#${uid}-gundark)`} stroke="#0b0f17" strokeWidth="3" />
            <circle cx="132" cy="78" r="3.5" fill="#f59e0b" />
            <circle cx="132" cy="122" r="3.5" fill="#f59e0b" />
            <g className="us-spg-barrel">
              <rect x="92" y="84" width="66" height="32" rx="4" fill={`url(#${uid}-barrelg)`} stroke="#0b0f17" strokeWidth="4.5" />
              <rect x="120" y="82" width="7" height="36" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
              <rect x="134" y="82" width="7" height="36" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2.5" />
              <rect x="150" y="81" width="12" height="38" rx="2" fill={`url(#${uid}-gundark)`} stroke="#0b0f17" strokeWidth="4" />
              <line x1="156" y1="87" x2="156" y2="113" stroke="#38bdf8" strokeWidth="3" filter={`url(#${uid}-glow9)`} />
            </g>
            <polygon points="48,72 104,76 112,100 104,124 48,128 42,100" fill={`url(#${uid}-gundark)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <rect x="64" y="67" width="32" height="9" rx="2" fill={`url(#${uid}-hullsteel)`} stroke="#0b0f17" strokeWidth="3" />
            <rect x="64" y="124" width="32" height="9" rx="2" fill={`url(#${uid}-hullsteel)`} stroke="#0b0f17" strokeWidth="3" />
            <rect x="56" y="86" width="26" height="28" rx="3" fill="#0f172a" stroke="#0b0f17" strokeWidth="3" />
            <rect className="us-spg-core" x="61" y="91" width="16" height="18" rx="2" fill="#38bdf8" filter={`url(#${uid}-glow9)`} />
          </g>
          <g className="us-spg-blast" opacity="0">
            <circle cx="162" cy="100" r="18" fill="none" stroke="#fbbf24" strokeWidth="5" filter={`url(#${uid}-glow9)`} />
            <polygon points="162,82 188,100 162,118 170,100" fill="#ffffff" filter={`url(#${uid}-glow9)`} />
          </g>
          <g className="us-spg-shell" opacity="0">
            <circle cx="162" cy="100" r="8" fill={`url(#${uid}-shellg)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glow9)`} />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'interceptor') {
    return (
      <g transform="scale(0.52)">
        <svg x="-132.5" y="-102.5" width="265" height="205" viewBox="0 0 265 205" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-hullteal`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="35%" stopColor="#14b8a6" />
              <stop offset="75%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#115e59" />
            </linearGradient>
            <linearGradient id={`${uid}-wingteal`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="55%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
            <linearGradient id={`${uid}-whitepod`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id={`${uid}-jetflame`} x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#a7f3d0" />
              <stop offset="55%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-boltgrad`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glowQ`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <ellipse className="us-int-ring" cx="104" cy="176" rx="54" ry="15" fill="#0ea5e9" fillOpacity="0.08" stroke="#38bdf8" strokeWidth="3.5" />
          <g className="us-int-root">
            <g>
              <g className="us-int-jet">
                <polygon points="48,58 14,68 48,78" fill={`url(#${uid}-jetflame)`} />
                <polygon points="48,63 28,68 48,73" fill="#ccfbf1" opacity="0.85" />
              </g>
              <g className="us-int-jetc">
                <polygon points="62,90 36,100 62,110" fill="#14b8a6" opacity="0.75" />
              </g>
              <g className="us-int-jet">
                <polygon points="48,122 14,132 48,142" fill={`url(#${uid}-jetflame)`} />
                <polygon points="48,127 28,132 48,137" fill="#ccfbf1" opacity="0.85" />
              </g>
            </g>
            <g>
              <path d="M 48,58 L 86,58 L 86,78 L 48,78 Q 42,68 48,58 Z" fill={`url(#${uid}-whitepod)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="62" cy="68" r="3.5" fill="#f97316" />
              <path d="M 48,122 L 86,122 L 86,142 L 48,142 Q 42,132 48,122 Z" fill={`url(#${uid}-whitepod)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="62" cy="132" r="3.5" fill="#f97316" />
            </g>
            <g>
              <circle cx="126" cy="68" r="15" fill="#0d9488" stroke="#090d14" strokeWidth="3.5" />
              <circle cx="126" cy="68" r="10.5" fill="none" stroke="#5eead4" strokeWidth="2.5" />
              <circle className="us-int-core" cx="126" cy="68" r="6" fill="#2dd4bf" filter={`url(#${uid}-glowQ)`} />
              <circle cx="126" cy="68" r="2.8" fill="#ffffff" />
              <circle cx="126" cy="132" r="15" fill="#0d9488" stroke="#090d14" strokeWidth="3.5" />
              <circle cx="126" cy="132" r="10.5" fill="none" stroke="#5eead4" strokeWidth="2.5" />
              <circle className="us-int-core" cx="126" cy="132" r="6" fill="#2dd4bf" filter={`url(#${uid}-glowQ)`} />
              <circle cx="126" cy="132" r="2.8" fill="#ffffff" />
            </g>
            <g>
              <polygon points="78,78 68,28 96,30 120,78" fill={`url(#${uid}-wingteal)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="70,30 95,32 117,77 110,77 91,37 71,35" fill="#b91c1c" />
              <circle cx="88" cy="34" r="4.5" fill="#2dd4bf" />
              <rect x="92" y="54" width="14" height="4" rx="1" fill="#1e293b" />
              <polygon points="78,122 68,172 96,170 120,122" fill={`url(#${uid}-wingteal)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="70,170 95,168 117,123 110,123 91,163 71,165" fill="#b91c1c" />
              <circle cx="88" cy="166" r="4.5" fill="#2dd4bf" />
              <rect x="92" y="146" width="14" height="4" rx="1" fill="#1e293b" />
            </g>
            <g>
              <polygon points="96,72 130,80 168,94 168,106 130,120 96,128 86,100" fill={`url(#${uid}-hullteal)`} stroke="#090d14" strokeWidth="5" strokeLinejoin="round" />
              <line x1="104" y1="76" x2="104" y2="124" stroke="#090d14" strokeWidth="3" />
              <line x1="130" y1="80" x2="130" y2="120" stroke="#090d14" strokeWidth="3" />
              <polygon points="132,94 168,99 168,101 132,106" fill="#090d14" />
              <polygon points="132,94 152,97 152,103 132,106" fill="#38bdf8" filter={`url(#${uid}-glowQ)`} />
              <circle cx="110" cy="100" r="4.5" fill="#f97316" stroke="#090d14" strokeWidth="2" />
            </g>
            <g className="us-int-gun-top">
              <rect x="120" y="32" width="56" height="8" rx="2.5" fill={`url(#${uid}-whitepod)`} stroke="#090d14" strokeWidth="3.5" />
              <rect x="140" y="31" width="8" height="10" rx="1.5" fill="#1e293b" stroke="#090d14" strokeWidth="2" />
              <circle cx="173" cy="36" r="4.5" fill="#b91c1c" stroke="#090d14" strokeWidth="2" />
            </g>
            <g className="us-int-gun-bot">
              <rect x="120" y="160" width="56" height="8" rx="2.5" fill={`url(#${uid}-whitepod)`} stroke="#090d14" strokeWidth="3.5" />
              <rect x="140" y="159" width="8" height="10" rx="1.5" fill="#1e293b" stroke="#090d14" strokeWidth="2" />
              <circle cx="173" cy="164" r="4.5" fill="#b91c1c" stroke="#090d14" strokeWidth="2" />
            </g>
            <g className="us-int-shot-top" opacity="0">
              <line x1="176" y1="36" x2="202" y2="36" stroke={`url(#${uid}-boltgrad)`} strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glowQ)`} />
              <polygon points="202,32 210,36 202,40" fill="#ffffff" />
            </g>
            <g className="us-int-shot-bot" opacity="0">
              <line x1="176" y1="164" x2="202" y2="164" stroke={`url(#${uid}-boltgrad)`} strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glowQ)`} />
              <polygon points="202,160 210,164 202,168" fill="#ffffff" />
            </g>
            <circle className="us-int-flash-top" cx="176" cy="36" r="9" fill="#38bdf8" opacity="0" filter={`url(#${uid}-glowQ)`} />
            <circle className="us-int-flash-bot" cx="176" cy="164" r="9" fill="#38bdf8" opacity="0" filter={`url(#${uid}-glowQ)`} />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'sniper') {
    return (
      <g transform="scale(0.58)">
        <svg x="-110" y="-100" width="220" height="200" viewBox="0 0 220 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-snipersuit`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="60%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-railmetal`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#f8fafc" />
            </linearGradient>
            <linearGradient id={`${uid}-hyperbeam`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glowA`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-sniper-body">
            <g>
              <polygon points="34,76 58,72 58,128 34,124 28,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="37" y="81" width="14" height="15" rx="2" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
              <rect x="37" y="104" width="14" height="15" rx="2" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
              <line x1="44" y1="84" x2="44" y2="116" stroke="#38bdf8" strokeWidth="2.5" filter={`url(#${uid}-glowA)`} />
            </g>
            <polygon points="56,70 94,76 102,100 94,124 56,130 50,100" fill={`url(#${uid}-snipersuit)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <g className="us-sniper-shoulder-l">
              <polygon points="58,60 90,66 86,82 54,78" fill="#64748b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="62" y1="67" x2="84" y2="71" stroke="#dc2626" strokeWidth="2.5" />
            </g>
            <g className="us-sniper-shoulder-r">
              <polygon points="58,140 94,134 90,116 54,122" fill="#94a3b8" stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="72" cy="128" r="4" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            </g>
            <polygon points="62,84 88,88 97,100 88,112 62,116 57,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="84,91 95,100 84,109 80,100" fill="#38bdf8" filter={`url(#${uid}-glowA)`} />
            <rect x="85" y="102" width="12" height="6" rx="1.5" fill="#dc2626" stroke="#0b0f17" strokeWidth="2" />
            <g>
              <rect x="64" y="92" width="54" height="16" rx="3" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <polygon points="108,88 176,91 176,97 108,97" fill={`url(#${uid}-railmetal)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="108,112 176,109 176,103 108,103" fill={`url(#${uid}-railmetal)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <g className="us-sniper-coils" opacity="0.5">
                <line x1="112" y1="100" x2="174" y2="100" stroke="#38bdf8" strokeWidth="3" filter={`url(#${uid}-glowA)`} />
                <rect x="122" y="87" width="5" height="26" rx="1" fill="#f59e0b" stroke="#0b0f17" strokeWidth="1.8" />
                <rect x="140" y="88" width="5" height="24" rx="1" fill="#f59e0b" stroke="#0b0f17" strokeWidth="1.8" />
                <rect x="158" y="89" width="5" height="22" rx="1" fill="#f59e0b" stroke="#0b0f17" strokeWidth="1.8" />
              </g>
              <rect x="110" y="111" width="18" height="6" rx="1.5" fill="#dc2626" stroke="#0b0f17" strokeWidth="2.5" />
              <circle cx="88" cy="107" r="5" fill="#cbd5e1" stroke="#0b0f17" strokeWidth="2.5" />
              <circle cx="114" cy="91" r="5" fill="#cbd5e1" stroke="#0b0f17" strokeWidth="2.5" />
            </g>
          </g>
          <line className="us-sniper-sight" x1="128" y1="114" x2="218" y2="102" stroke="#ef4444" strokeWidth="2" strokeDasharray="6 4" filter={`url(#${uid}-glowA)`} />
          <g className="us-sniper-shock" opacity="0">
            <ellipse cx="176" cy="100" rx="8" ry="22" fill="none" stroke="#38bdf8" strokeWidth="4" filter={`url(#${uid}-glowA)`} />
          </g>
          <g className="us-sniper-beam" opacity="0">
            <line x1="176" y1="100" x2="220" y2="100" stroke={`url(#${uid}-hyperbeam)`} strokeWidth="11" strokeLinecap="round" filter={`url(#${uid}-glowA)`} />
            <line x1="176" y1="100" x2="220" y2="100" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'golem' || cardId === 'golemite') {
    const big = cardId === 'golem';
    const s = big ? 1 : 0.8;
    return (
      <g transform={`scale(${0.58 * s})`}>
        <svg x="-105" y="-100" width="210" height="200" viewBox="0 0 210 200" overflow="visible">
          <defs>
            <radialGradient id={`${uid}-heataura`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ea580c" stopOpacity="0.75" />
              <stop offset="65%" stopColor="#9a3412" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#12161f" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-titanplate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="55%" stopColor="#263142" />
              <stop offset="100%" stopColor="#131924" />
            </linearGradient>
            <linearGradient id={`${uid}-darkmetal`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <filter id={`${uid}-blueglow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id={`${uid}-fireglow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-golem2-root">
            <circle className="us-golem2-aura" cx="92" cy="100" r="78" fill={`url(#${uid}-heataura)`} />
            <g className="us-golem2-fist-l">
              <rect x="74" y="42" width="26" height="24" rx="4" fill="#1e293b" stroke="#0b0f17" strokeWidth="4.5" />
              <polygon points="56,36 86,36 84,66 56,64" fill={`url(#${uid}-titanplate)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <polyline points="62,48 72,51 80,45" fill="none" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="72" y1="51" x2="74" y2="59" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="144" cy="45" rx="10" ry="22" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-blueglow)`} />
              <polygon points="140,28 153,32 140,37" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="142,41 156,45 142,49" fill="#e0f2fe" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="140,53 153,57 140,62" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="94,26 136,24 144,34 144,56 136,66 94,64" fill={`url(#${uid}-titanplate)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <rect x="104" y="29" width="22" height="32" rx="2" fill={`url(#${uid}-darkmetal)`} stroke="#0b0f17" strokeWidth="3" />
              <polygon points="106,45 115,35 124,45 115,55" fill="#f97316" />
            </g>
            <g className="us-golem2-fist-r">
              <rect x="74" y="134" width="26" height="24" rx="4" fill="#1e293b" stroke="#0b0f17" strokeWidth="4.5" />
              <polygon points="56,164 86,164 84,134 56,136" fill={`url(#${uid}-titanplate)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <polyline points="62,152 72,149 80,155" fill="none" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="72" y1="149" x2="74" y2="141" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="144" cy="155" rx="10" ry="22" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-blueglow)`} />
              <polygon points="140,138 153,142 140,147" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="142,151 156,155 142,159" fill="#e0f2fe" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="140,163 153,167 140,172" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="94,174 136,176 144,166 144,144 136,134 94,136" fill={`url(#${uid}-titanplate)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <rect x="104" y="139" width="22" height="32" rx="2" fill={`url(#${uid}-darkmetal)`} stroke="#0b0f17" strokeWidth="3" />
              <polygon points="106,155 115,145 124,155 115,165" fill="#f97316" />
            </g>
            <polygon points="48,66 84,58 118,68 128,100 118,132 84,142 48,134 40,100" fill={`url(#${uid}-titanplate)`} stroke="#0b0f17" strokeWidth="5.5" strokeLinejoin="round" />
            <polygon points="45,95 62,96 62,104 45,105" fill="#f97316" />
            <polygon points="82,63 96,68 88,78 78,73" fill="#f97316" />
            <polygon points="82,137 96,132 88,122 78,127" fill="#f97316" />
            <g>
              <polygon points="66,80 96,80 106,100 96,120 66,120 58,100" fill="#0b0f17" />
              <g className="us-golem2-core" filter={`url(#${uid}-fireglow)`}>
                <circle cx="84" cy="100" r="14" fill="none" stroke="#f97316" strokeWidth="5" strokeDasharray="17 5" />
                <circle cx="84" cy="100" r="8" fill="#fef3c7" />
              </g>
              <line x1="64" y1="100" x2="80" y2="100" stroke="#0b0f17" strokeWidth="4" strokeLinecap="round" />
            </g>
            <polygon points="98,84 120,88 128,100 120,112 98,116 92,100" fill={`url(#${uid}-darkmetal)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <polygon points="115,91 125,100 115,109 112,100" fill="#fef9c3" filter={`url(#${uid}-fireglow)`} />
          </g>
          <g className="us-golem2-wave" opacity="0">
            <path d="M 152,42 Q 194,100 152,158" fill="none" stroke="#f97316" strokeWidth="7" strokeLinecap="round" filter={`url(#${uid}-fireglow)`} />
            <path d="M 156,56 Q 184,100 156,144" fill="none" stroke="#fef3c7" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'leviathan') {
    return (
      <g transform="scale(0.58)">
        <svg x="-105" y="-100" width="210" height="200" viewBox="0 0 210 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-chitin`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="55%" stopColor="#134e4a" />
              <stop offset="100%" stopColor="#09151e" />
            </linearGradient>
            <linearGradient id={`${uid}-shellg`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="55%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="#5eead4" />
            </linearGradient>
            <linearGradient id={`${uid}-clawplasma`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="60%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#e0f2fe" />
            </linearGradient>
            <filter id={`${uid}-glowC`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-levi-ripples" opacity="0">
            <path d="M 32,48 Q 95,28 162,56" fill="none" stroke="#38bdf8" strokeWidth="3" strokeDasharray="10 6" filter={`url(#${uid}-glowC)`} />
            <path d="M 32,152 Q 95,172 162,144" fill="none" stroke="#38bdf8" strokeWidth="3" strokeDasharray="10 6" filter={`url(#${uid}-glowC)`} />
          </g>
          <g className="us-levi-root">
            <g className="us-levi-tail1">
              <polygon points="44,86 68,84 68,116 44,114" fill={`url(#${uid}-chitin)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <g className="us-levi-tail2">
                <polygon points="26,90 48,88 48,112 26,110" fill={`url(#${uid}-shellg)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon className="us-levi-fin" points="10,78 30,90 30,110 10,122 18,100" fill="#0284c7" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <line x1="15" y1="100" x2="28" y2="100" stroke="#5eead4" strokeWidth="2.5" filter={`url(#${uid}-glowC)`} />
              </g>
            </g>
            <g className="us-levi-leg-bl"><polygon points="56,56 76,66 68,78 48,66" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" /></g>
            <g className="us-levi-leg-br"><polygon points="56,144 76,134 68,122 48,134" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" /></g>
            <g className="us-levi-leg-fl"><polygon points="104,52 126,64 116,76 96,64" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" /></g>
            <g className="us-levi-leg-fr"><polygon points="104,148 126,136 116,124 96,136" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" /></g>
            <g className="us-levi-claw-l">
              <polygon points="112,56 144,50 158,68 140,76 114,72" fill={`url(#${uid}-chitin)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="138,54 158,68 146,75 134,64" fill={`url(#${uid}-clawplasma)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowC)`} />
              <circle cx="122" cy="64" r="3.5" fill="#f59e0b" />
            </g>
            <g className="us-levi-claw-r">
              <polygon points="112,144 144,150 158,132 140,124 114,128" fill={`url(#${uid}-chitin)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="138,146 158,132 146,125 134,136" fill={`url(#${uid}-clawplasma)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowC)`} />
              <circle cx="122" cy="136" r="3.5" fill="#f59e0b" />
            </g>
            <polygon points="58,72 118,76 132,100 118,124 58,128 52,100" fill="#09151e" stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <line x1="62" y1="100" x2="124" y2="100" stroke="#2dd4bf" strokeWidth="6" strokeLinecap="round" filter={`url(#${uid}-glowC)`} />
            <circle cx="76" cy="100" r="4" fill="#ffffff" />
            <circle cx="94" cy="100" r="4" fill="#ffffff" />
            <circle cx="112" cy="100" r="4" fill="#ffffff" />
            <g className="us-levi-shell-l">
              <polygon points="56,64 96,58 124,72 118,93 64,93 52,80" fill={`url(#${uid}-shellg)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <line x1="72" y1="64" x2="78" y2="90" stroke="#0b0f17" strokeWidth="3" />
              <line x1="96" y1="61" x2="100" y2="90" stroke="#0b0f17" strokeWidth="3" />
              <polygon points="82,72 92,70 93,82 83,83" fill="#f59e0b" />
            </g>
            <g className="us-levi-shell-r">
              <polygon points="56,136 96,142 124,128 118,107 64,107 52,120" fill={`url(#${uid}-shellg)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <line x1="72" y1="136" x2="78" y2="110" stroke="#0b0f17" strokeWidth="3" />
              <line x1="96" y1="139" x2="100" y2="110" stroke="#0b0f17" strokeWidth="3" />
              <polygon points="82,128 92,130 93,118 83,117" fill="#f59e0b" />
            </g>
            <polygon className="us-levi-aura" opacity="0" points="48,66 96,58 134,82 134,118 96,142 48,134 42,100" fill="none" stroke="#5eead4" strokeWidth="4" strokeLinejoin="round" filter={`url(#${uid}-glowC)`} />
            <polygon points="116,84 136,90 144,100 136,110 116,116 110,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="131,90 141,96 131,98" fill="#f59e0b" filter={`url(#${uid}-glowC)`} />
            <polygon points="131,110 141,104 131,102" fill="#f59e0b" filter={`url(#${uid}-glowC)`} />
          </g>
          <g className="us-levi-bite" opacity="0">
            <path d="M 148,74 Q 174,100 148,126" fill="none" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" filter={`url(#${uid}-glowC)`} />
            <path d="M 152,82 Q 168,100 152,118" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'dreadnought') {
    return (
      <g transform="scale(0.52)">
        <svg x="-132.5" y="-100" width="265" height="200" viewBox="0 0 265 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-hullouter`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#475569" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`${uid}-deckdark`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#273244" />
              <stop offset="100%" stopColor="#141b27" />
            </linearGradient>
            <linearGradient id={`${uid}-ionjet`} x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.98" />
              <stop offset="40%" stopColor="#22d3ee" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${uid}-orangeorb`} cx="38%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="40%" stopColor="#fb923c" />
              <stop offset="80%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#7c2d12" />
            </radialGradient>
            <radialGradient id={`${uid}-plasmacore2`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#67e8f9" />
              <stop offset="80%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
            <filter id={`${uid}-glowP`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-dread-blast" opacity="0" filter={`url(#${uid}-glowP)`}>
            <circle cx="138" cy="100" r="64" fill="#22d3ee" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="6" />
            <circle cx="138" cy="100" r="38" fill="#f97316" fillOpacity="0.38" stroke="#ffffff" strokeWidth="4" />
          </g>
          <g className="us-dread-root">
            <g>
              <g className="us-dread-plume">
                <polygon points="68,36 4,48 68,64" fill={`url(#${uid}-ionjet)`} filter={`url(#${uid}-glowP)`} />
                <polygon points="68,45 24,50 68,55" fill="#ffffff" opacity="0.85" />
                <circle cx="52" cy="50" r="3.5" fill="#ffffff" opacity="0.9" />
              </g>
              <g className="us-dread-plume">
                <polygon points="68,136 4,152 68,164" fill={`url(#${uid}-ionjet)`} filter={`url(#${uid}-glowP)`} />
                <polygon points="68,145 24,150 68,155" fill="#ffffff" opacity="0.85" />
                <circle cx="52" cy="150" r="3.5" fill="#ffffff" opacity="0.9" />
              </g>
            </g>
            <g>
              <polygon points="68,36 106,32 106,68 68,64" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="78,42 104,40 104,60 78,58" fill={`url(#${uid}-deckdark)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <rect x="65" y="38" width="6" height="24" rx="1.5" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2" filter={`url(#${uid}-glowP)`} />
              <polygon points="68,136 106,132 106,168 68,164" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="78,142 104,140 104,160 78,158" fill={`url(#${uid}-deckdark)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <rect x="65" y="138" width="6" height="24" rx="1.5" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2" filter={`url(#${uid}-glowP)`} />
            </g>
            <polygon points="78,60 112,20 184,32 246,80 246,120 184,168 112,180 78,140" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <line x1="112" y1="20" x2="104" y2="44" stroke="#0b0f17" strokeWidth="3.5" />
            <line x1="184" y1="32" x2="176" y2="54" stroke="#0b0f17" strokeWidth="3.5" />
            <line x1="112" y1="180" x2="104" y2="156" stroke="#0b0f17" strokeWidth="3.5" />
            <line x1="184" y1="168" x2="176" y2="146" stroke="#0b0f17" strokeWidth="3.5" />
            <polygon points="94,64 114,42 178,52 212,82 212,118 178,148 114,158 94,136" fill={`url(#${uid}-deckdark)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <g>
              <polygon points="212,82 246,84 246,116 212,118" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="212" y1="92" x2="246" y2="93" stroke="#0b0f17" strokeWidth="3" />
              <line x1="212" y1="108" x2="246" y2="107" stroke="#0b0f17" strokeWidth="3" />
              <polygon points="232,93 243,94 243,106 232,107" fill="#f97316" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
            <g>
              <polygon points="94,86 118,82 126,100 118,118 94,114 91,100" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="115,91 122,95 122,105 115,109" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2" filter={`url(#${uid}-glowP)`} />
            </g>
            <g stroke="#f97316" strokeWidth="3.5" strokeLinecap="round">
              <line x1="138" y1="74" x2="138" y2="42" />
              <line x1="138" y1="126" x2="138" y2="158" />
              <line x1="176" y1="78" x2="192" y2="66" />
              <line x1="176" y1="122" x2="192" y2="134" />
            </g>
            <g>
              <circle cx="138" cy="38" r="13" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <circle cx="138" cy="38" r="8.5" fill={`url(#${uid}-orangeorb)`} stroke="#0b0f17" strokeWidth="2" />
              <circle cx="138" cy="162" r="13" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <circle cx="138" cy="162" r="8.5" fill={`url(#${uid}-orangeorb)`} stroke="#0b0f17" strokeWidth="2" />
              <circle cx="192" cy="62" r="11" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <circle cx="192" cy="62" r="7" fill={`url(#${uid}-orangeorb)`} stroke="#0b0f17" strokeWidth="2" />
              <circle cx="192" cy="138" r="11" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <circle cx="192" cy="138" r="7" fill={`url(#${uid}-orangeorb)`} stroke="#0b0f17" strokeWidth="2" />
            </g>
            <g>
              <circle cx="138" cy="100" r="20" fill="#0b0f17" stroke="#0b0f17" strokeWidth="4" />
              <circle className="us-dread-core" cx="138" cy="100" r="14" fill={`url(#${uid}-plasmacore2)`} filter={`url(#${uid}-glowP)`} />
              <g className="us-dread-hatch-top">
                <polygon points="120,88 156,88 156,96 120,96" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              </g>
              <g className="us-dread-hatch-bot">
                <polygon points="120,104 156,104 156,112 120,112" fill={`url(#${uid}-hullouter)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              </g>
              <g className="us-dread-bomb" opacity="0">
                <circle cx="138" cy="100" r="10" fill={`url(#${uid}-plasmacore2)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowP)`} />
                <circle cx="138" cy="100" r="4" fill="#ffffff" />
              </g>
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'imp') {
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <radialGradient id={`${uid}-bombshell`} cx="42%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#273244" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
            <radialGradient id={`${uid}-firespark`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#fde047" />
              <stop offset="75%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#dc2626" />
            </radialGradient>
            <filter id={`${uid}-glowH`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <circle className="us-bomb-wave" cx="100" cy="100" r="70" fill="#f97316" fillOpacity="0.24" stroke="#f97316" strokeWidth="6" opacity="0" filter={`url(#${uid}-glowH)`} />
          <circle className="us-bomb-core" cx="100" cy="100" r="46" fill="#fde047" fillOpacity="0.5" stroke="#ffffff" strokeWidth="4" opacity="0" filter={`url(#${uid}-glowH)`} />
          <g className="us-bomb-debris" opacity="0">
            <polygon points="52,52 68,58 60,70" fill="#f97316" stroke="#0b0f17" strokeWidth="2.5" />
            <polygon points="148,52 132,58 140,70" fill="#64748b" stroke="#0b0f17" strokeWidth="2.5" />
            <polygon points="52,148 68,142 60,130" fill="#64748b" stroke="#0b0f17" strokeWidth="2.5" />
            <polygon points="148,148 132,142 140,130" fill="#f97316" stroke="#0b0f17" strokeWidth="2.5" />
          </g>
          <g className="us-bomb-root">
            <g className="us-bomb-leg1">
              <polyline points="82,66 74,46 88,42" fill="none" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="82,66 74,46 88,42" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="114,132 124,152 138,146" fill="none" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="114,132 124,152 138,146" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <g className="us-bomb-leg2">
              <polyline points="114,68 124,48 138,54" fill="none" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="114,68 124,48 138,54" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="82,134 74,154 88,158" fill="none" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="82,134 74,154 88,158" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <circle cx="102" cy="100" r="36" fill={`url(#${uid}-bombshell)`} stroke="#0b0f17" strokeWidth="5" />
            <path d="M 74,78 A 34,34 0 0,1 128,76" fill="none" stroke="#f97316" strokeWidth="6" strokeLinecap="round" />
            <path d="M 74,122 A 34,34 0 0,0 128,124" fill="none" stroke="#f97316" strokeWidth="6" strokeLinecap="round" />
            <polygon points="122,88 136,94 136,106 122,112 117,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon className="us-bomb-eye" points="125,92 134,100 125,108 122,100" fill="#fde047" filter={`url(#${uid}-glowH)`} />
            <polygon points="64,78 78,70 84,80 70,88" fill="#475569" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <path d="M 72,77 Q 58,74 54,66" fill="none" stroke="#0b0f17" strokeWidth="7" strokeLinecap="round" />
            <path d="M 72,77 Q 58,74 54,66" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeDasharray="4 3" />
            <g className="us-bomb-spark" filter={`url(#${uid}-glowH)`}>
              <circle cx="54" cy="66" r="8" fill={`url(#${uid}-firespark)`} />
              <polygon points="54,50 57,63 70,66 57,69 54,82 51,69 38,66 51,63" fill="#ffffff" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'pylon') {
    return (
      <g transform="scale(0.58)">
        <svg x="-107.5" y="-100" width="215" height="200" viewBox="0 0 215 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-steelbase`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-darkplate2`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <radialGradient id={`${uid}-teslaorb`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#7dd3fc" />
              <stop offset="80%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0369a1" />
            </radialGradient>
            <filter id={`${uid}-glowD`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <circle className="us-pylon-shock" cx="95" cy="100" r="56" fill="none" stroke="#38bdf8" strokeWidth="5" opacity="0" filter={`url(#${uid}-glowD)`} />
          <g>
            <polygon points="42,42 70,56 58,72 36,54" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle className="us-pylon-node" cx="44" cy="50" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="42,158 70,144 58,128 36,146" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle className="us-pylon-node" cx="44" cy="150" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="148,42 120,56 132,72 154,54" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle className="us-pylon-node" cx="146" cy="50" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="148,158 120,144 132,128 154,146" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle className="us-pylon-node" cx="146" cy="150" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
          </g>
          <polygon points="66,52 124,52 142,70 142,130 124,148 66,148 48,130 48,70" fill={`url(#${uid}-darkplate2)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="95" cy="100" r="40" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4" />
          <g className="us-pylon-ring">
            <circle cx="95" cy="100" r="30" fill="none" stroke="#38bdf8" strokeWidth="3.5" strokeDasharray="14 10" filter={`url(#${uid}-glowD)`} />
            <rect x="91" y="64" width="8" height="10" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <rect x="91" y="126" width="8" height="10" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <rect x="59" y="96" width="10" height="8" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <rect x="121" y="96" width="10" height="8" rx="1.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
          </g>
          <g className="us-pylon-head">
            <polygon points="52,88 74,84 74,116 52,112" fill={`url(#${uid}-darkplate2)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="104,76 138,70 132,88 102,90" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="135" cy="75" r="3.5" fill="#7dd3fc" filter={`url(#${uid}-glowD)`} />
            <polygon points="104,124 138,130 132,112 102,110" fill={`url(#${uid}-steelbase)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="135" cy="125" r="3.5" fill="#7dd3fc" filter={`url(#${uid}-glowD)`} />
            <polygon points="108,92 146,100 108,108" fill="#e2e8f0" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <polyline className="us-pylon-arc" points="135,75 142,88 146,100 141,113 135,125" fill="none" stroke="#7dd3fc" strokeWidth="2" filter={`url(#${uid}-glowD)`} />
            <circle cx="95" cy="100" r="19" fill="#090d14" stroke="#0b0f17" strokeWidth="4" />
            <circle className="us-pylon-core" cx="95" cy="100" r="14" fill={`url(#${uid}-teslaorb)`} filter={`url(#${uid}-glowD)`} />
          </g>
          <g className="us-pylon-bolt" opacity="0" filter={`url(#${uid}-glowD)`}>
            <polyline points="146,100 160,89 168,106 182,91 196,100" fill="none" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="146,100 160,89 168,106 182,91 196,100" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g className="us-pylon-burst" opacity="0" filter={`url(#${uid}-glowD)`}>
            <circle cx="196" cy="100" r="10" fill="#38bdf8" opacity="0.5" />
            <polygon points="196,84 199,97 212,100 199,103 196,116 193,103 180,100 193,97" fill="#ffffff" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'crossbow') {
    return (
      <g transform="scale(0.58)">
        <svg x="-110" y="-100" width="220" height="200" viewBox="0 0 220 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-steelpad`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#3b475c" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-orangeplate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fb923c" />
              <stop offset="55%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#9a3412" />
            </linearGradient>
            <linearGradient id={`${uid}-darkhull`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#273244" />
              <stop offset="100%" stopColor="#121824" />
            </linearGradient>
            <linearGradient id={`${uid}-bowlimb`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <filter id={`${uid}-cyanglow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <circle className="us-cb-ring" cx="95" cy="100" r="88" fill="none" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="6 6" opacity="0.45" />
          <g>
            <polygon points="36,46 54,28 78,52 60,70" fill={`url(#${uid}-steelpad)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="48,50 60,38 74,52 62,64" fill={`url(#${uid}-orangeplate)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="61" cy="51" r="3" fill="#0b0f17" />
            <polygon points="36,154 54,172 78,148 60,130" fill={`url(#${uid}-steelpad)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="48,150 60,162 74,148 62,136" fill={`url(#${uid}-orangeplate)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="61" cy="149" r="3" fill="#0b0f17" />
            <polygon points="154,46 136,28 112,52 130,70" fill={`url(#${uid}-steelpad)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="142,50 130,38 116,52 128,64" fill={`url(#${uid}-orangeplate)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="129" cy="51" r="3" fill="#0b0f17" />
            <polygon points="154,154 136,172 112,148 130,130" fill={`url(#${uid}-steelpad)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="142,150 130,162 116,148 128,136" fill={`url(#${uid}-orangeplate)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="129" cy="149" r="3" fill="#0b0f17" />
          </g>
          <polygon points="68,54 122,54 136,68 136,132 122,146 68,146 54,132 54,68" fill={`url(#${uid}-darkhull)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="95" cy="100" r="36" fill={`url(#${uid}-steelpad)`} stroke="#0b0f17" strokeWidth="4" />
          <circle cx="95" cy="100" r="27" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="10 8" opacity="0.6" />
          <g className="us-cb-head">
            <g>
              <rect x="44" y="72" width="18" height="56" rx="4" fill={`url(#${uid}-darkhull)`} stroke="#0b0f17" strokeWidth="4.5" />
              <rect x="47" y="68" width="14" height="8" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="3" />
              <rect x="47" y="124" width="14" height="8" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="3" />
              {[81, 88, 95, 102, 109].map((y) => (
                <rect key={y} className="us-cb-cell" x="49" y={y} width="7" height="4" rx="1" fill="#38bdf8" filter={`url(#${uid}-cyanglow)`} />
              ))}
            </g>
            <g className="us-cb-bowtop">
              <polygon points="104,88 122,88 118,80 102,80" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M 106,80 Q 116,50 86,26 L 94,20 Q 128,46 118,80 Z" fill={`url(#${uid}-bowlimb)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="88" cy="24" r="6" fill="#0e7490" stroke="#0b0f17" strokeWidth="3" />
              <circle cx="88" cy="24" r="3" fill="#67e8f9" filter={`url(#${uid}-cyanglow)`} />
            </g>
            <g className="us-cb-bowbot">
              <polygon points="104,112 122,112 118,120 102,120" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M 106,120 Q 116,150 86,174 L 94,180 Q 128,154 118,120 Z" fill={`url(#${uid}-bowlimb)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <circle cx="88" cy="176" r="6" fill="#0e7490" stroke="#0b0f17" strokeWidth="3" />
              <circle cx="88" cy="176" r="3" fill="#67e8f9" filter={`url(#${uid}-cyanglow)`} />
            </g>
            <polygon points="58,90 156,92 174,90 172,97 154,97 58,96" fill={`url(#${uid}-bowlimb)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="58,110 156,108 174,110 172,103 154,103 58,104" fill={`url(#${uid}-bowlimb)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <rect x="60" y="95" width="98" height="10" fill="#090d14" />
            <line x1="68" y1="100" x2="162" y2="100" stroke="#22d3ee" strokeWidth="4.5" strokeLinecap="round" filter={`url(#${uid}-cyanglow)`} />
            <polyline points="88,24 88,100 88,176" fill="none" stroke="#67e8f9" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${uid}-cyanglow)`} />
            <g className="us-cb-hook">
              <polygon points="82,93 93,93 93,97 87,97 87,103 93,103 93,107 82,107" fill="#f97316" stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            </g>
            <g className="us-cb-ready">
              <line x1="88" y1="100" x2="116" y2="100" stroke="#ffffff" strokeWidth="3.5" filter={`url(#${uid}-cyanglow)`} />
              <polygon points="112,95 126,100 112,105 115,100" fill="#ffffff" stroke="#0b0f17" strokeWidth="1.5" strokeLinejoin="round" />
            </g>
            <g className="us-cb-fly">
              <line x1="88" y1="100" x2="112" y2="100" stroke="#67e8f9" strokeWidth="3" filter={`url(#${uid}-cyanglow)`} />
              <polygon points="112,97 120,100 112,103" fill="#ffffff" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'drill') {
    return (
      <g transform="scale(0.5)">
        <svg x="-150" y="-100" width="300" height="200" viewBox="0 0 300 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-darkframe`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#273244" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <radialGradient id={`${uid}-augercone`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="28%" stopColor="#38bdf8" />
              <stop offset="65%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
            <filter id={`${uid}-glowF`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g transform="translate(-105, 0)">
            {single ? null : (
              <g className="us-drill-trail" opacity="0.35">
                <line x1="25" y1="100" x2="195" y2="100" stroke="#090d14" strokeWidth="26" strokeLinecap="round" />
                <line x1="25" y1="100" x2="195" y2="100" stroke="#334155" strokeWidth="14" strokeLinecap="round" strokeDasharray="10 8" />
                <line className="us-drill-progress" x1="25" y1="100" x2="190" y2="100" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" strokeDasharray="165" strokeDashoffset="0" filter={`url(#${uid}-glowF)`} />
                <g className="us-drill-head" opacity="0">
                  <polygon points="18,86 44,100 18,114 24,100" fill="#f59e0b" stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" filter={`url(#${uid}-glowF)`} />
                  <circle cx="30" cy="100" r="14" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="6 4" />
                </g>
              </g>
            )}
            {single ? null : (
              <g className="us-drill-crater">
                <circle cx="205" cy="100" r="76" fill="#090d14" opacity="0.72" />
                <polygon points="139,58 157,44 169,62 151,74" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="271,58 253,44 241,62 259,74" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="139,142 157,156 169,138 151,126" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="271,142 253,156 241,138 259,126" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="193,24 217,24 211,40 199,40" fill="#334155" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
                <polygon points="193,176 217,176 211,160 199,160" fill="#334155" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              </g>
            )}
            <circle className="us-drill-flash" cx="205" cy="100" r="64" fill="none" stroke="#38bdf8" strokeWidth="6" opacity="0" filter={`url(#${uid}-glowF)`} />
            <circle className="us-drill-wave1" cx="205" cy="100" r="68" fill="none" stroke="#f59e0b" strokeWidth="4" opacity="0" filter={`url(#${uid}-glowF)`} />
            <circle className="us-drill-wave2" cx="205" cy="100" r="68" fill="none" stroke="#38bdf8" strokeWidth="3.5" opacity="0" filter={`url(#${uid}-glowF)`} />
            <circle className="us-drill-shock" cx="205" cy="100" r="68" fill="none" stroke="#fbbf24" strokeWidth="7" opacity="0" filter={`url(#${uid}-glowF)`} />
            <g className="us-drill-rig">
              <polygon points="173,44 237,44 261,68 261,132 237,156 173,156 149,132 149,68" fill={`url(#${uid}-darkframe)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <polygon points="155,60 165,50 183,68 173,78" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="255,60 245,50 227,68 237,78" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="155,140 165,150 183,132 173,122" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="255,140 245,150 227,132 237,122" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="183,72 227,72 237,82 237,118 227,128 183,128 173,118 173,82" fill="#121824" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="178" y1="80" x2="232" y2="80" stroke="#f97316" strokeWidth="5" strokeLinecap="round" />
              <line x1="178" y1="120" x2="232" y2="120" stroke="#f97316" strokeWidth="5" strokeLinecap="round" />
              <circle cx="188" cy="100" r="4" fill="#38bdf8" filter={`url(#${uid}-glowF)`} />
              <circle cx="205" cy="100" r="4" fill="#38bdf8" filter={`url(#${uid}-glowF)`} />
              <circle cx="222" cy="100" r="4" fill="#38bdf8" filter={`url(#${uid}-glowF)`} />
              <g className="us-drill-auger">
                <polygon points="237,92 261,100 237,108" fill={`url(#${uid}-augercone)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
                <line x1="243" y1="92" x2="243" y2="108" stroke="#0b0f17" strokeWidth="2.5" />
                <line x1="251" y1="94" x2="251" y2="106" stroke="#0b0f17" strokeWidth="2.5" />
              </g>
              <circle className="us-drill-core" cx="205" cy="100" r="10" fill="#38bdf8" opacity="0.9" filter={`url(#${uid}-glowF)`} />
              <circle cx="205" cy="100" r="5" fill="#ffffff" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'reactor') {
    return (
      <g transform="scale(0.54)">
        <svg x="-120" y="-100" width="240" height="200" viewBox="0 0 240 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-factorysteel`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="55%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-darkplate3`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#273244" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <radialGradient id={`${uid}-portalg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#4deeea" />
              <stop offset="75%" stopColor="#0d9488" />
              <stop offset="100%" stopColor="#090d14" />
            </radialGradient>
            <linearGradient id={`${uid}-dronehull2`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="60%" stopColor="#2dd4bf" />
              <stop offset="100%" stopColor="#99f6e4" />
            </linearGradient>
            <linearGradient id={`${uid}-wingd2`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <filter id={`${uid}-glowG`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <g id={`${uid}-fdronetpl`}>
              <polygon points="-14,-4 -26,0 -14,4" fill="#4deeea" filter={`url(#${uid}-glowG)`} />
              <polygon points="-10,-16 8,-7 2,-2 -12,-6" fill={`url(#${uid}-wingd2)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <polygon points="-10,16 8,7 2,2 -12,6" fill={`url(#${uid}-wingd2)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <line x1="-8" y1="-13" x2="3" y2="-8" stroke="#dc2626" strokeWidth="2" />
              <line x1="-8" y1="13" x2="3" y2="8" stroke="#dc2626" strokeWidth="2" />
              <polygon points="-14,-6 6,-8 18,0 6,8 -14,6 -10,0" fill={`url(#${uid}-dronehull2)`} stroke="#0b0f17" strokeWidth="3.2" strokeLinejoin="round" />
              <line x1="8" y1="-6" x2="21" y2="-4" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="8" y1="6" x2="21" y2="4" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
              <polygon points="4,-3 12,0 4,3 2,0" fill="#ffffff" filter={`url(#${uid}-glowG)`} />
            </g>
          </defs>
          <g className="us-factory-hull">
            <polygon points="36,42 64,56 54,72 30,54" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="40" cy="50" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="36,158 64,144 54,128 30,146" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="40" cy="150" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="154,42 126,56 136,72 160,54" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="150" cy="50" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="154,158 126,144 136,128 160,146" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="150" cy="150" r="4.5" fill="#f59e0b" stroke="#0b0f17" strokeWidth="2" />
            <polygon points="62,46 128,46 148,66 148,134 128,154 62,154 42,134 42,66" fill={`url(#${uid}-darkplate3)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <rect x="46" y="76" width="14" height="48" rx="3" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="3.5" />
            <rect className="us-factory-led" x="50" y="82" width="6" height="8" rx="1" fill="#4deeea" filter={`url(#${uid}-glowG)`} />
            <rect className="us-factory-led" x="50" y="96" width="6" height="8" rx="1" fill="#4deeea" filter={`url(#${uid}-glowG)`} />
            <rect className="us-factory-led" x="50" y="110" width="6" height="8" rx="1" fill="#4deeea" filter={`url(#${uid}-glowG)`} />
            <circle cx="95" cy="100" r="36" fill="#090d14" stroke="#0b0f17" strokeWidth="4.5" />
            <circle className="us-factory-core" cx="95" cy="100" r="28" fill={`url(#${uid}-portalg)`} filter={`url(#${uid}-glowG)`} />
            <circle className="us-factory-ring" cx="95" cy="100" r="22" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="10 8" opacity="0.75" />
            <polygon points="132,74 154,82 154,118 132,126" fill="#090d14" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <line x1="150" y1="84" x2="150" y2="116" stroke="#4deeea" strokeWidth="3" filter={`url(#${uid}-glowG)`} />
            <g className="us-factory-gate-top">
              <polygon points="68,62 124,62 138,76 138,98 68,98" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="84,72 114,72 118,88 84,88" fill={`url(#${uid}-darkplate3)`} stroke="#0b0f17" strokeWidth="2.5" />
              <rect x="122" y="76" width="8" height="14" rx="1.5" fill="#f59e0b" />
            </g>
            <g className="us-factory-gate-bot">
              <polygon points="68,138 124,138 138,124 138,102 68,102" fill={`url(#${uid}-factorysteel)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="84,128 114,128 118,112 84,112" fill={`url(#${uid}-darkplate3)`} stroke="#0b0f17" strokeWidth="2.5" />
              <rect x="122" y="110" width="8" height="14" rx="1.5" fill="#f59e0b" />
            </g>
          </g>
          <circle className="us-factory-boom" cx="95" cy="100" r="64" fill="none" stroke="#f59e0b" strokeWidth="7" opacity="0" filter={`url(#${uid}-glowG)`} />
          <g className="us-factory-drone1" opacity="0">
            <use href={`#${uid}-fdronetpl`} />
          </g>
          <g className="us-factory-drone2" opacity="0">
            <use href={`#${uid}-fdronetpl`} />
          </g>
        </svg>
      </g>
    );
  }
  if (cardId === 'orb') {
    return (
      <g transform="scale(0.55)">
        <svg x="-140" y="-100" width="280" height="200" viewBox="0 0 280 200" overflow="visible">
          <defs>
            <radialGradient id={`${uid}-plasmacore`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="32%" stopColor="#fde047" />
              <stop offset="68%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ea580c" />
            </radialGradient>
            <linearGradient id={`${uid}-comettail`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
              <stop offset="35%" stopColor="#38bdf8" stopOpacity="0.7" />
              <stop offset="75%" stopColor="#f97316" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#fde047" stopOpacity="1" />
            </linearGradient>
            <filter id={`${uid}-glowI`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g transform="translate(-80, 0)">
            <g className="us-orb-crater" opacity="0">
              <circle cx="185" cy="100" r="56" fill="#090d14" opacity="0.75" />
            </g>
            <g className="us-orb-reticle">
              <circle cx="185" cy="100" r="68" fill="#38bdf8" fillOpacity="0.06" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="12 8" />
              <circle cx="185" cy="100" r="46" fill="none" stroke="#f97316" strokeWidth="1.5" strokeDasharray="6 6" opacity="0.7" />
              <line x1="185" y1="24" x2="185" y2="38" stroke="#38bdf8" strokeWidth="2.5" />
              <line x1="185" y1="162" x2="185" y2="176" stroke="#38bdf8" strokeWidth="2.5" />
              <line x1="109" y1="100" x2="123" y2="100" stroke="#38bdf8" strokeWidth="2.5" />
              <line x1="247" y1="100" x2="261" y2="100" stroke="#38bdf8" strokeWidth="2.5" />
            </g>
            <circle className="us-orb-outer" cx="185" cy="100" r="72" fill="none" stroke="#38bdf8" strokeWidth="6" opacity="0" filter={`url(#${uid}-glowI)`} />
            <circle className="us-orb-mid" cx="185" cy="100" r="56" fill="#f97316" fillOpacity="0.28" stroke="#f97316" strokeWidth="5" opacity="0" filter={`url(#${uid}-glowI)`} />
            <circle className="us-orb-core" cx="185" cy="100" r="36" fill="#fde047" fillOpacity="0.65" stroke="#ffffff" strokeWidth="4" opacity="0" filter={`url(#${uid}-glowI)`} />
            <g className="us-orb-body">
              <g className="us-orb-tail" filter={`url(#${uid}-glowI)`}>
                <polygon points="82,100 182,70 182,130" fill={`url(#${uid}-comettail)`} />
                <polygon points="108,100 184,82 184,118" fill="#fbbf24" opacity="0.85" />
                <polygon points="134,100 185,90 185,110" fill="#ffffff" opacity="0.9" />
              </g>
              <polygon points="116,74 132,78 122,84" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2" />
              <polygon points="116,126 132,122 122,116" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2" />
              <polygon points="96,96 112,100 96,104" fill="#fde047" />
              <circle cx="185" cy="100" r="28" fill={`url(#${uid}-plasmacore)`} stroke="#0b0f17" strokeWidth="4.5" filter={`url(#${uid}-glowI)`} />
              <g className="us-orb-spin">
                <polygon points="185,75 194,84 176,84" fill="#1e293b" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
                <polygon points="210,100 201,109 201,91" fill="#1e293b" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
                <polygon points="185,125 176,116 194,116" fill="#1e293b" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
                <polygon points="160,100 169,91 169,109" fill="#1e293b" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              </g>
              <circle cx="185" cy="100" r="13" fill="#ffffff" filter={`url(#${uid}-glowI)`} />
              <path d="M 192,70 Q 222,100 192,130" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glowI)`} />
            </g>
          </g>
        </svg>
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
      <g transform="scale(0.58)">
        <svg x="-110" y="-100" width="220" height="200" viewBox="0 0 220 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-drumsteel`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="35%" stopColor="#64748b" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`${uid}-capdark`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <filter id={`${uid}-glowE`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-log-trail" opacity="0">
            <rect x="24" y="42" width="110" height="116" rx="8" fill="#38bdf8" opacity="0.16" />
            <line x1="28" y1="54" x2="128" y2="54" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="10 8" />
            <line x1="28" y1="146" x2="128" y2="146" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="10 8" />
          </g>
          <ellipse className="us-log-burst" cx="95" cy="100" rx="34" ry="74" fill="none" stroke="#38bdf8" strokeWidth="6" opacity="0" filter={`url(#${uid}-glowE)`} />
          <g className="us-log-body">
            <rect x="74" y="34" width="42" height="132" rx="6" fill={`url(#${uid}-drumsteel)`} stroke="#0b0f17" strokeWidth="5" />
            <g className="us-log-rib1">
              <rect x="91" y="37" width="8" height="126" rx="2" fill="#0f172a" />
              <polygon points="91,50 99,50 95,58" fill="#f59e0b" />
              <polygon points="91,96 99,96 95,104" fill="#f59e0b" />
              <polygon points="91,142 99,142 95,150" fill="#f59e0b" />
            </g>
            <g className="us-log-rib2">
              <rect x="91" y="37" width="8" height="126" rx="2" fill="#0f172a" />
              <polygon points="91,72 99,72 95,80" fill="#f59e0b" />
              <polygon points="91,120 99,120 95,128" fill="#f59e0b" />
            </g>
            <g className="us-log-rib3">
              <rect x="91" y="37" width="8" height="126" rx="2" fill="#0f172a" />
              <polygon points="91,60 99,60 95,68" fill="#f59e0b" />
              <polygon points="91,108 99,108 95,116" fill="#f59e0b" />
            </g>
            <rect x="72" y="62" width="46" height="12" rx="2" fill="#1e293b" stroke="#0b0f17" strokeWidth="3.5" />
            <rect x="86" y="64" width="18" height="8" rx="1" fill="#f59e0b" />
            <rect x="72" y="126" width="46" height="12" rx="2" fill="#1e293b" stroke="#0b0f17" strokeWidth="3.5" />
            <rect x="86" y="128" width="18" height="8" rx="1" fill="#f59e0b" />
            <rect x="70" y="24" width="50" height="14" rx="4" fill={`url(#${uid}-capdark)`} stroke="#0b0f17" strokeWidth="4.5" />
            <rect x="82" y="20" width="26" height="6" rx="2" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowE)`} />
            <rect x="70" y="162" width="50" height="14" rx="4" fill={`url(#${uid}-capdark)`} stroke="#0b0f17" strokeWidth="4.5" />
            <rect x="82" y="174" width="26" height="6" rx="2" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowE)`} />
            <path className="us-log-wave" d="M 122,30 Q 136,100 122,170" fill="none" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" filter={`url(#${uid}-glowE)`} />
          </g>
        </svg>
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

  if (cardId === 'wasps') {
    const list = single
      ? [{ x: 100, y: 100, cls: 'us-wasp-1' }]
      : [
          { x: 124, y: 58, cls: 'us-wasp-1' },
          { x: 124, y: 142, cls: 'us-wasp-2' },
          { x: 70, y: 100, cls: 'us-wasp-3' },
        ];
    return (
      <g transform="scale(0.58)">
        <svg x="-105" y="-100" width="210" height="200" viewBox="0 0 210 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-waspabdomen`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d97706" />
              <stop offset="50%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#fef08a" />
            </linearGradient>
            <linearGradient id={`${uid}-thoraxdark`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-wingglass`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.72" />
              <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.15" />
            </linearGradient>
            <filter id={`${uid}-glowJ`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <g id={`${uid}-cyberwasp`}>
              <polygon points="14,-3 34,0 14,3" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.2" strokeLinejoin="round" filter={`url(#${uid}-glowJ)`} />
              <line x1="16" y1="0" x2="31" y2="0" stroke="#ffffff" strokeWidth="1.2" />
              <polygon points="-24,0 -16,-8 -4,-7 -2,0 -4,7 -16,8" fill={`url(#${uid}-waspabdomen)`} stroke="#0b0f17" strokeWidth="3.2" strokeLinejoin="round" />
              <line x1="-15" y1="-6.5" x2="-15" y2="6.5" stroke="#0b0f17" strokeWidth="3" />
              <line x1="-8" y1="-6" x2="-8" y2="6" stroke="#0b0f17" strokeWidth="3" />
              <polygon points="-4,-7 8,-8 17,0 8,8 -4,7" fill={`url(#${uid}-thoraxdark)`} stroke="#0b0f17" strokeWidth="3.2" strokeLinejoin="round" />
              <polygon points="9,-6 16,-2 11,-1" fill="#fbbf24" filter={`url(#${uid}-glowJ)`} />
              <polygon points="9,6 16,2 11,1" fill="#fbbf24" filter={`url(#${uid}-glowJ)`} />
              <g className="us-wasp-wing-l">
                <polygon points="2,-4 -14,-24 -24,-18 -6,-3" fill={`url(#${uid}-wingglass)`} stroke="#7dd3fc" strokeWidth="1.8" strokeLinejoin="round" />
                <line x1="-1" y1="-4" x2="-17" y2="-19" stroke="#e0f2fe" strokeWidth="1.2" opacity="0.8" />
              </g>
              <g className="us-wasp-wing-r">
                <polygon points="2,4 -14,24 -24,18 -6,3" fill={`url(#${uid}-wingglass)`} stroke="#7dd3fc" strokeWidth="1.8" strokeLinejoin="round" />
                <line x1="-1" y1="4" x2="-17" y2="19" stroke="#e0f2fe" strokeWidth="1.2" opacity="0.8" />
              </g>
              <g className="us-wasp-shot" opacity="0">
                <line x1="26" y1="0" x2="42" y2="0" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" filter={`url(#${uid}-glowJ)`} />
                <polygon points="38,-3 47,0 38,3" fill="#ffffff" />
              </g>
            </g>
          </defs>
          {list.map((w, i) => (
            <g key={i} transform={`translate(${w.x}, ${w.y})`}>
              <g className={w.cls}>
                <use href={`#${uid}-cyberwasp`} />
              </g>
            </g>
          ))}
        </svg>
      </g>
    );
  }

  if (cardId === 'raider') {
    return (
      <g transform="scale(0.56)">
        <svg x="-112.5" y="-100" width="225" height="200" viewBox="0 0 225 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-hogarmor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-darkmetal2`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#273244" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-tuskplasma`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="60%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glowL`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-raider-root">
            <g className="us-raider-flame" filter={`url(#${uid}-glowL)`}>
              <polygon points="48,91 14,100 48,109" fill="#38bdf8" />
              <polygon points="48,95 26,100 48,105" fill="#ffffff" />
            </g>
            <g>
              <rect x="52" y="74" width="28" height="9" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" />
              <rect x="52" y="117" width="28" height="9" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" />
              <rect x="44" y="82" width="34" height="36" rx="6" fill="#0f172a" stroke="#0b0f17" strokeWidth="4.5" />
              <line className="us-raider-wheel" x1="47" y1="100" x2="75" y2="100" stroke="#64748b" strokeWidth="26" strokeDasharray="5 5" />
              <polygon points="40,92 48,90 48,110 40,108" fill="#334155" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            </g>
            <g className="us-raider-leg-l">
              <polygon points="106,62 132,58 138,72 110,76" fill={`url(#${uid}-hogarmor)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            </g>
            <g className="us-raider-leg-r">
              <polygon points="106,138 132,142 138,128 110,124" fill={`url(#${uid}-hogarmor)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            </g>
            <g filter={`url(#${uid}-glowL)`}>
              <path d="M 134,82 Q 158,72 166,88 Q 150,86 134,90 Z" fill={`url(#${uid}-tuskplasma)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <path d="M 134,118 Q 158,128 166,112 Q 150,114 134,110 Z" fill={`url(#${uid}-tuskplasma)`} stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
            </g>
            <polygon points="68,72 124,74 146,92 146,108 124,126 68,128 62,100" fill={`url(#${uid}-hogarmor)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
            <polygon points="122,82 146,92 146,108 122,118 116,100" fill={`url(#${uid}-darkmetal2)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="135" cy="91" r="2.8" fill="#ef4444" filter={`url(#${uid}-glowL)`} />
            <circle cx="135" cy="109" r="2.8" fill="#ef4444" filter={`url(#${uid}-glowL)`} />
            <g>
              <path d="M 88,80 L 112,86" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" />
              <circle cx="112" cy="86" r="4.5" fill="#f97316" stroke="#0b0f17" strokeWidth="2" />
              <g className="us-raider-arm">
                <rect x="74" y="122" width="86" height="7" rx="2.5" fill="#94a3b8" stroke="#0b0f17" strokeWidth="3.5" />
                <rect x="142" y="116" width="8" height="19" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="2.5" />
                <polygon className="us-raider-tip" points="150,117 184,125.5 150,134 155,125.5" fill={`url(#${uid}-tuskplasma)`} stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" filter={`url(#${uid}-glowL)`} />
                <circle cx="94" cy="125.5" r="5.5" fill="#cbd5e1" stroke="#0b0f17" strokeWidth="2.5" />
              </g>
              <polygon points="72,78 98,82 104,100 98,118 72,122 68,100" fill={`url(#${uid}-darkmetal2)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="74,70 96,74 93,86 72,82" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="74,130 96,126 93,114 72,118" fill="#f97316" stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <circle cx="88" cy="100" r="13" fill="#1e293b" stroke="#0b0f17" strokeWidth="4" />
              <polygon points="95,93 102,100 95,107 92,100" fill="#38bdf8" filter={`url(#${uid}-glowL)`} />
              <rect x="75" y="97" width="21" height="6" rx="2" fill="#f97316" stroke="#0b0f17" strokeWidth="2" />
            </g>
          </g>
          <g className="us-raider-burst" opacity="0" filter={`url(#${uid}-glowL)`}>
            <circle cx="184" cy="126" r="14" fill="#38bdf8" opacity="0.45" />
            <polygon points="184,106 188,122 204,126 188,130 184,146 180,130 164,126 180,122" fill="#ffffff" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'duelist') {
    return (
      <g transform="scale(0.56)">
        <svg x="-112.5" y="-100" width="225" height="200" viewBox="0 0 225 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-whitearmor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id={`${uid}-exoframe`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-zweiblade`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-blueglowM`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-duelist-arc" opacity="0" filter={`url(#${uid}-blueglowM)`}>
            <path d="M 148,34 Q 198,100 148,166" fill="none" stroke="#38bdf8" strokeWidth="8" strokeLinecap="round" />
            <path d="M 154,48 Q 190,100 154,152" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
          </g>
          <g className="us-duelist-root">
            <g>
              <polygon points="46,66 72,62 72,88 46,84" fill={`url(#${uid}-exoframe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="49" y="70" width="7" height="10" rx="1.5" fill="#38bdf8" filter={`url(#${uid}-blueglowM)`} />
              <polygon points="46,134 72,138 72,112 46,116" fill={`url(#${uid}-exoframe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <rect x="49" y="120" width="7" height="10" rx="1.5" fill="#38bdf8" filter={`url(#${uid}-blueglowM)`} />
            </g>
            <g className="us-duelist-sword">
              <polygon className="us-duelist-blade" points="118,125 198,128 214,135 198,142 118,145" fill={`url(#${uid}-zweiblade)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" filter={`url(#${uid}-blueglowM)`} />
              <line x1="122" y1="135" x2="202" y2="135" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
              <polygon points="146,125 154,117 158,126" fill="#e2e8f0" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="146,145 154,153 158,144" fill="#e2e8f0" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="112,114 122,116 122,154 112,156 109,135" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <circle cx="115" cy="135" r="4" fill="#38bdf8" filter={`url(#${uid}-blueglowM)`} />
              <rect x="88" y="130" width="22" height="10" rx="2" fill={`url(#${uid}-exoframe)`} stroke="#0b0f17" strokeWidth="3.5" />
              <polygon points="82,128 89,128 89,142 82,142 79,135" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" />
              <circle cx="105" cy="133" r="6" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="3" />
              <circle cx="94" cy="137" r="5.5" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="3" />
            </g>
            <polygon points="66,56 122,64 134,100 122,136 66,144 58,100" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="5.5" strokeLinejoin="round" />
            <polygon points="84,72 116,80 116,120 84,128 76,100" fill={`url(#${uid}-exoframe)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="94,82 112,88 112,112 94,118" fill="#0284c7" stroke="#0b0f17" strokeWidth="2.5" />
            <line x1="98" y1="88" x2="108" y2="91" stroke="#7dd3fc" strokeWidth="2.5" filter={`url(#${uid}-blueglowM)`} />
            <line x1="98" y1="100" x2="110" y2="100" stroke="#7dd3fc" strokeWidth="3" filter={`url(#${uid}-blueglowM)`} />
            <line x1="98" y1="112" x2="108" y2="109" stroke="#7dd3fc" strokeWidth="2.5" filter={`url(#${uid}-blueglowM)`} />
            <g className="us-duelist-pauldron-l">
              <polygon points="66,42 114,48 110,74 62,68" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <line x1="80" y1="45" x2="77" y2="69" stroke="#0b0f17" strokeWidth="3" />
              <line x1="96" y1="47" x2="93" y2="71" stroke="#0b0f17" strokeWidth="3" />
              <line x1="68" y1="54" x2="108" y2="59" stroke="#0284c7" strokeWidth="4" />
            </g>
            <g className="us-duelist-pauldron-r">
              <polygon points="66,158 114,152 110,126 62,132" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="5" strokeLinejoin="round" />
              <line x1="80" y1="155" x2="77" y2="131" stroke="#0b0f17" strokeWidth="3" />
              <line x1="96" y1="153" x2="93" y2="129" stroke="#0b0f17" strokeWidth="3" />
              <line x1="68" y1="146" x2="108" y2="141" stroke="#0284c7" strokeWidth="4" />
            </g>
            <g>
              <polygon points="74,78 106,82 116,100 106,118 74,122 68,100" fill={`url(#${uid}-whitearmor)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="84,84 110,88 118,100 110,112 84,116 78,100" fill={`url(#${uid}-exoframe)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="107,90 117,100 107,110 103,100" fill="#38bdf8" filter={`url(#${uid}-blueglowM)`} />
              <polygon points="102,86 122,74 114,89" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="102,114 122,126 114,111" fill="#38bdf8" stroke="#0b0f17" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'pyromancer') {
    return (
      <g transform="scale(0.55)">
        <svg x="-115" y="-100" width="230" height="200" viewBox="0 0 230 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-pyrorobe`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#450a0a" />
              <stop offset="55%" stopColor="#9a3412" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
            <linearGradient id={`${uid}-darkarmor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`${uid}-fuchsiatrail`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d946ef" stopOpacity="0" />
              <stop offset="40%" stopColor="#e879f9" stopOpacity="0.85" />
              <stop offset="78%" stopColor="#f97316" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#fde047" stopOpacity="1" />
            </linearGradient>
            <radialGradient id={`${uid}-pyrocore`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#d946ef" />
            </radialGradient>
            <filter id={`${uid}-glowN`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-pyro-embers" filter={`url(#${uid}-glowN)`}>
            <polygon points="44,54 50,51 48,58" fill="#fb923c" />
            <circle cx="138" cy="48" r="3" fill="#e879f9" />
            <polygon points="148,148 154,144 152,152" fill="#fde047" />
            <circle cx="48" cy="146" r="3.2" fill="#f97316" />
            <polygon points="94,34 99,31 97,38" fill="#fde047" />
            <circle cx="96" cy="166" r="2.8" fill="#e879f9" />
          </g>
          <g className="us-pyro-body">
            <ellipse cx="95" cy="100" rx="50" ry="54" fill="#ea580c" opacity="0.18" />
            <g className="us-pyro-robe">
              <polygon points="34,72 80,68 80,132 34,128 45,100" fill={`url(#${uid}-pyrorobe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
              <polygon points="43,82 76,78 76,122 43,118 52,100" fill="#fb923c" opacity="0.35" />
              <line x1="45" y1="88" x2="72" y2="85" stroke="#fde047" strokeWidth="2" />
              <line x1="45" y1="112" x2="72" y2="115" stroke="#fde047" strokeWidth="2" />
            </g>
            <g className="us-pyro-hand">
              <path d="M 98,74 L 128,84" stroke="#7c2d12" strokeWidth="11" strokeLinecap="round" />
              <path d="M 98,74 L 128,84" stroke="#0b0f17" strokeWidth="4" strokeLinecap="round" fill="none" />
              <circle cx="130" cy="85" r="5.5" fill="#f97316" stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowN)`} />
            </g>
            <g className="us-pyro-staff">
              <line x1="86" y1="126" x2="146" y2="128" stroke="#0b0f17" strokeWidth="8" strokeLinecap="round" />
              <line x1="86" y1="126" x2="146" y2="128" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
              <polygon points="136,120 148,118 148,138 136,136" fill="#1e293b" stroke="#0b0f17" strokeWidth="3" strokeLinejoin="round" />
              <circle className="us-pyro-orb" cx="148" cy="128" r="8" fill={`url(#${uid}-pyrocore)`} stroke="#0b0f17" strokeWidth="2.5" filter={`url(#${uid}-glowN)`} />
            </g>
            <polygon points="72,68 112,75 120,100 112,125 72,132 66,100" fill={`url(#${uid}-pyrorobe)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="94,88 112,94 112,106 94,112" fill={`url(#${uid}-pyrocore)`} stroke="#0b0f17" strokeWidth="2.5" />
            <g>
              <polygon points="72,54 106,62 100,80 68,74" fill={`url(#${uid}-darkarmor)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="75" y1="62" x2="101" y2="67" stroke="#f97316" strokeWidth="3" />
            </g>
            <g>
              <polygon points="72,146 106,138 100,120 68,126" fill={`url(#${uid}-darkarmor)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <line x1="75" y1="138" x2="101" y2="133" stroke="#f97316" strokeWidth="3" />
            </g>
            <polygon points="78,84 108,88 117,100 108,112 78,116 72,100" fill="#0f172a" stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="104,91 115,100 104,109 100,100" fill="#fde047" filter={`url(#${uid}-glowN)`} />
            <polygon points="74,97 96,98 96,102 74,103" fill="#e879f9" />
          </g>
          <g className="us-pyro-bolt" opacity="0">
            <polygon points="94,100 136,92 136,108" fill={`url(#${uid}-fuchsiatrail)`} filter={`url(#${uid}-glowN)`} />
            <circle cx="136" cy="100" r="7" fill={`url(#${uid}-pyrocore)`} stroke="#0b0f17" strokeWidth="2" filter={`url(#${uid}-glowN)`} />
            <circle cx="138" cy="100" r="3" fill="#ffffff" />
          </g>
          <g className="us-pyro-splash" opacity="0" filter={`url(#${uid}-glowN)`}>
            <circle cx="192" cy="100" r="22" fill="#e879f9" opacity="0.28" />
            <circle cx="192" cy="100" r="22" fill="none" stroke="#f97316" strokeWidth="3.5" strokeDasharray="10 6" />
            <polygon points="192,76 196,96 216,100 196,104 192,124 188,104 168,100 188,96" fill="#fde047" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'colossus') {
    return (
      <g transform="scale(0.54)">
        <svg x="-120" y="-100" width="240" height="200" viewBox="0 0 240 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-indyellow`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#a16207" />
            </linearGradient>
            <linearGradient id={`${uid}-indblack`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#090d14" />
            </linearGradient>
            <linearGradient id={`${uid}-railsteel`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#f8fafc" />
            </linearGradient>
            <linearGradient id={`${uid}-colossusbeam`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glowO`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-colossus-leg-a">
            <polygon points="108,58 126,32 142,38 122,64" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="134" cy="35" r="6" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
            <polygon points="84,138 88,172 104,172 100,138" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="96" cy="172" r="6.5" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
            <polygon points="62,62 42,36 56,28 76,56" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="49" cy="32" r="6" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
          </g>
          <g className="us-colossus-leg-b">
            <polygon points="108,142 126,168 142,162 122,136" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="134" cy="165" r="6" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
            <polygon points="84,62 88,28 104,28 100,62" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="96" cy="28" r="6.5" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
            <polygon points="62,138 42,164 56,172 76,144" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4.5" strokeLinejoin="round" />
            <circle cx="49" cy="168" r="6" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3" />
          </g>
          <g>
            <circle className="us-colossus-smoke1" cx="38" cy="74" r="8" fill="#64748b" opacity="0.6" />
            <circle className="us-colossus-smoke3" cx="38" cy="74" r="6" fill="#94a3b8" opacity="0.5" />
            <circle className="us-colossus-smoke2" cx="38" cy="126" r="8" fill="#64748b" opacity="0.6" />
            <circle className="us-colossus-smoke4" cx="38" cy="126" r="6" fill="#94a3b8" opacity="0.5" />
          </g>
          <g className="us-colossus-hull">
            <rect x="38" y="66" width="16" height="16" rx="3" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4" />
            <circle cx="44" cy="74" r="3.5" fill="#f97316" filter={`url(#${uid}-glowO)`} />
            <rect x="38" y="118" width="16" height="16" rx="3" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4" />
            <circle cx="44" cy="126" r="3.5" fill="#f97316" filter={`url(#${uid}-glowO)`} />
            <polygon points="48,56 122,58 138,78 138,122 122,142 48,144 42,100" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="5.5" strokeLinejoin="round" />
            <polygon points="56,62 116,64 122,76 54,76" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <line x1="72" y1="63" x2="66" y2="75" stroke="#0b0f17" strokeWidth="4.5" />
            <line x1="88" y1="63" x2="82" y2="75" stroke="#0b0f17" strokeWidth="4.5" />
            <line x1="104" y1="64" x2="98" y2="75" stroke="#0b0f17" strokeWidth="4.5" />
            <polygon points="56,138 116,136 122,124 54,124" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="3.5" strokeLinejoin="round" />
            <line x1="72" y1="137" x2="66" y2="125" stroke="#0b0f17" strokeWidth="4.5" />
            <line x1="88" y1="137" x2="82" y2="125" stroke="#0b0f17" strokeWidth="4.5" />
            <line x1="104" y1="136" x2="98" y2="125" stroke="#0b0f17" strokeWidth="4.5" />
            <polygon points="126,76 142,84 142,116 126,124" fill={`url(#${uid}-indyellow)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="134" cy="86" r="3" fill="#38bdf8" filter={`url(#${uid}-glowO)`} />
            <circle cx="134" cy="114" r="3" fill="#38bdf8" filter={`url(#${uid}-glowO)`} />
            <g className="us-colossus-turret">
              <polygon points="104,84 184,88 184,96 104,96" fill={`url(#${uid}-railsteel)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="104,116 184,112 184,104 104,104" fill={`url(#${uid}-railsteel)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <rect className="us-colossus-coil" x="112" y="88" width="8" height="24" rx="2" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-glowO)`} />
              <rect className="us-colossus-coil" x="128" y="88" width="8" height="24" rx="2" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-glowO)`} />
              <rect className="us-colossus-coil" x="144" y="88" width="8" height="24" rx="2" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-glowO)`} />
              <rect className="us-colossus-coil" x="160" y="88" width="8" height="24" rx="2" fill="#38bdf8" opacity="0.45" filter={`url(#${uid}-glowO)`} />
              <polygon points="96,80 112,84 112,116 96,120" fill={`url(#${uid}-indblack)`} stroke="#0b0f17" strokeWidth="4" strokeLinejoin="round" />
              <circle className="us-colossus-core" cx="104" cy="100" r="7" fill="#38bdf8" filter={`url(#${uid}-glowO)`} />
              <circle cx="104" cy="100" r="3.5" fill="#ffffff" />
              <line className="us-colossus-beam" x1="184" y1="100" x2="262" y2="100" stroke={`url(#${uid}-colossusbeam)`} strokeWidth="2" strokeLinecap="round" opacity="0" filter={`url(#${uid}-glowO)`} />
            </g>
            <circle className="us-colossus-blast" cx="184" cy="100" r="20" fill="none" stroke="#38bdf8" strokeWidth="5" opacity="0" filter={`url(#${uid}-glowO)`} />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'necromancer') {
    return (
      <g transform="scale(0.52)">
        <svg x="-127.5" y="-105" width="255" height="210" viewBox="0 0 255 210" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-weavercloak`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="55%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
            <linearGradient id={`${uid}-armorplate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="60%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={`${uid}-shardice`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id={`${uid}-lancebeam`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
              <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.9" />
              <stop offset="85%" stopColor="#bae6fd" stopOpacity="1" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <filter id={`${uid}-glowR`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-necro-body">
            <g className="us-necro-cloak">
              <polygon points="24,68 44,76 30,86 46,96 24,104 46,112 30,122 44,132 24,140 76,136 76,72" fill={`url(#${uid}-weavercloak)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
              <polyline points="28,72 44,78 32,87 46,96 28,104 46,112 32,121 44,130 28,136" fill="none" stroke="#2dd4bf" strokeWidth="2" opacity="0.85" />
            </g>
            <g className="us-necro-gauntlet">
              <path d="M 88,82 L 114,88" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" />
              <circle cx="116" cy="88" r="5" fill="#38bdf8" stroke="#090d14" strokeWidth="2.5" filter={`url(#${uid}-glowR)`} />
            </g>
            <g className="us-necro-staff">
              <rect x="46" y="138" width="110" height="8" rx="3" fill="#334155" stroke="#090d14" strokeWidth="4" />
              <polygon points="40,142 48,136 48,148" fill="#94a3b8" stroke="#090d14" strokeWidth="3" strokeLinejoin="round" />
              <polyline points="154,132 174,130 182,135" fill="none" stroke="#cbd5e1" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="154,152 174,154 182,149" fill="none" stroke="#cbd5e1" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <g className="us-necro-core" filter={`url(#${uid}-glowR)`}>
                <polygon points="166,134 174,142 166,150 158,142" fill={`url(#${uid}-shardice)`} stroke="#090d14" strokeWidth="2" />
                <polygon points="163,139 171,142 163,145" fill="#ffffff" />
              </g>
            </g>
            <polygon points="70,80 94,76 104,104 94,132 70,128 62,104" fill="#1e293b" stroke="#090d14" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="74,84 90,82 96,104 90,126 74,124 68,104" fill={`url(#${uid}-armorplate)`} stroke="#090d14" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="82" cy="104" r="4.5" fill="#38bdf8" filter={`url(#${uid}-glowR)`} />
            <polygon points="74,64 98,62 108,82 98,94 74,92 66,78" fill={`url(#${uid}-weavercloak)`} stroke="#090d14" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="80,70 100,69 102,81 82,82" fill="#090d14" />
            <polygon points="84,74 98,73 99,79 85,80" fill="#38bdf8" opacity="0.9" filter={`url(#${uid}-glowR)`} />
            <g className="us-necro-sat">
              <polygon points="62,32 86,30 94,44 86,58 64,56 54,44" fill={`url(#${uid}-armorplate)`} stroke="#090d14" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="66,40 76,39 76,47 66,48" fill="#090d14" />
              <polygon points="82,39 90,40 88,48 80,47" fill="#090d14" />
              <circle cx="71" cy="43" r="1.8" fill="#38bdf8" filter={`url(#${uid}-glowR)`} />
              <circle cx="85" cy="43" r="1.8" fill="#38bdf8" filter={`url(#${uid}-glowR)`} />
              <circle cx="78" cy="52" r="2.5" fill="#38bdf8" filter={`url(#${uid}-glowR)`} />
            </g>
            <g className="us-necro-lance" opacity="0">
              <line x1="116" y1="88" x2="210" y2="104" stroke={`url(#${uid}-lancebeam)`} strokeWidth="4" strokeLinecap="round" filter={`url(#${uid}-glowR)`} />
              <polygon points="210,98 226,104 210,110" fill="#ffffff" filter={`url(#${uid}-glowR)`} />
            </g>
            <g className="us-necro-nova" opacity="0">
              <circle cx="238" cy="104" r="14" fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="3" filter={`url(#${uid}-glowR)`} />
              <circle cx="238" cy="104" r="22" fill="none" stroke="#bae6fd" strokeWidth="2" strokeDasharray="5 4" filter={`url(#${uid}-glowR)`} />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'drake') {
    return (
      <g transform="scale(0.54)">
        <svg x="-125" y="-102.5" width="250" height="205" viewBox="0 0 250 205" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-drakescale`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="50%" stopColor="#3b0764" />
              <stop offset="100%" stopColor="#581c87" />
            </linearGradient>
            <linearGradient id={`${uid}-wingmembrane`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5eead4" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#14b8a6" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.95" />
            </linearGradient>
            <radialGradient id={`${uid}-orangemaw`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ea580c" />
            </radialGradient>
            <linearGradient id={`${uid}-orbtrail`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9333ea" stopOpacity="0" />
              <stop offset="45%" stopColor="#c084fc" stopOpacity="0.85" />
              <stop offset="80%" stopColor="#f97316" stopOpacity="1" />
              <stop offset="100%" stopColor="#fde047" />
            </linearGradient>
            <filter id={`${uid}-glowS`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          <g className="us-drake-root">
            <g className="us-drake-tail">
              <polygon points="48,93 78,89 78,111 48,107" fill={`url(#${uid}-drakescale)`} stroke="#090d14" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="24,96 52,93 52,107 24,104" fill="#311042" stroke="#090d14" strokeWidth="3.8" strokeLinejoin="round" />
              <polygon points="10,88 30,96 30,104 10,112 18,100" fill="#2dd4bf" stroke="#090d14" strokeWidth="3.2" strokeLinejoin="round" filter={`url(#${uid}-glowS)`} />
            </g>
            <g className="us-drake-wing-top">
              <polygon points="82,84 74,26 108,16 132,34 118,86" fill={`url(#${uid}-wingmembrane)`} stroke="#090d14" strokeWidth="3.5" strokeLinejoin="round" />
              <line x1="108" y1="22" x2="96" y2="82" stroke="#0f766e" strokeWidth="2.5" />
              <line x1="126" y1="36" x2="108" y2="84" stroke="#0f766e" strokeWidth="2.5" />
              <polyline points="116,86 132,34 108,16 74,26" fill="none" stroke="#090d14" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="116,86 132,34 108,16 74,26" fill="none" stroke="#6b21a8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="131" cy="34" r="4" fill="#f97316" stroke="#090d14" strokeWidth="2" />
            </g>
            <g className="us-drake-wing-bot">
              <polygon points="82,116 74,174 108,184 132,166 118,114" fill={`url(#${uid}-wingmembrane)`} stroke="#090d14" strokeWidth="3.5" strokeLinejoin="round" />
              <line x1="108" y1="178" x2="96" y2="118" stroke="#0f766e" strokeWidth="2.5" />
              <line x1="126" y1="164" x2="108" y2="116" stroke="#0f766e" strokeWidth="2.5" />
              <polyline points="116,114 132,166 108,184 74,174" fill="none" stroke="#090d14" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="116,114 132,166 108,184 74,174" fill="none" stroke="#6b21a8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="131" cy="166" r="4" fill="#f97316" stroke="#090d14" strokeWidth="2" />
            </g>
            <polygon points="72,82 118,80 132,100 118,120 72,118 66,100" fill={`url(#${uid}-drakescale)`} stroke="#090d14" strokeWidth="4.5" strokeLinejoin="round" />
            <polygon points="80,88 106,87 112,100 106,113 80,112" fill="#2e1065" stroke="#090d14" strokeWidth="2.5" />
            <line x1="86" y1="100" x2="108" y2="100" stroke="#2dd4bf" strokeWidth="3" strokeLinecap="round" filter={`url(#${uid}-glowS)`} />
            <g>
              <polygon className="us-drake-maw" points="136,92 158,100 136,108" fill={`url(#${uid}-orangemaw)`} filter={`url(#${uid}-glowS)`} />
              <polygon points="114,85 138,89 150,100 138,111 114,115 110,100" fill={`url(#${uid}-drakescale)`} stroke="#090d14" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="139,93 151,100 139,107 136,100" fill={`url(#${uid}-orangemaw)`} filter={`url(#${uid}-glowS)`} />
              <polygon points="128,89 136,92 130,94" fill="#fde047" filter={`url(#${uid}-glowS)`} />
              <polygon points="128,111 136,108 130,106" fill="#fde047" filter={`url(#${uid}-glowS)`} />
              <polygon points="118,86 100,76 112,90" fill="#a855f7" stroke="#090d14" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="118,114 100,124 112,110" fill="#a855f7" stroke="#090d14" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
          </g>
          <g className="us-drake-orb" opacity="0">
            <ellipse cx="180" cy="100" rx="28" ry="10" fill={`url(#${uid}-orbtrail)`} opacity="0.7" />
            <circle cx="200" cy="100" r="12" fill={`url(#${uid}-orangemaw)`} filter={`url(#${uid}-glowS)`} />
            <circle cx="200" cy="100" r="6" fill="#ffffff" opacity="0.9" />
            <circle cx="200" cy="100" r="16" fill="none" stroke="#f97316" strokeWidth="2" opacity="0.5" />
          </g>
          <g className="us-drake-splash" opacity="0">
            <circle cx="222" cy="100" r="18" fill="none" stroke="#f97316" strokeWidth="3" opacity="0.8" />
            <circle cx="222" cy="100" r="12" fill="none" stroke="#c084fc" strokeWidth="2.5" opacity="0.6" />
            <circle cx="222" cy="100" r="6" fill="#fde047" opacity="0.9" />
            <circle cx="236" cy="92" r="2.5" fill="#f97316" />
            <circle cx="238" cy="108" r="2" fill="#c084fc" />
            <circle cx="230" cy="114" r="2.5" fill="#fde047" />
            <circle cx="214" cy="112" r="2" fill="#f97316" />
            <circle cx="210" cy="96" r="2.5" fill="#c084fc" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'inferno') {
    return (
      <g transform={`scale(${single ? 0.33 : 0.72})`}>
        <svg x="-140" y="-180" width="480" height="360" viewBox="0 0 480 360" overflow="visible">
          <defs>
            <filter id={`${uid}-hneon`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id={`${uid}-hbeam`} x="-30%" y="-100%" width="160%" height="300%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {!single && (
            <g transform="translate(140, 180)">
              <g className="us-helios-beam">
                <line className="us-helios-beam-outer" x1="18" y1="0" x2="270" y2="0" stroke="#f97316" strokeWidth="6" strokeLinecap="round" filter={`url(#${uid}-hbeam)`} />
                <line className="us-helios-beam-inner" x1="14" y1="0" x2="270" y2="0" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
                <ellipse className="us-helios-ring1" cx="35" cy="0" rx="4" ry="16" fill="none" stroke="#fef08a" strokeWidth="2.5" filter={`url(#${uid}-hneon)`} />
                <ellipse className="us-helios-ring2" cx="35" cy="0" rx="4" ry="16" fill="none" stroke="#fb923c" strokeWidth="2.5" filter={`url(#${uid}-hneon)`} />
                <circle cx="270" cy="0" r="11" fill="#f97316" opacity="0.75" filter={`url(#${uid}-hbeam)`} />
                <circle cx="270" cy="0" r="5" fill="#ffffff" />
              </g>
            </g>
          )}
          <g className="us-helios-root" transform="translate(140, 180)">
            <g stroke="#090b10" strokeWidth="3.5" strokeLinejoin="round">
              {[-135, -45, 45, 135].map((deg) => (
                <g key={deg} transform={`rotate(${deg})`}>
                  <rect x="-10" y="34" width="20" height="24" rx="4" fill="#2c3545" />
                  <circle cx="0" cy="52" r="4.5" fill="#f59e0b" />
                </g>
              ))}
            </g>
            <polygon points="-22,-46 22,-46 46,-22 46,22 22,46 -22,46 -46,22 -46,-22" fill="#1e2530" stroke="#090b10" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="-17,-37 17,-37 37,-17 37,17 17,37 -17,37 -37,17 -37,-17" fill="#283241" stroke="#11161f" strokeWidth="2" />
            <g className="us-helios-turret">
              <circle cx="0" cy="0" r="28" fill="#334155" stroke="#090b10" strokeWidth="3" />
              <g className="us-helios-rotor">
                <circle cx="0" cy="0" r="22" fill="none" stroke="#475569" strokeWidth="2" strokeDasharray="6 4" />
                <circle cx="0" cy="0" r="18" fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 6" />
              </g>
              {[0, 120, 240].map((deg, i) => (
                <g key={deg} className={`us-helios-petal us-helios-petal-${i + 1}`}>
                  <polygon points="0,-16 8,-8 0,0 -8,-8" fill="#f59e0b" stroke="#090b10" strokeWidth="2" filter={`url(#${uid}-hneon)`} />
                  <polygon points="0,-14 5,-7 0,0 -5,-7" fill="#fbbf24" opacity="0.7" />
                </g>
              ))}
              <circle cx="0" cy="0" r="12" fill="#f97316" filter={`url(#${uid}-hneon)`} opacity="0.8" />
              <circle className="us-helios-core" cx="0" cy="0" r="8" fill="#fbbf24" />
              <circle cx="0" cy="0" r="4" fill="#ffffff" opacity="0.9" />
            </g>
            <circle cx="-32" cy="-32" r="3" fill="#475569" stroke="#090b10" strokeWidth="1.5" />
            <circle cx="32" cy="-32" r="3" fill="#475569" stroke="#090b10" strokeWidth="1.5" />
            <circle cx="-32" cy="32" r="3" fill="#475569" stroke="#090b10" strokeWidth="1.5" />
            <circle cx="32" cy="32" r="3" fill="#475569" stroke="#090b10" strokeWidth="1.5" />
            <rect x="-8" y="-42" width="16" height="4" rx="2" fill="#22c55e" opacity="0.8" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'rocket') {
    return (
      <g transform="scale(0.76)">
        <svg x="-130" y="-130" width="260" height="260" viewBox="-130 -130 260 260" overflow="visible">
          <g transform="scale(0.56)">
          <g className="us-rocket-reticle">
            <circle r="92" fill="rgba(249, 115, 22, 0.06)" stroke="#f97316" strokeWidth="3" strokeDasharray="18 8 4 8" />
            <circle r="70" fill="none" stroke="#fbbf24" strokeWidth="2.5" opacity="0.7" />
            <path
              d="M -34 -18 L -34 -34 L -18 -34 M 18 -34 L 34 -34 L 34 -18 M 34 18 L 34 34 L 18 34 M -18 34 L -34 34 L -34 18"
              fill="none"
              stroke="#fb923c"
              strokeWidth="3.5"
            />
            <circle r="5" fill="#ffffff" />
          </g>
          <g className="us-rocket-blast" opacity="0">
            <circle r="58" fill="none" stroke="#fbbf24" strokeWidth="7" />
            <circle r="34" fill="none" stroke="#38bdf8" strokeWidth="4" />
            <circle r="30" fill="#f97316" opacity="0.75" />
            <circle r="14" fill="#ffffff" />
          </g>
          </g>
          <g className="us-rocket-body">
            <g className="us-rocket-jet">
              <polygon points="-26,-4.5 -78,0 -26,4.5" fill="#f97316" />
              <polygon points="-26,-2.5 -54,0 -26,2.5" fill="#fef08a" />
              <polygon points="-26,-1.2 -38,0 -26,1.2" fill="#ffffff" />
            </g>
            <g stroke="#080a0f" strokeWidth="2.6" strokeLinejoin="round">
              <polygon points="-16,-5 -32,-17 -22,-17 -8,-5" fill="#1e2634" />
              <polygon points="-16,5 -32,17 -22,17 -8,5" fill="#1e2634" />
              <line x1="-30" y1="-16" x2="-21" y2="-16" stroke="#f97316" strokeWidth="2" />
              <line x1="-30" y1="16" x2="-21" y2="16" stroke="#f97316" strokeWidth="2" />
            </g>
            <g stroke="#080a0f" strokeWidth="2.6" strokeLinejoin="round">
              <polygon points="8,-4 -6,-21 2,-21 15,-4" fill="#293345" />
              <polygon points="8,4 -6,21 2,21 15,4" fill="#293345" />
              <line x1="-4" y1="-20" x2="11" y2="-5" stroke="#fb923c" strokeWidth="1.8" />
              <line x1="-4" y1="20" x2="11" y2="5" stroke="#fb923c" strokeWidth="1.8" />
            </g>
            <g stroke="#080a0f" strokeWidth="2.2">
              <polygon points="-24,-8 -14,-9 -14,-5 -24,-5" fill="#18202c" />
              <polygon points="-24,8 -14,9 -14,5 -24,5" fill="#18202c" />
            </g>
            <polygon points="-26,-5 -14,-7 12,-5 34,0 12,5 -14,7 -26,5" fill="#222b3a" stroke="#080a0f" strokeWidth="2.8" strokeLinejoin="round" />
            <polygon points="-18,-3.5 8,-3.5 22,0 8,3.5 -18,3.5" fill="#2f3b4f" stroke="#10151e" strokeWidth="1.2" />
            <line x1="-12" y1="0" x2="10" y2="0" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="-10" y1="0" x2="8" y2="0" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" />
            <polygon points="16,-3.2 34,0 16,3.2 19,0" fill="#f59e0b" />
            <path d="M 16 -16 L 38 0 L 16 16" fill="none" stroke="#38bdf8" strokeWidth="1.5" opacity="0.65" />
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'desant') {
    return (
      <g transform="scale(0.86)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <filter id={`${uid}-dcyan`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <polygon className="us-desant-shadow" points="88,132 112,132 116,138 112,144 88,144 84,138" fill="#030508" opacity="0.45" />
          <g transform="translate(100 84)">
            <g className="us-desant-pod">
              <g transform="scale(2)">
                <g className="us-desant-thruster">
                  <polygon points="-14,-3.5 -34,0 -14,3.5" fill="#0284c7" />
                  <polygon points="-14,-1.8 -23,0 -14,1.8" fill="#e0f2fe" />
                </g>
                <g className="us-desant-retro">
                  <polygon points="10,-7 21,-12 13,-3.5" fill="#f97316" />
                  <polygon points="10,7 21,12 13,3.5" fill="#f97316" />
                  <polygon points="14,-1.8 24,0 14,1.8" fill="#fef08a" />
                </g>
                <polygon points="-14,-8 6,-11 16,-4 16,4 6,11 -14,8 -18,0" fill="#222b3a" stroke="#080a0f" strokeWidth="2.6" strokeLinejoin="round" />
                <line x1="-14" y1="-8" x2="2" y2="0" stroke="#080a0f" strokeWidth="1.8" />
                <line x1="-14" y1="8" x2="2" y2="0" stroke="#080a0f" strokeWidth="1.8" />
                <line x1="16" y1="0" x2="2" y2="0" stroke="#080a0f" strokeWidth="1.8" />
                <polygon points="-6,-9 4,-9 6,-6 -4,-6" fill="#f97316" />
                <polygon points="-6,9 4,9 6,6 -4,6" fill="#f97316" />
                <polygon points="-3,-3 5,0 -3,3" fill="#38bdf8" filter={`url(#${uid}-dcyan)`} />
              </g>
            </g>
          </g>
          <g className="us-desant-drones" opacity="0">
            {[
              { x: 100, y: 108 },
              { x: 82, y: 140 },
              { x: 118, y: 140 },
            ].map((d) => (
              <g key={`${d.x}-${d.y}`} transform={`translate(${d.x} ${d.y}) rotate(-90) scale(1.7)`}>
                <polygon points="-7,-5 9,0 -7,5 -4,0" fill="#293345" stroke="#080a0f" strokeWidth="2" />
                <circle cx="0" cy="0" r="2.2" fill="#38bdf8" />
              </g>
            ))}
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'fang') {
    const supports = [-135, -45, 45, 135];
    return (
      <g transform={`scale(${single ? 0.33 : 0.78})`}>
        <svg x="-150" y="-180" width="560" height="360" viewBox="0 0 560 360" overflow="visible">
          <defs>
            <filter id={`${uid}-famber`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g transform="translate(150 180)">
            <g stroke="#080a0f" strokeWidth="3" strokeLinejoin="round">
              {supports.map((deg) => (
                <g key={deg} transform={`rotate(${deg})`}>
                  <polygon points="-9,32 9,32 12,52 -12,52" fill="#1e2634" />
                  <rect x="-5" y="42" width="10" height="5" rx="1" fill="#f59e0b" />
                </g>
              ))}
            </g>
            <polygon points="-20,-42 20,-42 42,-20 42,20 20,42 -20,42 -42,20 -42,-20" fill="#222b3a" stroke="#080a0f" strokeWidth="3.4" strokeLinejoin="round" />
            <polygon points="-15,-33 15,-33 33,-15 33,15 15,33 -15,33 -33,15 -33,-15" fill="#2b3648" stroke="#11161f" strokeWidth="1.6" />
            <circle cx="0" cy="0" r="24" fill="#151b26" stroke="#080a0f" strokeWidth="2.5" />
            <g className="us-fang-rotator">
              <g stroke="#080a0f" strokeWidth="2.6" strokeLinejoin="round">
                <rect x="8" y="-12" width="90" height="5" rx="1" fill="#1b222e" />
                <rect x="8" y="7" width="90" height="5" rx="1" fill="#1b222e" />
              </g>
              <line x1="14" y1="-9.5" x2="94" y2="-9.5" stroke="#f59e0b" strokeWidth="1.4" opacity="0.85" />
              <line x1="14" y1="9.5" x2="94" y2="9.5" stroke="#f59e0b" strokeWidth="1.4" opacity="0.85" />
              <g className="us-fang-barrel">
                <polygon points="-6,-6.5 94,-6.5 100,-3 100,3 94,6.5 -6,6.5" fill="#334155" stroke="#080a0f" strokeWidth="2.8" strokeLinejoin="round" />
                <polygon points="0,-2.5 92,-2.5 96,0 92,2.5 0,2.5" fill="#475569" />
                <polygon points="90,-6.5 116,-6.5 103,-1.5 111,3.5 96,6.5 90,6.5" fill="#1e293b" stroke="#080a0f" strokeWidth="2.6" strokeLinejoin="round" />
                <line x1="96" y1="-5" x2="113" y2="-5" stroke="#cbd5e1" strokeWidth="1.3" />
                <rect className="us-fang-lock" x="14" y="-1.5" width="12" height="3" rx="1" fill="#f59e0b" />
              </g>
              <g className="us-fang-hull">
                <polygon points="-24,-16 10,-16 20,-8 20,8 10,16 -24,16 -30,8 -30,-8" fill="#1e2634" stroke="#080a0f" strokeWidth="3" strokeLinejoin="round" />
                <polygon points="-18,-11 6,-11 13,-5 13,5 6,11 -18,11" fill="#283345" />
                <g transform="translate(7 -6)">
                  <polygon points="-5,-3 6,-1 4,3 -5,2" fill="#080a0f" />
                  <polygon className="us-fang-eye" points="-3.5,-1.8 4.5,-0.5 3,1.8 -3.5,1" fill="#f59e0b" filter={`url(#${uid}-famber)`} />
                  <circle cx="1.5" cy="0" r="0.9" fill="#fef08a" />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'crater') {
    return (
      <g transform={`scale(${single ? 0.33 : 0.78})`}>
        <svg x="-140" y="-190" width="580" height="380" viewBox="0 0 580 380" overflow="visible">
          <g transform="translate(140 190)">
            <g stroke="#080a0f" strokeWidth="3" strokeLinejoin="round">
              <rect x="-32" y="-54" width="54" height="14" rx="2" fill="#181f2a" />
              <rect x="-32" y="40" width="54" height="14" rx="2" fill="#181f2a" />
              <rect x="-60" y="-28" width="16" height="56" rx="2" fill="#151b24" />
            </g>
            <polygon points="-48,-42 36,-42 54,-24 54,24 36,42 -48,42" fill="#222b3a" stroke="#080a0f" strokeWidth="3.6" strokeLinejoin="round" />
            <polygon points="-40,-34 30,-34 44,-18 44,18 30,34 -40,34" fill="#2c3749" stroke="#11161f" strokeWidth="1.8" />
            <g stroke="#080a0f" strokeWidth="1.6">
              <polygon points="28,-38 42,-24 36,-18 22,-32" fill="#f97316" />
              <polygon points="28,38 42,24 36,18 22,32" fill="#f97316" />
              <rect x="-45" y="-36" width="6" height="18" fill="#f97316" />
              <rect x="-45" y="18" width="6" height="18" fill="#f97316" />
            </g>
            <g fill="#0f141c" stroke="#080a0f" strokeWidth="1.5">
              <rect x="-56" y="-20" width="8" height="10" rx="1" />
              <rect x="-56" y="-5" width="8" height="10" rx="1" />
              <rect x="-56" y="10" width="8" height="10" rx="1" />
            </g>
            <g transform="translate(6 0)">
              <circle cx="0" cy="0" r="34" fill="#111620" stroke="#080a0f" strokeWidth="3.2" />
              <g className="us-crater-drum">
                <circle cx="0" cy="0" r="30" fill="#1e2634" stroke="#080a0f" strokeWidth="2.4" />
                <circle cx="0" cy="0" r="7" fill="#334155" stroke="#080a0f" strokeWidth="2.2" />
                <circle cx="0" cy="0" r="2.5" fill="#f97316" />
                {[0, 120, 240].map((deg) => (
                  <g key={deg} transform={`rotate(${deg}) translate(17 0)`}>
                    <circle cx="0" cy="0" r="10.5" fill="#2f3b4f" stroke="#080a0f" strokeWidth="2.6" />
                    <circle cx="0" cy="0" r="8" fill="none" stroke="#f97316" strokeWidth="2" />
                    <circle cx="0" cy="0" r="5.5" fill="#06080c" />
                  </g>
                ))}
              </g>
              <circle className="us-crater-flash" cx="17" cy="0" r="12" fill="#fbbf24" />
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'stormtroopers') {
    const figures = single
      ? [{ x: 0, y: 0, rot: 90, grip: -32, delay: '0s', dir: 1, hand: 1 }]
      : [
          { x: 0, y: -34, rot: -6, grip: -32, delay: '0s', dir: 1, hand: 1 },
          { x: 32.3, y: -10.5, rot: 81, grip: 38, delay: '-0.7s', dir: -1, hand: -1 },
          { x: 20, y: 27.5, rot: 133, grip: -46, delay: '-1.4s', dir: 1, hand: 1 },
          { x: -20, y: 27.5, rot: 224, grip: 28, delay: '-0.3s', dir: -1, hand: -1 },
          { x: -32.3, y: -10.5, rot: 281, grip: -24, delay: '-1.1s', dir: 1, hand: 1 },
        ];
    return (
      <g transform={`scale(${single ? 0.95 : 0.92})`}>
        <svg x="-78" y="-78" width="156" height="156" viewBox="-78 -78 156 156" overflow="visible">
          {figures.map((f, idx) => (
            <g
              key={idx}
              transform={`translate(${f.x} ${f.y}) rotate(${f.rot})`}
              style={{ '--sd': f.delay, '--dir': f.dir } as React.CSSProperties}
            >
              <polygon points="-17,-7 -11,-13 11,-13 17,-7 15,10 9,14 -9,14 -15,10" fill="#06070a" opacity="0.45" transform="translate(0 3)" />
              <g className="us-storm-leg-l">
                <polygon points="-11,-6 -4.5,-6 -3.5,8 -12,8" fill="#14171f" stroke="#050608" strokeWidth="1.6" strokeLinejoin="miter" />
                <polygon points="-10.2,-5.2 -5.3,-5.2 -4.8,-1.5 -10.7,-1.5" fill="#e84b1a" />
              </g>
              <g className="us-storm-leg-r">
                <polygon points="4.5,-6 11,-6 12,8 3.5,8" fill="#14171f" stroke="#050608" strokeWidth="1.6" strokeLinejoin="miter" />
                <polygon points="5.3,-5.2 10.2,-5.2 10.7,-1.5 4.8,-1.5" fill="#e84b1a" />
              </g>
              <g className="us-storm-breath">
                <g transform={`rotate(${f.grip})`}>
                  <g className="us-storm-axe">
                    <g transform={f.dir < 0 ? 'scale(-1 1)' : undefined}>
                      <path
                        className="us-storm-slash"
                        d="M -28 -16 L -12 -34 L 14 -34 L 30 -12 L 20 -5 L 9 -21 L -8 -21 L -18 -8 Z"
                        fill="#ff5722"
                      />
                    </g>
                    <polygon points="-2.3,-35 2.3,-35 2.6,8 -2.6,8" fill="#3f4756" stroke="#050608" strokeWidth="1.7" strokeLinejoin="miter" />
                    <polygon points="-3.5,-26 3.5,-26 3.5,-13 -3.5,-13" fill="#222731" stroke="#050608" strokeWidth="1.4" />
                    <polygon points="-1.3,-24.5 1.3,-24.5 1.3,-14.5 -1.3,-14.5" fill="#ff5722" />
                    <polygon points="-4,5.5 4,5.5 3,9.5 -3,9.5" fill="#e84b1a" stroke="#050608" strokeWidth="1.3" />
                    <polygon points="-15,-34 -7,-41 7,-41 15,-34 11,-24 4,-27 -4,-27 -11,-24" fill="#8e99ad" stroke="#050608" strokeWidth="1.9" strokeLinejoin="miter" />
                    <polyline points="-15,-34 -7,-41 7,-41 15,-34" fill="none" stroke="#ff6b3d" strokeWidth="2.2" strokeLinejoin="miter" />
                    <polygon
                      points={`${f.hand * 1.6 - 3.6},-14 ${f.hand * 1.6 + 3.6},-14 ${f.hand * 1.6 + 3.2},-8 ${f.hand * 1.6 - 3.2},-8`}
                      fill="#242934"
                      stroke="#050608"
                      strokeWidth="1.5"
                    />
                    <polygon
                      points={`${-f.hand * 1.6 - 3.6},-5.5 ${-f.hand * 1.6 + 3.6},-5.5 ${-f.hand * 1.6 + 3.2},0.5 ${-f.hand * 1.6 - 3.2},0.5`}
                      fill="#242934"
                      stroke="#050608"
                      strokeWidth="1.5"
                    />
                  </g>
                </g>
                <polygon points="-14,-11 14,-11 17,-4 15,8 10,12 -10,12 -15,8 -17,-4" fill="#272c36" stroke="#050608" strokeWidth="2" strokeLinejoin="miter" />
                <polygon points="-6,-8 6,-8 7.5,7 -7.5,7" fill="#1b1f27" stroke="#050608" strokeWidth="1.4" />
                <polygon points="-13.5,-8 -8,-8 -6.5,7.5 -12,7.5" fill="#e84b1a" stroke="#050608" strokeWidth="1.1" />
                <polygon points="13.5,-8 8,-8 6.5,7.5 12,7.5" fill="#e84b1a" stroke="#050608" strokeWidth="1.1" />
                <polygon points="-3.5,2.5 3.5,2.5 2.5,6 -2.5,6" fill="#ff5722" stroke="#050608" strokeWidth="1" />
                <polygon points="-12,-10 -21,-6 -22,4 -16,9 -11.5,5" fill="#1e232c" stroke="#050608" strokeWidth="1.9" strokeLinejoin="miter" />
                <polygon points="-13.5,-8 -19,-5 -19.5,-1.5 -13,-4" fill="#e84b1a" />
                <polygon points="12,-10 21,-6 22,4 16,9 11.5,5" fill="#1e232c" stroke="#050608" strokeWidth="1.9" strokeLinejoin="miter" />
                <polygon points="13.5,-8 19,-5 19.5,-1.5 13,-4" fill="#e84b1a" />
                <polygon points="-5.5,-11.5 5.5,-11.5 9.5,-4.5 6.5,5.5 -6.5,5.5 -9.5,-4.5" fill="#1a1e26" stroke="#050608" strokeWidth="2" strokeLinejoin="miter" />
                <polygon points="-1.6,-3 1.6,-3 2,4.5 -2,4.5" fill="#e84b1a" />
                <polygon points="-7.5,-6 -3.8,-9.8 3.8,-9.8 7.5,-6 5.4,-3.8 -5.4,-3.8" fill="#ff2a1a" stroke="#050608" strokeWidth="1.2" strokeLinejoin="miter" />
              </g>
            </g>
          ))}
        </svg>
      </g>
    );
  }

  if (cardId === 'ram') {
    return (
      <g transform={`scale(${single ? 0.33 : 0.62})`}>
        <svg x="-150" y="-150" width="300" height="300" viewBox="-150 -150 300 300" overflow="visible">
          <g transform={single ? 'rotate(90)' : undefined}>
            <g className="us-ram-root">
              <g className="us-ram-hull">
                <g fill="#18202c" stroke="#0b0f17" strokeWidth="2">
                  <rect x="-56" y="-42" width="16" height="30" rx="4" />
                  <rect x="40" y="-42" width="16" height="30" rx="4" />
                  <rect x="-56" y="14" width="16" height="30" rx="4" />
                  <rect x="40" y="14" width="16" height="30" rx="4" />
                </g>
                <rect x="-44" y="-46" width="12" height="96" rx="3" fill="#273344" stroke="#111827" strokeWidth="1.5" />
                <rect x="32" y="-46" width="12" height="96" rx="3" fill="#273344" stroke="#111827" strokeWidth="1.5" />
                <g>
                  <rect x="-24" y="48" width="12" height="10" rx="2" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
                  <rect x="12" y="48" width="12" height="10" rx="2" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
                </g>
                <polygon points="-34,-50 34,-50 38,-36 38,44 30,52 -30,52 -38,44 -38,-36" fill="#475569" stroke="#1e293b" strokeWidth="2.5" />
                <polygon points="-28,-42 28,-42 31,-30 31,38 25,44 -25,44 -31,38 -31,-30" fill="#64748b" stroke="#334155" strokeWidth="1.5" />
                <polygon points="-34,-44 -22,-44 -26,-32 -36,-32" fill="#f97316" />
                <polygon points="34,-44 22,-44 26,-32 36,-32" fill="#f97316" />
                <rect x="-32" y="34" width="14" height="7" rx="1.5" fill="#ea580c" />
                <rect x="18" y="34" width="14" height="7" rx="1.5" fill="#ea580c" />
                <g>
                  <rect x="-24" y="-74" width="9" height="26" rx="2" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
                  <rect x="15" y="-74" width="9" height="26" rx="2" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
                </g>
                <g className="us-ram-plow">
                  <polygon points="-48,-76 48,-76 54,-66 -54,-66" fill="#334155" stroke="#0f172a" strokeWidth="2" />
                  <rect x="-48" y="-82" width="96" height="7" rx="2" fill="#f97316" stroke="#9a3412" strokeWidth="1.5" />
                  <rect x="-42" y="-84" width="84" height="3" rx="1" fill="#e2e8f0" />
                </g>
                <rect x="-22" y="-22" width="44" height="48" rx="8" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
                <rect x="-17" y="-16" width="34" height="36" rx="5" fill="#0f172a" />
                {[-8, 8].map((tx) => (
                  <g key={tx} transform={`translate(${tx} 2)`}>
                    <polygon points="-6,-5 6,-5 7,4 0,8 -7,4" fill="#334155" stroke="#64748b" strokeWidth="1" />
                    <polygon points="-5,-6 5,-6 4,-1 -4,-1" fill="#94a3b8" />
                    <rect x="-4" y="-4" width="8" height="2.2" rx="1" fill="#f97316" />
                  </g>
                ))}
              </g>
              <g className="us-ram-frags" opacity="0">
                {[
                  { x: -24, y: -48, r: -8, c: '#334155', pts: '-18,-5 18,-5 22,5 -22,5' },
                  { x: 24, y: -48, r: 9, c: '#f97316', pts: '-18,-5 18,-5 22,5 -22,5' },
                  { x: -24, y: -22, r: -7, c: '#475569', pts: '-12,-14 10,-12 12,14 -14,12' },
                  { x: 24, y: -22, r: 8, c: '#64748b', pts: '-12,-14 10,-12 12,14 -14,12' },
                  { x: -26, y: 12, r: 8, c: '#18202c', pts: '-10,-15 8,-15 8,15 -10,15' },
                  { x: 26, y: 12, r: -9, c: '#18202c', pts: '-8,-15 10,-15 10,15 -8,15' },
                  { x: -14, y: 34, r: -6, c: '#ea580c', pts: '-12,-8 10,-10 12,8 -10,10' },
                  { x: 14, y: 34, r: 7, c: '#475569', pts: '-12,-8 10,-10 12,8 -10,10' },
                ].map((f, i) => (
                  <polygon
                    key={i}
                    points={f.pts}
                    fill={f.c}
                    stroke="#0b0f17"
                    strokeWidth="1.4"
                    transform={`translate(${f.x} ${f.y - 20}) rotate(${f.r * 8})`}
                  />
                ))}
              </g>
              <g className="us-ram-troopers" opacity="0">
                {[-14, 14].map((tx) => (
                  <g key={tx} transform={`translate(${tx} -16)`}>
                    <polygon points="-6,-5 6,-5 7,4 0,8 -7,4" fill="#334155" stroke="#64748b" strokeWidth="1" />
                    <polygon points="-5,-6 5,-6 4,-1 -4,-1" fill="#94a3b8" />
                    <rect x="-4" y="-4" width="8" height="2.2" rx="1" fill="#f97316" />
                  </g>
                ))}
              </g>
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'shards') {
    const list = single
      ? [{ x: 100, y: 100, s: 1, cls: 'us-shard-a' }]
      : [
          { x: 52, y: 74, s: 0.95, cls: 'us-shard-a' },
          { x: 114, y: 58, s: 0.84, cls: 'us-shard-b' },
          { x: 138, y: 118, s: 1.12, cls: 'us-shard-c' },
        ];
    return (
      <g transform="scale(0.62)">
        <svg x="-100" y="-100" width="200" height="200" viewBox="0 0 200 200" overflow="visible">
          <defs>
            <radialGradient id={`${uid}-shardglow`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0d1624" stopOpacity="0" />
            </radialGradient>
            <g id={`${uid}-pureshard`}>
              <circle cx="0" cy="0" r="34" fill={`url(#${uid}-shardglow)`} />
              <polygon points="0,-34 -14,-12 -16,8 0,34 -5,2" fill="#3b82b6" />
              <polygon points="-14,-12 -6,-2 -16,8" fill="#1e4e79" />
              <polygon points="0,-34 -5,2 0,34 8,4 6,-8" fill="#e0f2fe" />
              <polygon points="0,-34 14,-14 9,-4 6,-8" fill="#7dd3fc" />
              <polygon points="6,-8 9,-4 15,6 0,34 8,4" fill="#5bb5e8" />
              <polygon points="0,-34 14,-14 9,-4 15,6 0,34 -16,8 -14,-12" fill="none" stroke="#bae6fd" strokeWidth="1.2" strokeLinejoin="round" opacity="0.85" />
              <circle cx="4" cy="-3" r="2.2" fill="#ffffff" opacity="0.9" />
            </g>
          </defs>
          {!single && <ellipse cx="92" cy="144" rx="46" ry="38" fill={`url(#${uid}-shardglow)`} />}
          {!single && <ellipse className="us-shard-ring" cx="92" cy="168" rx="54" ry="18" fill="#0ea5e9" fillOpacity="0.08" stroke="#2998d8" strokeWidth="4" />}
          {list.map((sh, i) => (
            <g key={i} transform={`translate(${sh.x}, ${sh.y}) scale(${sh.s})`}>
              <g className={sh.cls}>
                <use href={`#${uid}-pureshard`} />
              </g>
            </g>
          ))}
        </svg>
      </g>
    );
  }

  if (cardId === 'flak') {
    return (
      <g transform="scale(0.55)">
        <svg x="-140" y="-100" width="280" height="200" viewBox="0 0 280 200" overflow="visible">
          <defs>
            <linearGradient id={`${uid}-bombbody`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <radialGradient id={`${uid}-airburstglow`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#67e8f9" />
              <stop offset="75%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#12161f" stopOpacity="0" />
            </radialGradient>
            <filter id={`${uid}-glowK`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <g id={`${uid}-microbomb`}>
              <polygon points="-14,-3 -26,0 -14,3" fill="#38bdf8" filter={`url(#${uid}-glowK)`} />
              <polygon points="-14,-7 -7,-4 -12,0" fill="#f97316" stroke="#0b0f17" strokeWidth="2" />
              <polygon points="-14,7 -7,4 -12,0" fill="#f97316" stroke="#0b0f17" strokeWidth="2" />
              <polygon points="-12,-4 6,-4 15,0 6,4 -12,4" fill={`url(#${uid}-bombbody)`} stroke="#0b0f17" strokeWidth="2.6" strokeLinejoin="round" />
              <rect x="1" y="-3.5" width="4" height="7" fill="#f97316" />
              <circle cx="11" cy="0" r="1.8" fill="#38bdf8" filter={`url(#${uid}-glowK)`} />
            </g>
            <g id={`${uid}-shrapneldart`}>
              <line x1="-14" y1="0" x2="0" y2="0" stroke="#38bdf8" strokeWidth="2" opacity="0.75" />
              <polygon points="-4,-3 12,0 -4,3 -1,0" fill="#ffffff" stroke="#0b0f17" strokeWidth="1.5" strokeLinejoin="round" filter={`url(#${uid}-glowK)`} />
            </g>
          </defs>
          <g transform="translate(-80, 0)">
            <g className="us-flak-reticle">
              <circle cx="180" cy="100" r="74" fill="#38bdf8" fillOpacity="0.06" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="10 7" />
              <circle cx="180" cy="100" r="48" fill="none" stroke="#f97316" strokeWidth="1.5" strokeDasharray="5 6" opacity="0.7" />
            </g>
            <circle className="us-flak-wave" cx="180" cy="100" r="76" fill="none" stroke="#38bdf8" strokeWidth="5" opacity="0" filter={`url(#${uid}-glowK)`} />
            <circle className="us-flak-flash" cx="180" cy="100" r="44" fill={`url(#${uid}-airburstglow)`} opacity="0" />
            <g className="us-flak-shrapnel" opacity="0">
              {Array.from({ length: 12 }).map((_, i) => (
                <g key={i} transform={`translate(180,100) rotate(${i * 30}) translate(58,0)`}>
                  <use href={`#${uid}-shrapneldart`} />
                </g>
              ))}
            </g>
            <g className="us-flak-cluster">
              <g transform="translate(194, 100)"><use href={`#${uid}-microbomb`} /></g>
              <g transform="translate(178, 84) rotate(-6)"><use href={`#${uid}-microbomb`} /></g>
              <g transform="translate(178, 116) rotate(6)"><use href={`#${uid}-microbomb`} /></g>
              <g transform="translate(162, 92) rotate(-3)"><use href={`#${uid}-microbomb`} /></g>
              <g transform="translate(162, 108) rotate(3)"><use href={`#${uid}-microbomb`} /></g>
            </g>
          </g>
        </svg>
      </g>
    );
  }

  if (cardId === 'icebreaker') {
    return (
      <g transform={`scale(${single ? 0.33 : 0.8})`}>
        <svg x="-320" y="-180" width="640" height="360" viewBox="0 0 640 360" overflow="visible">
          <defs>
            <radialGradient id={`${uid}-cryoaura`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g transform="translate(320 180)">
            <g className="us-cryo-root">
              <g className="us-cryo-foot-left">
                <rect x="-24" y="-58" width="42" height="22" rx="4" fill="#1e293b" stroke="#090d16" strokeWidth="4.5" />
                <rect x="-14" y="-54" width="24" height="14" rx="2" fill="#334155" />
              </g>
              <g className="us-cryo-foot-right">
                <rect x="-24" y="36" width="42" height="22" rx="4" fill="#1e293b" stroke="#090d16" strokeWidth="4.5" />
                <rect x="-14" y="40" width="24" height="14" rx="2" fill="#334155" />
              </g>
              <g className="us-cryo-torso">
                <polygon points="-36,-44 18,-48 40,-24 40,24 18,48 -36,44 -48,22 -48,-22" fill="#263142" stroke="#090d16" strokeWidth="5" strokeLinejoin="round" />
                <polygon points="-26,-32 14,-35 28,-18 28,18 14,35 -26,32 -34,16 -34,-16" fill="#334155" stroke="#090d16" strokeWidth="3" strokeLinejoin="round" />
                <polygon points="24,-22 44,-14 44,14 24,22" fill="#1e293b" stroke="#090d16" strokeWidth="4" strokeLinejoin="round" />
                <polygon points="32,-12 42,-8 42,8 32,12" fill="#38bdf8" />
                <g className="us-cryo-shield-left">
                  <polygon points="-24,-46 28,-56 54,-38 36,-26 -18,-30" fill="#38bdf8" stroke="#090d16" strokeWidth="4.5" strokeLinejoin="round" />
                  <polygon points="-14,-42 24,-49 42,-37 28,-30 -10,-33" fill="#7dd3fc" />
                  <polygon points="10,-46 24,-49 42,-37 28,-34" fill="#e0f2fe" opacity="0.85" />
                  <rect x="-12" y="-44" width="16" height="10" rx="2" fill="#1e293b" stroke="#090d16" strokeWidth="3" />
                </g>
                <g className="us-cryo-shield-right">
                  <polygon points="-24,46 28,56 54,38 36,26 -18,30" fill="#38bdf8" stroke="#090d16" strokeWidth="4.5" strokeLinejoin="round" />
                  <polygon points="-14,42 24,49 42,37 28,30 -10,33" fill="#7dd3fc" />
                  <polygon points="10,46 24,49 42,37 28,34" fill="#e0f2fe" opacity="0.85" />
                  <rect x="-12" y="34" width="16" height="10" rx="2" fill="#1e293b" stroke="#090d16" strokeWidth="3" />
                </g>
                <g transform="translate(-26 0)">
                  <circle className="us-cryo-aura" r="24" fill={`url(#${uid}-cryoaura)`} />
                  <polygon points="-18,-14 0,-22 18,-14 18,14 0,22 -18,14" fill="#0f172a" stroke="#090d16" strokeWidth="4" strokeLinejoin="round" />
                  <polygon points="-11,-8 0,-14 11,-8 11,8 0,14 -11,8" fill="#0284c7" stroke="#38bdf8" strokeWidth="2" />
                  <circle className="us-cryo-core" r="7" fill="#e0f2fe" />
                </g>
              </g>
              <polygon className="us-cryo-spark" opacity="0" points="46,-28 66,-14 54,0 66,14 46,28 52,0" fill="#bae6fd" stroke="#38bdf8" strokeWidth="2" />
            </g>
          </g>
        </svg>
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