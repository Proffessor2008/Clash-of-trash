import React, { useEffect, useRef, useState } from 'react';
import { UnitRig } from './UnitRig';
import { ARENA_H, ARENA_W } from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { ArenaRenderer } from '../game/renderer';
import type { CardId, Team } from '../game/types';

type RigState = 'idle' | 'move' | 'attack';

interface BodySnap {
  id: number;
  cardId: CardId;
  team: Team;
  state: RigState;
  size: number;
  stealthed: boolean;
  hp: number;
  maxHp: number;
  medic: boolean;
}

interface SpellSnap {
  key: string;
  cardId: CardId;
  state: RigState;
  size: number;
}

interface FieldRigsProps {
  engineRef: React.RefObject<GameEngine | null>;
  rendererRef: React.RefObject<ArenaRenderer | null>;
  width: number;
  height: number;
}

/** Spell rigs fly at a fixed on-field scale: meteor ~ 100, flak cluster ~ 120 arena units. */
const SPELL_SIZE: Partial<Record<CardId, number>> = { orb: 104, flak: 124, log: 104 };
const FIELD_SIZE_BOOST: Partial<Record<CardId, number>> = { swarm: 1.55, wasps: 1.6, shards: 1.35, imp: 1.2 };

/**
 * Live SVG layer for troop and spell rigs: the deck preview and the battlefield
 * share the same rig markup and the same CSS state animations.
 */
export const FieldRigs: React.FC<FieldRigsProps> = ({ engineRef, rendererRef, width, height }) => {
  const [bodies, setBodies] = useState<BodySnap[]>([]);
  const [spells, setSpells] = useState<SpellSnap[]>([]);
  const bodyRefs = useRef(new Map<number, HTMLDivElement>());
  const barRefs = useRef(new Map<number, HTMLDivElement>());
  const barFillRefs = useRef(new Map<number, HTMLDivElement>());
  const beamRefs = useRef(new Map<number, HTMLDivElement>());
  const spellRefs = useRef(new Map<string, HTMLDivElement>());
  const angles = useRef(new Map<number, number>());
  // Persist the last rendered signature across effect re-runs (canvas resize /
  // match start). A local variable would reset to '' and skip the empty update,
  // leaving the menu showcase rigs on the battlefield until the first card.
  const bodySignatureRef = useRef('');
  const spellSignatureRef = useRef('');
  const impacts = useRef(new Map<number, { cardId: CardId; x: number; y: number; angle: number; until: number }>());
  const seenProjectiles = useRef(new Map<number, { cardId: CardId; x: number; y: number; angle: number; tx: number; ty: number }>());

  useEffect(() => {
    let rafId = 0;
    let lastSnapshot = 0;

    const frame = (now: number) => {
      const engine = engineRef.current;
      const renderer = rendererRef.current;
      if (engine && renderer) {
        const units = engine.units;
        const sx = width / ARENA_W;
        const sy = height / ARENA_H;

        if (now - lastSnapshot > 110) {
          lastSnapshot = now;
          const next: BodySnap[] = [];
          for (const u of units) {
            if (u.deployTimer > 0) continue;
            const moving = Math.hypot(u.vx, u.vy) > 6;
            const state: RigState = u.attackAnim > 0.05 ? 'attack' : moving ? 'move' : 'idle';
            next.push({
              id: u.id,
              cardId: u.cardId,
              team: u.team,
              state,
              size: renderer.spriteSizeFor(u),
              stealthed: u.stealthed,
              hp: u.hp,
              maxHp: u.maxHp,
              medic: u.cardId === 'medic',
            });
          }
          const sig = next
            .map((b) => `${b.id}:${b.cardId}:${b.team}:${b.state}:${b.size.toFixed(1)}:${b.stealthed ? 1 : 0}`)
            .join('|');
          if (sig !== bodySignatureRef.current) {
            bodySignatureRef.current = sig;
            setBodies(next);
          }

          // Spell rigs: fly with the projectile, then play the attack pose at the impact point.
          const liveIds = new Set<number>();
          const spellList: SpellSnap[] = [];
          for (const p of engine.projectiles) {
            const size = SPELL_SIZE[p.kind as CardId] ?? 0;
            if (!size) continue;
            liveIds.add(p.id);
            seenProjectiles.current.set(p.id, { cardId: p.kind as CardId, x: p.x, y: p.y, angle: p.angle, tx: p.targetX, ty: p.targetY });
            spellList.push({ key: `p-${p.id}`, cardId: p.kind as CardId, state: p.kind === 'log' ? 'move' : 'idle', size });
          }
          for (const [id, meta] of seenProjectiles.current) {
            if (liveIds.has(id)) continue;
            seenProjectiles.current.delete(id);
            impacts.current.set(id, { cardId: meta.cardId, x: meta.tx, y: meta.ty, angle: meta.angle, until: now + 850 });
          }
          impacts.current.forEach((v, k) => {
            if (v.until <= now) impacts.current.delete(k);
            else spellList.push({ key: `fx-${k}`, cardId: v.cardId, state: 'attack', size: SPELL_SIZE[v.cardId] ?? 0 });
          });
          const spellSig = spellList.map((s) => s.key).join('|');
          if (spellSig !== spellSignatureRef.current) {
            spellSignatureRef.current = spellSig;
            setSpells(spellList);
          }
        }

        for (const u of units) {
          const el = bodyRefs.current.get(u.id);
          if (el) {
            const size = renderer.spriteSizeFor(u) * (FIELD_SIZE_BOOST[u.cardId] ?? 1);
            const target = u.isBuilding && u.cardId !== 'crossbow' && u.cardId !== 'inferno' && u.cardId !== 'fang' ? 0 : u.angle;
            let cur = angles.current.get(u.id) ?? target;
            let diff = target - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            cur += diff * 0.22;
            angles.current.set(u.id, cur);
            const px = u.x * sx;
            const py = (u.y - size * 0.05) * sy;
            const w = size * sx;
            const h = size * sy;
            el.style.width = `${w}px`;
            el.style.height = `${h}px`;
            el.style.transform = `translate(${px - w / 2}px, ${py - h * 0.55}px) rotate(${cur}rad)`;
            el.style.opacity = u.stealthed ? '0.34' : '1';
            el.style.filter = u.stealthed
              ? 'saturate(0.45) brightness(1.06)'
              : u.hitFlash > 0.12
                ? `brightness(${1 + Math.min(0.55, u.hitFlash * 0.6)})`
                : 'none';
          }
          const bar = barRefs.current.get(u.id);
          if (bar) {
            const size = renderer.spriteSizeFor(u) * (FIELD_SIZE_BOOST[u.cardId] ?? 1);
            const bw = Math.max(16, size * sx * 0.42);
            const lift = u.radius * sy + (u.isBuilding ? 24 : 12) * sy;
            bar.style.width = `${bw}px`;
            bar.style.transform = `translate(${u.x * sx - bw / 2}px, ${u.y * sy - lift}px)`;
            bar.style.opacity = u.stealthed ? '0' : '1';
            const fill = barFillRefs.current.get(u.id);
            if (fill) {
              const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
              fill.style.width = `${ratio * 100}%`;
              fill.style.background = u.team === 'blue' ? '#38bdf8' : '#fb7185';
            }
          }
          if (u.cardId === 'medic') {
            const beam = beamRefs.current.get(u.id);
            if (beam) {
              const radius = 100;
              let target: (typeof units)[number] | null = null;
              let best = 0;
              for (const ally of units) {
                if (ally.team !== u.team || ally === u || ally.hp <= 0 || ally.isBuilding) continue;
                if (ally.cardId === 'medic') continue;
                if (Math.hypot(ally.x - u.x, ally.y - u.y) > radius + ally.radius) continue;
                const missing = ally.maxHp - ally.hp;
                if (missing <= 0.5) continue;
                if (missing > best) {
                  best = missing;
                  target = ally;
                }
              }
              if (target) {
                const dx = (target.x - u.x) * sx;
                const dy = (target.y - u.y) * sy;
                const len = Math.hypot(dx, dy);
                beam.style.width = `${len}px`;
                beam.style.transform = `translate(${u.x * sx}px, ${u.y * sy - 2}px) rotate(${Math.atan2(dy, dx)}rad)`;
                beam.style.opacity = '0.9';
              } else {
                beam.style.opacity = '0';
              }
            }
          }
        }

        for (const p of engine.projectiles) {
          const el = spellRefs.current.get(`p-${p.id}`);
          const size = SPELL_SIZE[p.kind as CardId];
          if (!el || !size) continue;
          const w = size * sx;
          const h = size * sy;
          el.style.width = `${w}px`;
          el.style.height = `${h}px`;
          el.style.transform = `translate(${p.x * sx - w / 2}px, ${p.y * sy - h / 2}px) rotate(${p.angle}rad)`;
        }
        impacts.current.forEach((v, k) => {
          const el = spellRefs.current.get(`fx-${k}`);
          if (el) {
            const size = SPELL_SIZE[v.cardId] ?? 0;
            const w = size * sx;
            const h = size * sy;
            el.style.width = `${w}px`;
            el.style.height = `${h}px`;
            el.style.transform = `translate(${v.x * sx - w / 2}px, ${v.y * sy - h / 2}px) rotate(${v.angle}rad)`;
          }
        });
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [engineRef, rendererRef, width, height]);

  return (
    <div className="field-rigs pointer-events-none absolute inset-0 z-[3] overflow-hidden">
      {bodies.filter((b) => b.medic).map((b) => (
        <div
          key={`beam-${b.id}`}
          ref={(el) => {
            if (el) beamRefs.current.set(b.id, el);
            else beamRefs.current.delete(b.id);
          }}
          className="absolute left-0 top-0 h-[3px] rounded-full will-change-transform"
          style={{
            transformOrigin: '0 50%',
            opacity: 0,
            background: 'linear-gradient(90deg, rgba(52, 211, 153, 0.15), rgba(52, 211, 153, 0.95) 35%, #ffffff)',
            boxShadow: '0 0 10px rgba(52, 211, 153, 0.8)',
          }}
        />
      ))}
      {spells.map((s) => (
        <div
          key={s.key}
          ref={(el) => {
            if (el) spellRefs.current.set(s.key, el);
            else spellRefs.current.delete(s.key);
          }}
          data-spell={s.cardId}
          className="absolute left-0 top-0 will-change-transform"
        >
          <UnitRig cardId={s.cardId} state={s.state} mode="sprite" className="block h-full w-full" />
        </div>
      ))}
      {bodies.map((b) => (
        <div
          key={b.id}
          ref={(el) => {
            if (el) bodyRefs.current.set(b.id, el);
            else bodyRefs.current.delete(b.id);
          }}
          data-card={b.cardId}
          className="absolute left-0 top-0 will-change-transform"
          style={{ transformOrigin: '50% 55%' }}
        >
          <UnitRig cardId={b.cardId} team={b.team} state={b.state} mode="sprite" className="block h-full w-full" />
        </div>
      ))}
      {bodies.map((b) => (
        <div
          key={`bar-${b.id}`}
          ref={(el) => {
            if (el) barRefs.current.set(b.id, el);
            else barRefs.current.delete(b.id);
          }}
          className="absolute left-0 top-0 h-[3px] overflow-hidden rounded-full bg-slate-950/80 ring-1 ring-slate-900/60"
        >
          <div
            ref={(el) => {
              if (el) barFillRefs.current.set(b.id, el);
              else barFillRefs.current.delete(b.id);
            }}
            className="h-full"
            style={{ width: '100%' }}
          />
        </div>
      ))}
    </div>
  );
};

export default FieldRigs;
