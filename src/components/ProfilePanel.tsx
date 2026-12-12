import React, { useMemo } from 'react';
import { CARDS, CARD_ORDER } from '../game/constants';
import { getTowerLevelForTrophies } from '../game/progression';
import type { CardId, ProfileState } from '../game/types';
import type { GraphicsQuality } from '../game/quality';
import type { ArenaApi } from '../net/api';
import { CardArt } from './CardArt';

interface ProfilePanelProps {
  api: ArenaApi | null;
  account: { nick: string; tag: string } | null;
  profile: ProfileState;
  deck: CardId[];
  quality: GraphicsQuality;
  onQualityChange: (quality: GraphicsQuality) => void;
  onLogout: () => void;
  onRequireAuth: () => void;
}

export const ProfilePanel: React.FC<ProfilePanelProps> = ({
  api,
  account,
  profile,
  deck,
  quality,
  onQualityChange,
  onLogout,
  onRequireAuth,
}) => {
  const total = profile.wins + profile.losses + profile.draws;
  const winrate = total > 0 ? Math.round((profile.wins / total) * 100) : 0;

  const favorite = useMemo(() => {
    let bestId: CardId = CARD_ORDER[0];
    let bestLevel = -1;
    let bestCopies = -1;
    for (const id of CARD_ORDER) {
      const card = profile.cards[id];
      if (!card) continue;
      if (card.level > bestLevel || (card.level === bestLevel && card.copies > bestCopies)) {
        bestId = id;
        bestLevel = card.level;
        bestCopies = card.copies;
      }
    }
    return { id: bestId, level: bestLevel, copies: bestCopies };
  }, [profile.cards]);

  const qualityBlock = (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
      <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Графика</div>
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            ['low', 'Низкая'],
            ['medium', 'Средняя'],
            ['high', 'Высокая'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onQualityChange(value)}
            className={`py-2 rounded-lg text-[11px] font-black uppercase border transition-colors cursor-pointer ${
              quality === value
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-slate-500">
        Низкая отключает следы снарядов, лучи и большую часть частиц — помогает при фризах в онлайне.
      </p>
    </div>
  );

  if (!api || !account) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/70 p-5 text-center">
        <div className="text-3xl mb-2">👤</div>
        <h3 className="text-lg font-black text-white">Профиль</h3>
        <p className="text-xs text-slate-400 mt-1">Войдите, чтобы видеть статистику и сохранять прогресс.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-3 px-4 py-2 rounded-xl bg-cyan-400 text-slate-950 text-sm font-black uppercase cursor-pointer"
        >
          Войти
        </button>
      </div>
      {qualityBlock}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
      <div className="rounded-2xl border border-cyan-400/30 bg-[#071022]/90 p-4 md:col-span-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xl font-black text-white truncate">{account.nick}</div>
            <div className="text-[11px] font-bold text-cyan-300/80">#{account.tag}</div>
            <div className="mt-1 text-[11px] text-slate-400">
              Уровень башен: <span className="text-amber-200 font-black">{getTowerLevelForTrophies(profile.trophies)}</span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl font-black text-amber-200 tabular-nums">🏆 {profile.trophies}</div>
            <div className="text-[10px] text-slate-400">рекорд {profile.bestTrophies}</div>
            <div className="mt-1 text-[11px] font-black text-amber-300 tabular-nums">🪙 {profile.coins}</div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          <Stat label="Победы" value={profile.wins} tone="text-emerald-300" />
          <Stat label="Пораж." value={profile.losses} tone="text-rose-300" />
          <Stat label="Ничьи" value={profile.draws} tone="text-slate-300" />
          <Stat label="Винрейт" value={`${winrate}%`} tone="text-amber-200" />
        </div>
        <div className="mt-2 h-2 rounded-full bg-slate-950 border border-slate-700 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-300" style={{ width: `${winrate}%` }} />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Любимая карта</div>
        <div className="flex items-center gap-3">
          <div
            className="w-14 h-14 rounded-xl border border-white/15 bg-slate-950 flex items-center justify-center shrink-0"
            style={{ backgroundImage: `radial-gradient(circle at 50% 48%, ${CARDS[favorite.id].accent}33, #020617 75%)` }}
          >
            <CardArt cardId={favorite.id} team="blue" className="w-12 h-12" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black text-slate-100">{CARDS[favorite.id].name}</div>
            <div className="text-[10.5px] text-slate-400">
              Ур. {favorite.level} · {favorite.copies} копий · {CARDS[favorite.id].subtitle}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Текущая колода</div>
        <div className="grid grid-cols-4 gap-1.5">
          {deck.map((id, index) => (
            <div key={`${id}-${index}`} className="relative aspect-[3/4] rounded-lg border border-cyan-500/40 bg-cyan-950/20 flex flex-col items-center justify-center p-1">
              <CardArt cardId={id} team="blue" className="w-9 h-9" />
              <span className="text-[8px] font-bold text-slate-200 truncate w-full text-center">{CARDS[id].name}</span>
            </div>
          ))}
        </div>
      </div>

      {qualityBlock}

      <button
        type="button"
        onClick={onLogout}
        className="w-full py-2.5 rounded-xl border border-rose-500/45 bg-rose-950/25 hover:bg-rose-950/45 text-rose-200 text-xs font-black uppercase tracking-wide cursor-pointer md:col-span-2 md:mx-auto md:max-w-sm"
      >
        Выйти из аккаунта
      </button>
    </div>
  );
};

const Stat: React.FC<{ label: string; value: number | string; tone: string }> = ({ label, value, tone }) => (
  <div className="rounded-lg border border-slate-700/70 bg-slate-950/70 px-1 py-1.5">
    <div className={`text-sm font-black tabular-nums ${tone}`}>{value}</div>
    <div className="text-[8.5px] uppercase tracking-wide text-slate-500">{label}</div>
  </div>
);
