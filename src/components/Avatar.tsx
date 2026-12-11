import React from 'react';

export interface AvatarConfig {
  shape: 'hex' | 'diamond' | 'circle' | 'shield';
  color: string;
  emblem: 'bolt' | 'blade' | 'star' | 'cross' | 'wave' | 'none';
}

export const AVATAR_COLORS = ['#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#34d399', '#fb7185', '#e879f9', '#f97316'];
export const AVATAR_SHAPES: AvatarConfig['shape'][] = ['hex', 'diamond', 'circle', 'shield'];
export const AVATAR_EMBLEMS: AvatarConfig['emblem'][] = ['bolt', 'blade', 'star', 'cross', 'wave', 'none'];

export const DEFAULT_AVATAR: AvatarConfig = { shape: 'hex', color: '#38bdf8', emblem: 'bolt' };

export function parseAvatar(raw: string | undefined): AvatarConfig {
  if (!raw) return DEFAULT_AVATAR;
  try {
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      shape: AVATAR_SHAPES.includes(parsed.shape as AvatarConfig['shape']) ? (parsed.shape as AvatarConfig['shape']) : DEFAULT_AVATAR.shape,
      color: typeof parsed.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.color) ? parsed.color : DEFAULT_AVATAR.color,
      emblem: AVATAR_EMBLEMS.includes(parsed.emblem as AvatarConfig['emblem'])
        ? (parsed.emblem as AvatarConfig['emblem'])
        : DEFAULT_AVATAR.emblem,
    };
  } catch {
    return DEFAULT_AVATAR;
  }
}

export function serializeAvatar(config: AvatarConfig): string {
  return JSON.stringify(config);
}

function shapePoints(shape: AvatarConfig['shape']): string {
  switch (shape) {
    case 'diamond':
      return '32,4 58,32 32,60 6,32';
    case 'circle':
      return '32,6 56,19 56,45 32,58 8,45 8,19';
    case 'shield':
      return '32,5 56,15 53,42 32,60 11,42 8,15';
    case 'hex':
    default:
      return '32,4 56,18 56,46 32,60 8,46 8,18';
  }
}

function emblemPath(emblem: AvatarConfig['emblem']): React.ReactNode {
  switch (emblem) {
    case 'blade':
      return <polygon points="32,14 38,22 34,44 30,44 26,22" fill="#ffffff" opacity="0.92" />;
    case 'star':
      return <polygon points="32,14 37,27 51,27 40,35 44,49 32,40 20,49 24,35 13,27 27,27" fill="#ffffff" opacity="0.92" />;
    case 'cross':
      return (
        <g fill="#ffffff" opacity="0.92">
          <rect x="29" y="16" width="6" height="32" rx="2" />
          <rect x="19" y="26" width="26" height="6" rx="2" />
        </g>
      );
    case 'wave':
      return (
        <path
          d="M14 34 Q22 24 32 34 T50 34"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.92"
        />
      );
    case 'bolt':
      return <polygon points="35,13 24,34 31,34 28,51 41,29 34,29" fill="#ffffff" opacity="0.95" />;
    case 'none':
    default:
      return null;
  }
}

interface AvatarProps {
  value: string | undefined;
  className?: string;
  size?: number;
}

export const Avatar: React.FC<AvatarProps> = ({ value, className = 'w-9 h-9', size }) => {
  const config = parseAvatar(value);
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      width={size}
      height={size}
      aria-hidden="true"
      style={{ filter: `drop-shadow(0 0 6px ${config.color}55)` }}
    >
      <polygon points={shapePoints(config.shape)} fill="#0b1220" stroke={config.color} strokeWidth="3" />
      <polygon points={shapePoints(config.shape)} fill={config.color} opacity="0.16" transform="scale(0.86) translate(5 5)" />
      {emblemPath(config.emblem)}
    </svg>
  );
};

interface AvatarPickerProps {
  value: AvatarConfig;
  onChange: (config: AvatarConfig) => void;
}

export const AvatarPicker: React.FC<AvatarPickerProps> = ({ value, onChange }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center gap-1.5">
      {AVATAR_SHAPES.map((shape) => (
        <button
          key={shape}
          type="button"
          onClick={() => onChange({ ...value, shape })}
          className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
            value.shape === shape ? 'border-cyan-400/70 bg-cyan-400/20 text-cyan-100' : 'border-slate-700 text-slate-400'
          }`}
        >
          {shape === 'hex' ? 'Гекс' : shape === 'diamond' ? 'Ромб' : shape === 'circle' ? 'Круг' : 'Щит'}
        </button>
      ))}
    </div>
    <div className="flex items-center gap-1.5">
      {AVATAR_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onChange({ ...value, color })}
          aria-label={`Цвет ${color}`}
          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
            value.color === color ? 'border-white' : 'border-transparent'
          }`}
          style={{ background: color }}
        />
      ))}
    </div>
    <div className="flex items-center gap-1.5 flex-wrap">
      {AVATAR_EMBLEMS.map((emblem) => (
        <button
          key={emblem}
          type="button"
          onClick={() => onChange({ ...value, emblem })}
          className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
            value.emblem === emblem ? 'border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-100' : 'border-slate-700 text-slate-400'
          }`}
        >
          {emblem === 'bolt' ? 'Молния' : emblem === 'blade' ? 'Клинок' : emblem === 'star' ? 'Звезда' : emblem === 'cross' ? 'Крест' : emblem === 'wave' ? 'Волна' : 'Пусто'}
        </button>
      ))}
    </div>
  </div>
);
