import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArenasModal } from './components/ArenasModal';
import { UnitRig } from './components/UnitRig';
import { FieldRigs } from './components/FieldRigs';
import { DeckModal } from './components/DeckModal';
import { UnitShowcase } from './components/UnitShowcase';
import { Avatar } from './components/Avatar';
import { PlayFlow } from './components/PlayFlow';
import { ArenaSocket } from './net/socket';
import { clearStoredSession, loadStoredSession, storeSession } from './net/session';
import { loadQuality, saveQuality, type GraphicsQuality } from './game/quality';
import {
  getBattleMode,
  loadBattleMode,
  saveBattleMode,
  type BattleModeId,
} from './game/battleModes';
import type { TrainingOptions } from './game/matchRules';
import type { OnlineHandoff } from './components/OnlineModal';
import { FriendsPanel } from './components/FriendsPanel';
import { ShopPanel } from './components/ShopPanel';
import { ChestSlots } from './components/ChestSlots';
import { ChestArt } from './components/ChestArt';
import { CHEST_TIERS } from './game/chests';
import { getFriendlyMode, type FriendlyMode } from './game/friendlyModes';
import { ProfilePanel } from './components/ProfilePanel';
import { SettingsPanel } from './components/SettingsPanel';
import { BattleModeModal } from './components/BattleModeModal';
import { TrainingSetup } from './components/TrainingSetup';
import { PlayerTray } from './components/PlayerTray';
import { EmoteBubbleLayer, type EmoteBubbleData } from './components/EmoteBubble';
import { EmoteMuteButton, EmotePicker, EmoteTriggerButton } from './components/EmotePicker';
import {
  DEFAULT_EMOTE_DECK,
  EMOTE_BUBBLE_MS,
  EMOTE_COOLDOWN_MS,
  EMOTE_PHRASES,
  getEmoteDef,
  getEmoteItem,
  loadEmoteDeck,
  type EmoteKind,
} from './game/emotes';
import { ARENAS, getArenaForTrophies, getArenaProgress } from './game/arenas';
import { sound } from './game/audio';
import { ARENA_H, ARENA_W, CARDS, RIVER_Y } from './game/constants';
import { GameEngine } from './game/engine';
import { countUpgradableCards, getClaimableMilestones } from './game/progression';
import { ArenaRenderer } from './game/renderer';
import { initRigSprites } from './game/rigSprites';
import type { ChestDropWire, MatchEndWire, MatchState } from './game/net-protocol';
import { CARD_ORDER } from './game/constants';
import type { CardId, CardReward, Difficulty, GameMode, HudSnapshot, PreviewInput, ProfileState, Team } from './game/types';
import { ApiError, ArenaApi, type DeckWire, type SessionWire } from './net/api';
import { ONLINE_API_BASE, onlineSocketUrl } from './net/config';
import { extrapolateOnline, hudFromState, resultFromEnd, resultFromOver, syncEngineFromState } from './net/remoteMatch';

interface DragSession {
  pointerId: number;
  pointerType: string;
  team: Team;
  slot: number;
  startClientX: number;
  startClientY: number;
  clientX: number;
  clientY: number;
  moved: boolean;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

const CrownCores: React.FC<{ count: number; team: Team; size?: 'sm' | 'md' | 'lg' }> = ({
  count,
  team,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
  const lit =
    team === 'blue'
      ? 'fill-cyan-300 stroke-white drop-shadow-[0_0_6px_rgba(34,211,238,0.9)]'
      : 'fill-rose-400 stroke-white drop-shadow-[0_0_6px_rgba(251,113,133,0.9)]';

  return (
    <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`Разрушено башен: ${count}`}>
      {[0, 1, 2].map((idx) => (
        <svg key={idx} viewBox="0 0 24 24" className={dim}>
          <polygon
            points="12,2 21,12 12,22 3,12"
            strokeWidth="2"
            className={idx < count ? lit : 'fill-slate-800/90 stroke-slate-600/80'}
          />
        </svg>
      ))}
    </div>
  );
};

const GearIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

const SoundIcon: React.FC<{ muted: boolean; className?: string }> = ({ muted, className = 'w-4 h-4' }) =>
  muted ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );

// Bottom dock order is intentionally fixed: Магазин → Колоды → Бой → Друзья → Профиль.
// «Бой» sits in the middle as the primary action of the whole app.
const MENU_TABS = [
  { id: 'shop', label: 'Магазин', icon: '🎁', primary: false },
  { id: 'decks', label: 'Колоды', icon: '🃏', primary: false },
  { id: 'battle', label: 'Бой', icon: '⚔️', primary: true },
  { id: 'friends', label: 'Друзья', icon: '👥', primary: false },
  { id: 'profile', label: 'Профиль', icon: '👤', primary: false },
] as const;

type MenuTab = (typeof MENU_TABS)[number]['id'];

// Each tab uses the free width of the viewport instead of a single narrow column.
const MENU_PAGE_WIDTH: Record<MenuTab, string> = {
  battle: 'max-w-[540px] lg:max-w-[920px]',
  decks: 'max-w-[1180px]',
  shop: 'max-w-[760px] xl:max-w-[1040px]',
  friends: 'max-w-[760px] xl:max-w-[1040px]',
  profile: 'max-w-[760px] xl:max-w-[1040px]',
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<ArenaRenderer | null>(null);
  const dragsRef = useRef<Map<number, DragSession>>(new Map());
  const hoverRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const flipP2Ref = useRef<boolean>(true);
  const denyTimersRef = useRef<Record<Team, number | null>>({ blue: null, red: null });
  const onlineRef = useRef<{
    socket: ArenaSocket;
    api: ArenaApi;
    side: Team;
    seat: 0 | 1;
    matchId: number;
    mode: string;
    baseHud: HudSnapshot;
  } | null>(null);
  const onlineStateRef = useRef<MatchState | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  // Online selection is local-only: mirror it into the server HUD without
  // replacing the rest of the snapshot (ally hand, energy, timers, result).
  const syncOnlineSelection = useCallback((slot: number | null) => {
    if (!onlineRef.current) return;
    setHud((prev) => (prev ? { ...prev, blue: { ...prev.blue, selectedSlot: slot } } : prev));
  }, []);
  const [draggingSlots, setDraggingSlots] = useState<Record<Team, number | null>>({
    blue: null,
    red: null,
  });
  const [deniedSlots, setDeniedSlots] = useState<Record<Team, number | null>>({
    blue: null,
    red: null,
  });
  const [flipP2, setFlipP2] = useState<boolean>(true);
  const [showDeck, setShowDeck] = useState<boolean>(false);
  const [showUnits, setShowUnits] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showModes, setShowModes] = useState<boolean>(false);
  const [showTraining, setShowTraining] = useState<boolean>(false);
  const [lastTrainingOptions, setLastTrainingOptions] = useState<TrainingOptions | null>(null);
  const [battleMode, setBattleMode] = useState<BattleModeId>(() => loadBattleMode());
  const [menuTab, setMenuTab] = useState<MenuTab>('battle');
  const [account, setAccount] = useState<{ id: number; nick: string; tag: string } | null>(null);
  const [showArenas, setShowArenas] = useState<boolean>(false);
  const [playFlow, setPlayFlow] = useState<'battle' | 'login' | 'duo' | null>(null);
  const [inviteTarget, setInviteTarget] = useState<number | null>(null);
  const [inviteMode, setInviteMode] = useState<FriendlyMode>('standard');
  const [acceptInviteId, setAcceptInviteId] = useState<number | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<{
    inviteId: number;
    from: { nick: string; tag: string } | null;
    expiresAt: number;
    friendlyMode: FriendlyMode;
  } | null>(null);
  const lobbySocketRef = useRef<ArenaSocket | null>(null);
  const lastOnlineStateAtRef = useRef(0);
  const lastHudStateAtRef = useRef(0);
  const [quality, setQuality] = useState<GraphicsQuality>(() => loadQuality());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [deckSlots, setDeckSlots] = useState<DeckWire[]>([]);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [onlineOpponent, setOnlineOpponent] = useState<string | null>(null);
  const [onlineTeammate, setOnlineTeammate] = useState<string | null>(null);
  const [onlineOpponentAvatar, setOnlineOpponentAvatar] = useState<string | undefined>(undefined);
  const [onlineEnd, setOnlineEnd] = useState<MatchEndWire | null>(null);
  const [botReport, setBotReport] = useState<{ trophyDelta: number; cards: number; coins: number } | null>(null);
  const [chestDrop, setChestDrop] = useState<ChestDropWire | null>(null);
  const [opponentAway, setOpponentAway] = useState<boolean>(false);
  const [teammateAway, setTeammateAway] = useState<boolean>(false);
  const [socketOnline, setSocketOnline] = useState<boolean>(true);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 420, h: 638 });
  const [emoteDeck, setEmoteDeck] = useState<string[]>(() => loadEmoteDeck());
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [emoteMuted, setEmoteMuted] = useState(false);
  const [emoteCooldownUntil, setEmoteCooldownUntil] = useState(0);
  const [emoteNow, setEmoteNow] = useState(() => Date.now());
  const [emoteNudge, setEmoteNudge] = useState(0);
  const [emoteBubbles, setEmoteBubbles] = useState<Record<Team, EmoteBubbleData | null>>({
    blue: null,
    red: null,
  });
  const [serverBattleActive, setServerBattleActive] = useState(false);
  const emoteMutedRef = useRef(false);
  const emoteCooldownRef = useRef(0);
  const emoteTimersRef = useRef<Record<Team, number | null>>({ blue: null, red: null });
  const emoteSeqRef = useRef(0);

  useEffect(() => {
    emoteMutedRef.current = emoteMuted;
  }, [emoteMuted]);

  /** Shows one 2.8s speech bubble above the king tower and plays its synth sound. */
  const showEmoteBubble = useCallback(
    (team: Team, kind: EmoteKind, id: string, incoming = false) => {
      if (incoming && emoteMutedRef.current) return;
      const item = getEmoteItem(kind, id);
      if (!item) return;
      const key = ++emoteSeqRef.current;
      setEmoteBubbles((prev) => ({ ...prev, [team]: { key, kind, id, team } }));
      const previousTimer = emoteTimersRef.current[team];
      if (previousTimer) window.clearTimeout(previousTimer);
      emoteTimersRef.current[team] = window.setTimeout(() => {
        setEmoteBubbles((prev) =>
          prev[team]?.key === key ? { ...prev, [team]: null } : prev
        );
        emoteTimersRef.current[team] = null;
      }, EMOTE_BUBBLE_MS + 150);
      sound.unlock();
      sound.playEmote(item.soundEffect);
    },
    []
  );

  const receiveEmote = useCallback(
    (team: Team, kind: EmoteKind, id: string) => showEmoteBubble(team, kind, id, true),
    [showEmoteBubble]
  );

  const sendEmote = useCallback(
    (kind: EmoteKind, id: string) => {
      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;
      if (Date.now() < emoteCooldownRef.current) return;
      const item = getEmoteItem(kind, id);
      if (!item) return;
      if (kind === 'emote' && !emoteDeck.includes(id)) return;
      const until = Date.now() + EMOTE_COOLDOWN_MS;
      emoteCooldownRef.current = until;
      setEmoteCooldownUntil(until);
      setEmoteNow(Date.now());
      setEmoteOpen(false);
      showEmoteBubble('blue', kind, id, false);
      if (onlineRef.current) onlineRef.current.socket.send({ t: 'match.emote', kind, id });
    },
    [emoteDeck, showEmoteBubble]
  );

  const openEmotePicker = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.phase !== 'playing') return;
    if (Date.now() < emoteCooldownRef.current) {
      setEmoteNudge((n) => n + 1);
      return;
    }
    setEmoteDeck(loadEmoteDeck());
    setEmoteNudge(0);
    setEmoteOpen(true);
  }, []);

  const toggleEmoteMute = useCallback(() => {
    const next = !emoteMutedRef.current;
    emoteMutedRef.current = next;
    setEmoteMuted(next);
    if (next) {
      // Muting hides any incoming opponent bubble immediately.
      const timer = emoteTimersRef.current.red;
      if (timer) window.clearTimeout(timer);
      emoteTimersRef.current.red = null;
      setEmoteBubbles((prev) => ({ ...prev, red: null }));
    }
  }, []);

  const resetEmoteMatchState = useCallback(() => {
    setEmoteOpen(false);
    setEmoteMuted(false);
    emoteMutedRef.current = false;
    emoteCooldownRef.current = 0;
    setEmoteCooldownUntil(0);
    setEmoteNow(Date.now());
    setEmoteNudge(0);
    setEmoteBubbles({ blue: null, red: null });
    for (const team of ['blue', 'red'] as const) {
      const timer = emoteTimersRef.current[team];
      if (timer) window.clearTimeout(timer);
      emoteTimersRef.current[team] = null;
    }
    setEmoteDeck(loadEmoteDeck());
  }, []);

  // Cooldown countdown ticker for the trigger button.
  useEffect(() => {
    if (emoteCooldownUntil <= Date.now()) return;
    setEmoteNow(Date.now());
    const timer = window.setInterval(() => {
      const now = Date.now();
      setEmoteNow(now);
      if (now >= emoteCooldownUntil) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [emoteCooldownUntil]);

  // Close the picker as soon as the match pauses/ends.
  useEffect(() => {
    if (emoteOpen && hud?.phase !== 'playing') setEmoteOpen(false);
  }, [emoteOpen, hud?.phase]);

  // Local bots (offline bot matches and training) occasionally send an emote.
  // Server bot matches are handled by the Battle scheduler instead.
  useEffect(() => {
    if (serverBattleActive) return;
    if (!hud || hud.phase !== 'playing') return;
    if (hud.mode !== 'bot' && hud.mode !== 'training') return;
    let cancelled = false;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        const usePhrase = Math.random() < 0.24;
        const phrase = EMOTE_PHRASES[Math.floor(Math.random() * EMOTE_PHRASES.length)];
        const emoteId = DEFAULT_EMOTE_DECK[Math.floor(Math.random() * DEFAULT_EMOTE_DECK.length)];
        showEmoteBubble('red', usePhrase ? 'phrase' : 'emote', usePhrase ? phrase.id : emoteId, true);
        schedule();
      }, 7500 + Math.random() * 5500);
    };
    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [serverBattleActive, hud?.phase, hud?.mode, showEmoteBubble]);


  useEffect(() => {
    flipP2Ref.current = flipP2;
  }, [flipP2]);

  // Browsers throttle rAF in background tabs; keep offline matches ticking.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) return;
      const engine = engineRef.current;
      if (!engine || engine.mode === 'online' || engine.phase !== 'playing') return;
      engine.step(1 / 30);
    }, 33);
    return () => window.clearInterval(timer);
  }, []);

  const triggerDeny = useCallback((team: Team, slot: number) => {
    const existing = denyTimersRef.current[team];
    if (existing) window.clearTimeout(existing);
    setDeniedSlots((prev) => ({ ...prev, [team]: slot }));
    denyTimersRef.current[team] = window.setTimeout(() => {
      setDeniedSlots((prev) => ({ ...prev, [team]: null }));
    }, 300);
  }, []);

  const syncDraggingSlots = useCallback(() => {
    let blue: number | null = null;
    let red: number | null = null;
    dragsRef.current.forEach((d) => {
      if (!d.moved) return;
      if (d.team === 'blue') blue = d.slot;
      else red = d.slot;
    });
    setDraggingSlots((prev) => (prev.blue === blue && prev.red === red ? prev : { blue, red }));
  }, []);

  const clientToArena = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, inArena: false };
    // The frame loop refreshes this once per frame. Pointermove must not force
    // layout on every event (it used to cause reflows while the HUD updated).
    let rect = canvasRectRef.current;
    if (!rect) {
      const measured = canvas.getBoundingClientRect();
      rect = {
        left: measured.left,
        top: measured.top,
        width: measured.width,
        height: measured.height,
      };
      canvasRectRef.current = rect;
    }
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0, inArena: false };
    let x = ((clientX - rect.left) / rect.width) * ARENA_W;
    let y = ((clientY - rect.top) / rect.height) * ARENA_H;
    const inArena = x >= 0 && x <= ARENA_W && y >= 0 && y <= ARENA_H;
    // Local screen coordinates: for the red side the mirrored engine uses the
    // same coordinate space, so previews and hit-testing line up with the cursor.
    return { x, y, inArena };
  }, []);

  // Initialize simulation engine, renderer & smooth animation loop
  useEffect(() => {
    const engine = new GameEngine(
      (snap) => {
        // Online/2v2 HUD is server-authoritative. Local engine emits happen when
        // selecting a card, muting sound or changing profile — letting them replace
        // the HUD would wipe the server-only ally snapshot and make the arena jump.
        if (onlineRef.current) {
          setHud((prev) => (prev ? { ...prev, muted: snap.muted } : prev));
          return;
        }
        setHud(snap);
      },
      (team, slot) => triggerDeny(team, slot)
    );
    const renderer = new ArenaRenderer();
    renderer.liveUnitRigs = true;
    engine.liveSpellVisuals = true;
    engineRef.current = engine;
    rendererRef.current = renderer;
    // Warm the rig sprite cache while the player is still in the menu.
    initRigSprites();
    setHud(engine.getSnapshot());

    let rafId = 0;
    let lastTs = performance.now();
    // Reused across frames: preview input is read every animation frame.
    const previews: PreviewInput[] = [];
    const hasDragTeam = new Set<Team>();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      // Continuous smooth reticle navigation for held desktop keys
      if (engine.phase === 'playing') {
        const k = keysRef.current;
        const bdx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
        const bdy = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
        if (bdx !== 0 || bdy !== 0) {
          engine.moveReticle('blue', bdx, bdy, dt);
        }
        if (engine.mode === 'local2p') {
          const rdx = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
          const rdy = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
          if (rdx !== 0 || rdy !== 0) {
            engine.moveReticle('red', rdx, rdy, dt);
          }
        }
      }

      if (!document.hidden) {
        if (engine.mode === 'online') {
          engine.worldTime += dt;
          const fresh = Date.now() - lastOnlineStateAtRef.current < 600;
          if (engine.phase === 'playing' && fresh && onlineRef.current?.socket.isOpen()) {
            extrapolateOnline(engine, dt);
          }
          engine.updateVisualEffects(dt);
        } else {
          engine.step(dt);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          // One layout read per frame feeds both the backing-store size and
          // pointer-to-arena mapping (previously repeated per preview/pointer event).
          const measured = canvas.getBoundingClientRect();
          const rect = {
            left: measured.left,
            top: measured.top,
            width: measured.width,
            height: measured.height,
          };
          canvasRectRef.current = rect;
          const targetW = Math.max(1, Math.round(rect.width * dpr));
          const targetH = Math.max(1, Math.round(rect.height * dpr));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.setTransform(targetW / ARENA_W, 0, 0, targetH / ARENA_H, 0, 0);

          // Gather simultaneous live placement previews (supports blue + red multi-touch at once)
          previews.length = 0;
          hasDragTeam.clear();

          if (engine.phase === 'playing') {
            dragsRef.current.forEach((d) => {
              if (!d.moved) return;
              hasDragTeam.add(d.team);
              const liftY = d.pointerType === 'touch' ? (d.team === 'blue' ? -26 : 26) : 0;
              const pos = clientToArena(d.clientX, d.clientY + liftY);
              const cardId = engine.players[d.team].hand[d.slot];
              const clamped = engine.clampDropPoint(d.team, cardId, pos.x, pos.y);
              previews.push({
                team: d.team,
                slot: d.slot,
                cardId,
                x: pos.x,
                y: pos.y,
                inArena: pos.inArena,
                valid: engine.isValidDrop(d.team, cardId, pos.x, pos.y),
                clampedX: clamped.x,
                clampedY: clamped.y,
                source: 'drag',
              });
            });

            const teams: Team[] = engine.mode === 'local2p' ? ['blue', 'red'] : ['blue'];
            for (const team of teams) {
              if (hasDragTeam.has(team)) continue;
              const slot = engine.players[team].selectedSlot;
              if (slot === null) continue;
              const cardId = engine.players[team].hand[slot];
              const ret = engine.reticles[team];
              const hov = hoverRef.current;

              // Prefer mouse hover when hovering with cursor and no conflicting second player half
              const otherTeam: Team = team === 'blue' ? 'red' : 'blue';
              const bothSelected =
                engine.mode === 'local2p' &&
                engine.players[otherTeam].selectedSlot !== null &&
                !hasDragTeam.has(otherTeam);
              const hoverMatchesTeam =
                hov.active &&
                (!bothSelected || (team === 'blue' ? hov.y >= RIVER_Y : hov.y < RIVER_Y));

              if (hoverMatchesTeam) {
                const clamped = engine.clampDropPoint(team, cardId, hov.x, hov.y);
                previews.push({
                  team,
                  slot,
                  cardId,
                  x: hov.x,
                  y: hov.y,
                  inArena: true,
                  valid: engine.isValidDrop(team, cardId, hov.x, hov.y),
                  clampedX: clamped.x,
                  clampedY: clamped.y,
                  source: 'hover',
                });
              } else if (ret.active) {
                const clamped = engine.clampDropPoint(team, cardId, ret.x, ret.y);
                previews.push({
                  team,
                  slot,
                  cardId,
                  x: ret.x,
                  y: ret.y,
                  inArena: true,
                  valid: engine.isValidDrop(team, cardId, ret.x, ret.y),
                  clampedX: clamped.x,
                  clampedY: clamped.y,
                  source: 'reticle',
                });
              } else {
                previews.push({
                  team,
                  slot,
                  cardId,
                  x: 0,
                  y: 0,
                  inArena: false,
                  valid: false,
                  clampedX: 0,
                  clampedY: 0,
                  source: 'hover',
                });
              }
            }
          }

          renderer.render(ctx, engine, previews, engine.mode === 'local2p' && flipP2Ref.current);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [clientToArena, triggerDeny]);

  // Fit vertical arena canvas cleanly inside available middle stage rect preserving aspect ratio
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const availW = Math.max(180, el.clientWidth);
      const availH = Math.max(240, el.clientHeight);
      const aspect = ARENA_W / ARENA_H;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      setCanvasSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [hud?.mode, hud?.phase]);

  // Global multi-touch pointer move/up listeners bound cleanly by pointerId
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragsRef.current.get(e.pointerId);
      if (drag) {
        drag.clientX = e.clientX;
        drag.clientY = e.clientY;
        if (!drag.moved && Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 10) {
          drag.moved = true;
          const engine = engineRef.current;
          if (engine) {
            const p = engine.players[drag.team];
            if (p.selectedSlot !== drag.slot) {
              p.selectedSlot = drag.slot;
              engine.emitHud(true);
            }
            const def = CARDS[p.hand[drag.slot]];
            if (p.energy >= def.cost) sound.playSelect();
          }
          syncDraggingSlots();
        }
        return;
      }

      if (e.pointerType === 'mouse') {
        const pos = clientToArena(e.clientX, e.clientY);
        hoverRef.current = { active: pos.inArena, x: pos.x, y: pos.y };
      }
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const drag = dragsRef.current.get(e.pointerId);
      if (!drag) return;
      dragsRef.current.delete(e.pointerId);
      syncDraggingSlots();

      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;

      if (!drag.moved) {
        // Snappy click/tap toggles selected slot
        engine.selectSlot(drag.team, drag.slot);
        if (onlineRef.current) syncOnlineSelection(engine.players.blue.selectedSlot);
        return;
      }

      const liftY = drag.pointerType === 'touch' ? (drag.team === 'blue' ? -26 : 26) : 0;
      const pos = clientToArena(e.clientX, e.clientY + liftY);
      if (pos.inArena) {
        // Deploy right at the previewed location (clamped nicely onto glowing valid zone border)
        playCard(drag.team, drag.slot, pos.x, pos.y);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [clientToArena, syncDraggingSlots, syncOnlineSelection]);

  // Keyboard shortcuts for desktop 1P & simultaneous 2P keyboard play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      keysRef.current.add(e.code);

      if (e.code === 'Escape') {
        if (emoteOpen) {
          setEmoteOpen(false);
          return;
        }
        if (onlineRef.current) return;
        if (showArenas) {
          setShowArenas(false);
          return;
        }
        if (showDeck) {
          setShowDeck(false);
          return;
        }
        if (engine.phase === 'playing') {
          if (engine.players.blue.selectedSlot !== null || engine.players.red.selectedSlot !== null) {
            engine.players.blue.selectedSlot = null;
            engine.players.red.selectedSlot = null;
            engine.emitHud(true);
          } else if (!onlineRef.current) {
            engine.togglePause();
          }
        } else if (engine.phase === 'paused' && !onlineRef.current) {
          engine.togglePause();
        }
        return;
      }

      if (engine.phase !== 'playing') return;

      // Player 1 (Blue): 1-4 select, WASD steer reticle, Space/F deploy
      const blueIdx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (blueIdx !== -1) {
        sound.unlock();
        engine.selectSlot('blue', blueIdx);
        if (onlineRef.current) syncOnlineSelection(engine.players.blue.selectedSlot);
        return;
      }
      if (e.code === 'Space' || e.code === 'KeyF') {
        e.preventDefault();
        sound.unlock();
        if (hoverRef.current.active && !engine.reticles.blue.active && engine.players.blue.selectedSlot !== null) {
          playCard('blue', engine.players.blue.selectedSlot, hoverRef.current.x, hoverRef.current.y);
        } else if (!onlineRef.current) {
          engine.deployAtReticle('blue');
        }
        return;
      }

      // Player 2 (Red) in 2-player local mode: U/I/O/P or 7/8/9/0 select, Arrows steer, Enter deploy
      if (engine.mode === 'local2p') {
        const redIdxA = ['KeyU', 'KeyI', 'KeyO', 'KeyP'].indexOf(e.code);
        const redIdxB = ['Digit7', 'Digit8', 'Digit9', 'Digit0'].indexOf(e.code);
        const redIdx = redIdxA !== -1 ? redIdxA : redIdxB;
        if (redIdx !== -1) {
          sound.unlock();
          engine.reticles.red.active = true;
          engine.selectSlot('red', redIdx);
          return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.code === 'Enter') {
          e.preventDefault();
          sound.unlock();
          engine.deployAtReticle('red');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [showDeck, showArenas, syncOnlineSelection, emoteOpen]);

  const handleCardPointerDown = useCallback(
    (team: Team, slot: number, e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      sound.unlock();
      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;
      if (engine.mode === 'bot' && team === 'red') return;
      // Hide keyboard cursor when interacting directly by pointer/touch
      engine.reticles[team].active = false;
      dragsRef.current.set(e.pointerId, {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        team,
        slot,
        startClientX: e.clientX,
        startClientY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
      });
    },
    []
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      sound.unlock();
      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;
      const pos = clientToArena(e.clientX, e.clientY);
      if (!pos.inArena) return;

      const blueSel = engine.players.blue.selectedSlot;
      const redSel = engine.mode === 'local2p' ? engine.players.red.selectedSlot : null;

      let chosenTeam: Team | null = null;
      if (blueSel !== null && redSel === null) chosenTeam = 'blue';
      else if (redSel !== null && blueSel === null) chosenTeam = 'red';
      else if (blueSel !== null && redSel !== null) {
        chosenTeam = pos.y >= RIVER_Y ? 'blue' : 'red';
      }

      if (!chosenTeam) return;
      const slot = engine.players[chosenTeam].selectedSlot;
      if (slot === null) return;
      playCard(chosenTeam, slot, pos.x, pos.y);
    },
    [clientToArena]
  );

  const accountRef = useRef<{ api: ArenaApi } | null>(null);

  const applyServerProfile = useCallback((session: SessionWire, api: ArenaApi) => {
    // /api/me issues a fresh token: keep the stored session sliding so a reload
    // or a closed tab does not lose the login.
    api.setToken(session.token);
    storeSession(session);
    const engine = engineRef.current;
    if (!engine) return;
    accountRef.current = { api };
    setAccount({ id: session.user.id, nick: session.user.nick, tag: session.user.tag });
    const cards = {} as ProfileState['cards'];
    for (const id of CARD_ORDER) {
      const wire = session.cards[id];
      cards[id] = wire ? { level: wire.level, copies: wire.copies } : { level: 1, copies: 0 };
    }
    engine.profile = {
      coins: Number(session.profile.coins ?? 0),
      trophies: session.profile.trophies,
      bestTrophies: session.profile.best_trophies,
      wins: session.profile.wins,
      losses: session.profile.losses,
      draws: session.profile.draws,
      streak: session.profile.streak,
      cards,
      claimedMilestones: session.claimedMilestones ?? engine.profile.claimedMilestones,
    };
    engine.currentArena = getArenaForTrophies(engine.profile.trophies);
    const mainDeck = session.decks.find((deck) => deck.isMain) ?? session.decks[0];
    if (mainDeck && mainDeck.cards.length === 8) engine.setTeamDeck('blue', mainDeck.cards);
    setDeckSlots(session.decks);
    if (mainDeck) setActiveSlot(mainDeck.slot);
    engine.emitHud(true);
  }, []);

  // Lobby socket: shows friendly invites and keeps the roster connected while in the menu.
  useEffect(() => {
    setIncomingInvite(null);
    if (!account) return;
    const stored = loadStoredSession();
    if (!stored) return;
    const socket = new ArenaSocket(onlineSocketUrl());
    lobbySocketRef.current = socket;
    const off = socket.onMessage((msg) => {
      if (msg.t === 'battle.invite') {
        if (onlineRef.current) return;
        setIncomingInvite({
          inviteId: msg.inviteId,
          from: msg.from ?? null,
          expiresAt: msg.expiresAt,
          friendlyMode: msg.friendlyMode ?? 'standard',
        });
      }
    });
    socket.onStatus(() => undefined);
    void socket
      .connect(() => {
        const current = loadStoredSession();
        if (!current) throw new Error('no_session');
        const ticketApi = new ArenaApi(ONLINE_API_BASE);
        ticketApi.setToken(current.token);
        return ticketApi.wsTicket('lobby').then((result) => result.ticket);
      })
      .catch(() => undefined);
    return () => {
      off();
      socket.close();
      if (lobbySocketRef.current === socket) lobbySocketRef.current = null;
    };
  }, [account]);

  // Restore the account saved in localStorage on every page load. The token is
  // refreshed by /api/me, so the login survives reloads and closed tabs.
  useEffect(() => {
    const stored = loadStoredSession();
    if (!stored) return;
    let cancelled = false;
    const api = new ArenaApi(ONLINE_API_BASE);
    api.setToken(stored.token);
    // Show the account immediately, then hydrate profile/decks from the server.
    accountRef.current = { api };
    setAccount({ id: stored.userId, nick: stored.nick, tag: stored.tag });
    void api
      .me()
      .then((session) => {
        if (!cancelled) applyServerProfile(session, api);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Only an explicitly rejected token means the login is gone. A network
        // hiccup must not log the player out on the next reload.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearStoredSession();
          accountRef.current = null;
          setAccount(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [applyServerProfile]);

  useEffect(() => {
    setFullscreenSupported(typeof document.documentElement.requestFullscreen === 'function');
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    onChange();
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    rendererRef.current?.setQuality(quality);
    if (engineRef.current) engineRef.current.quality = quality;
    saveQuality(quality);
  }, [quality]);

  const refreshSession = useCallback(async () => {
    const api = accountRef.current?.api;
    if (!api) return;
    try {
      const session = await api.me();
      applyServerProfile(session, api);
    } catch {
      // token expired — the next online action will ask to sign in again
    }
  }, [applyServerProfile]);

  const selectDeckPreset = useCallback(
    (slot: number) => {
      const preset = deckSlots.find((entry) => entry.slot === slot);
      if (!preset) return;
      engineRef.current?.setTeamDeck('blue', preset.cards);
      setActiveSlot(slot);
      const api = accountRef.current?.api;
      if (api) void api.setMainDeck(slot).catch(() => undefined);
    },
    [deckSlots]
  );

  const createDeckPreset = useCallback((slot: number) => {
    const api = accountRef.current?.api;
    const engine = engineRef.current;
    if (!api || !engine) return;
    void api
      .saveDeck(slot, `Колода ${slot + 1}`, engine.decks.blue)
      .then((result) => {
        setDeckSlots((prev) =>
          [...prev.filter((entry) => entry.slot !== slot), result.deck].sort((a, b) => a.slot - b.slot)
        );
        setActiveSlot(slot);
        return api.setMainDeck(slot);
      })
      .catch(() => undefined);
  }, []);

  // Upgrades are still reflected locally immediately (the UI stays snappy),
  // but the server is authoritative. On rejection we re-sync the real profile.
  const upgradeOnServer = useCallback(
    (cardId: CardId) => {
      const api = accountRef.current?.api;
      if (!api) return;
      void api.upgradeCard(cardId).catch(() => {
        void api
          .me()
          .then((session) => applyServerProfile(session, api))
          .catch(() => undefined);
      });
    },
    [applyServerProfile]
  );

  const claimMilestoneOnServer = useCallback(
    (arenaIndex: number): Promise<CardReward[] | null> => {
      const engine = engineRef.current;
      if (!engine) return Promise.resolve(null);
      const api = accountRef.current?.api;
      if (!api) return Promise.resolve(engine.claimMilestone(arenaIndex));
      return api
        .claimMilestone(arenaIndex)
        .then((result) => {
          applyServerProfile(result, api);
          return result.rewards;
        })
        .catch(() => null);
    },
    [applyServerProfile]
  );

  // Friend invite links: /?friend=CODE adds the player automatically after sign-in
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('friend');
    const api = accountRef.current?.api;
    if (!code || !account || !api) return;
    params.delete('friend');
    const query = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (query ? `?${query}` : ''));
    void api
      .claimFriend(code.toUpperCase())
      .then(() => refreshSession())
      .catch(() => undefined);
  }, [account, refreshSession]);

  const playCard = useCallback((team: Team, slot: number, x: number, y: number) => {
    const engine = engineRef.current;
    if (!engine || engine.tiebreak) return;
    const online = onlineRef.current;
    if (online) {
      // Only the local player may act, and only through the server
      if (team !== 'blue') return;
      // The mirrored local view has the red player at the bottom, so convert the
      // drop back to the authoritative (unmirrored) server coordinates.
      const serverX = online.side === 'red' ? ARENA_W - x : x;
      const serverY = online.side === 'red' ? ARENA_H - y : y;
      online.socket.send({ t: 'match.input', action: 'play', slot, x: serverX, y: serverY });
      engine.players.blue.selectedSlot = null;
      syncOnlineSelection(null);
      return;
    }
    engine.tryPlayCard(team, slot, x, y, true);
  }, [syncOnlineSelection]);

  const exitOnline = useCallback(() => {
    const online = onlineRef.current;
    if (online) {
      online.socket.send({ t: 'match.input', action: 'forfeit' });
      online.socket.close();
    }
    onlineRef.current = null;
    onlineStateRef.current = null;
    setServerBattleActive(false);
    resetEmoteMatchState();
    setBotReport(null);
    setOpponentAway(false);
    setTeammateAway(false);
    setSocketOnline(true);
    setOnlineOpponent(null);
    setOnlineTeammate(null);
    setOnlineOpponentAvatar(undefined);
    setOnlineEnd(null);
    setChestDrop(null);
    const engine = engineRef.current;
    if (engine) {
      engine.mode = 'bot';
      engine.returnToMenu();
      setHud(engine.getSnapshot());
    }
  }, [resetEmoteMatchState]);

  const leaveMatchToMenu = useCallback(() => {
    const online = onlineRef.current;
    if (online) {
      online.socket.send({ t: 'match.input', action: 'forfeit' });
      online.socket.close();
    }
    onlineRef.current = null;
    onlineStateRef.current = null;
    setServerBattleActive(false);
    resetEmoteMatchState();
    setBotReport(null);
    setOpponentAway(false);
    setTeammateAway(false);
    setSocketOnline(true);
    setOnlineOpponent(null);
    setOnlineTeammate(null);
    setOnlineOpponentAvatar(undefined);
    setOnlineEnd(null);
    setChestDrop(null);
    const engine = engineRef.current;
    if (engine) {
      engine.setLocalRewards(true);
      engine.returnToMenu();
      setHud(engine.getSnapshot());
    }
  }, [resetEmoteMatchState]);

  const handleOnlineBattleStart = useCallback((handoff: OnlineHandoff) => {
    setPlayFlow(null);
    setIncomingInvite(null);
    setChestDrop(null);
    const engine = engineRef.current;
    if (!engine) return;
    const { info, socket } = handoff;

    setServerBattleActive(true);
    resetEmoteMatchState();
    dragsRef.current.clear();
    syncDraggingSlots();
    engine.setLocalRewards(false);
    onlineRef.current = {
      socket,
      api: handoff.api,
      side: info.side,
      seat: info.seat ?? 0,
      matchId: info.matchId,
      mode: info.mode,
      baseHud: engine.getSnapshot(),
    };
    onlineStateRef.current = null;
    const isBotBattle = info.mode === 'bot';
    const opponentNames = info.opponents?.length
      ? info.opponents.map((entry) => entry.nick)
      : info.opponent
        ? [info.opponent.nick]
        : [];
    // Bot matches stay labelled as bot in the HUD, but the server now owns the
    // simulation. The header shows "ИИ" (onlineOpponent stays null).
    setOnlineOpponent(isBotBattle ? null : (opponentNames.join(' + ') || 'Соперник'));
    setOnlineTeammate(info.teammate ? `${info.teammate.nick} #${info.teammate.tag}` : null);
    setOnlineOpponentAvatar(isBotBattle ? undefined : (info.opponents?.[0]?.avatar ?? info.opponent?.avatar));
    setOnlineEnd(null);
    setBotReport(null);
    lastHudStateAtRef.current = 0;
    lastOnlineStateAtRef.current = 0;
    engine.mode = 'online';
    engine.phase = 'playing';
    // The engine drives every HUD snapshot: clear any result from a previous
    // match so a late snapshot can not show a stale game-over screen.
    engine.result = null;
    // Drop the previous result from the HUD too: otherwise the first snapshot
    // of the new battle would inherit the old game-over phase.
    setHud((prev) => (prev ? { ...prev, phase: 'playing', result: null } : engine.getSnapshot()));
    engine.clearBattlefield();
    engine.players.blue.selectedSlot = null;
    engine.players.red.selectedSlot = null;

    socket.onMessage((msg) => {
      const online = onlineRef.current;
      if (!online) return;
      if (msg.t === 'match.state') {
        const nowMs = Date.now();
        const previousStateAt = lastOnlineStateAtRef.current;
        const snapshotDt =
          previousStateAt > 0 ? Math.min(0.25, Math.max(0.01, (nowMs - previousStateAt) / 1000)) : 1 / 30;
        const previousState = onlineStateRef.current;
        lastOnlineStateAtRef.current = nowMs;
        onlineStateRef.current = msg;
        // The engine/renderer use every 30 Hz snapshot; React HUD updates are
        // throttled to ~14 Hz, which removes most mobile React reconciliation
        // work without changing canvas smoothness. A card leaving/entering the
        // hand is the latency-sensitive case: bypass the throttle for it.
        const handChanged =
          previousState === null ||
          (['blue', 'red', 'blue2', 'red2'] as const).some((side) => {
            const previousHand = previousState[side]?.hand;
            const nextHand = msg[side]?.hand;
            if (!previousHand || !nextHand) return previousHand !== nextHand;
            return (
              previousHand.length !== nextHand.length ||
              previousHand.some((card, index) => card !== nextHand[index])
            );
          });
        syncEngineFromState(engine, msg, online.side, online.seat, snapshotDt);
        if (handChanged || nowMs - lastHudStateAtRef.current >= 70 || msg.phase === 'gameover') {
          lastHudStateAtRef.current = nowMs;
          const localSelected = engine.players.blue.selectedSlot;
          setHud((prev) => {
            if (!prev) return prev;
            const next = hudFromState(msg, online.side, online.baseHud, prev, localSelected, online.seat);
            if (online.mode === 'bot') next.mode = 'bot';
            return next;
          });
        }
      } else if (msg.t === 'match.emote') {
        // Enemy emotes appear over the top king and obey the mute toggle; a 2v2
        // ally's emote appears over our own king and is never hidden by "mute enemy".
        const fromEnemy = msg.team !== online.side;
        if (fromEnemy) receiveEmote('red', msg.kind, msg.id);
        else showEmoteBubble('blue', msg.kind, msg.id, false);
      } else if (msg.t === 'match.over') {
        const result = resultFromOver(msg, online.side);
        // The engine is the source of every HUD snapshot; it must own the final
        // result too. Otherwise applyServerProfile()/emitHud() after match.end
        // replaces the game-over screen with a result-less snapshot.
        engine.phase = 'gameover';
        engine.result = result;
        setOpponentAway(false);
        setTeammateAway(false);
        setHud((prev) => (prev ? { ...prev, phase: 'gameover', result } : engine.getSnapshot()));
        return;
      } else if (msg.t === 'match.end') {
        const result = resultFromEnd(msg, online.side);
        engine.phase = 'gameover';
        engine.result = result;
        setHud((prev) => (prev ? { ...prev, phase: 'gameover', result } : engine.getSnapshot()));
        if (online.mode === 'bot') {
          setBotReport({
            trophyDelta: msg.trophyDelta,
            coins: msg.coins ?? 0,
            cards: msg.cards?.length ?? 0,
          });
          // Preserve the pre-existing bot result UI: the rematch button is
          // available and the one-off socket is closed after settlement.
          onlineRef.current = null;
          onlineStateRef.current = null;
          setServerBattleActive(false);
          setSocketOnline(true);
          online.socket.close();
        } else {
          setOnlineEnd(msg);
        }
        setChestDrop(msg.chest ?? null);
        setOpponentAway(false);
        setTeammateAway(false);
        void online.api
          .me()
          .then((session) => applyServerProfile(session, online.api))
          .catch(() => undefined);
      } else if (msg.t === 'match.opponent_disconnected') {
        if (msg.teammate) setTeammateAway(true);
        else setOpponentAway(true);
      } else if (msg.t === 'match.opponent_reconnected') {
        if (msg.teammate) setTeammateAway(false);
        else setOpponentAway(false);
      }
    });

    setOpponentAway(false);
    setTeammateAway(false);
    setSocketOnline(socket.isOpen());
    socket.onStatus((connected) => setSocketOnline(connected));
  }, [syncDraggingSlots, receiveEmote, resetEmoteMatchState, showEmoteBubble]);

  useEffect(() => {
    return () => {
      onlineRef.current?.socket.close();
    };
  }, []);

  const startMatch = (mode: GameMode, difficulty?: Difficulty) => {
    dragsRef.current.clear();
    syncDraggingSlots();
    setShowDeck(false);
    setShowArenas(false);
    exitOnline();
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLocalRewards(true);
    setBotReport(null);
    setChestDrop(null);
    engine.startMatch(mode, difficulty);
  };

  if (!hud) return null;

  const emoteCooldownLeft = Math.max(0, (emoteCooldownUntil - emoteNow) / 1000);
  const emotePickerDeck = emoteDeck.flatMap((id) => {
    const def = getEmoteDef(id);
    return def ? [def] : [];
  });

  const isLocal2P = hud.mode === 'local2p' && hud.phase !== 'menu';
  // Server-authoritative battles can not be paused, no matter how many players.
  // `onlineOpponent` covers the short window before the first authoritative state
  // arrives, when hud.mode may still hold the previous menu mode.
  const isServerBattle =
    hud.mode === 'online' || hud.mode === '2v2' || onlineOpponent !== null || onlineRef.current?.mode === 'bot';
  const showActiveHud = hud.phase !== 'menu';
  const blueCitadelPct = Math.max(0, Math.min(100, (hud.blue.citadelHp / hud.blue.citadelMaxHp) * 100));
  const redCitadelPct = Math.max(0, Math.min(100, (hud.red.citadelHp / hud.red.citadelMaxHp) * 100));

  const getWinnerHeading = () => {
    if (!hud.result) return { title: '', color: '' };
    if (hud.mode === 'training') {
      return {
        title: 'ТРЕНИРОВКА ЗАВЕРШЕНА',
        color: hud.result.winner === 'red' ? 'text-rose-300' : 'text-emerald-300',
      };
    }
    if (hud.result.winner === 'draw') {
      return { title: 'НИЧЬЯ', color: 'text-amber-300' };
    }
    if (hud.mode === '2v2') {
      return hud.result.winner === 'blue'
        ? { title: 'ПОБЕДА КОМАНДЫ!', color: 'text-cyan-300' }
        : { title: 'ПОРАЖЕНИЕ КОМАНДЫ', color: 'text-rose-400' };
    }
    if (hud.mode === 'bot' || hud.mode === 'online') {
      return hud.result.winner === 'blue'
        ? { title: 'ПОБЕДА!', color: 'text-cyan-300' }
        : { title: 'ПОРАЖЕНИЕ', color: 'text-rose-400' };
    }
    return hud.result.winner === 'blue'
      ? { title: 'ПОБЕДА СИНИХ!', color: 'text-cyan-300' }
      : { title: 'ПОБЕДА КРАСНЫХ!', color: 'text-rose-400' };
  };

  const winnerInfo = getWinnerHeading();
  const arenaProgress = getArenaProgress(hud.profile.trophies);
  const upgradableCount = countUpgradableCards(hud.profile);
  const claimableMilestones = getClaimableMilestones(hud.profile);
  const activeTabIndex = Math.max(0, MENU_TABS.findIndex((tab) => tab.id === menuTab));
  const gamesPlayed = hud.profile.wins + hud.profile.losses + hud.profile.draws;
  const winrate = gamesPlayed > 0 ? Math.round((hud.profile.wins / gamesPlayed) * 100) : 0;
  const battleModeInfo = getBattleMode(battleMode);
  const timeLabel = hud.mode === 'training' && !hud.timeLimit ? '∞' : formatTimer(hud.timeLeft);
  const chooseBattleMode = (mode: BattleModeId) => {
    setBattleMode(mode);
    saveBattleMode(mode);
    setShowModes(false);
  };

  const handleBattleCta = () => {
    // A click is a user gesture: create/resume the AudioContext before the
    // server handshake so online combat SFX are audible from the first second.
    sound.unlock();
    if (!battleModeInfo.available) return;
    if (battleMode === 'training') {
      setShowTraining(true);
      return;
    }
    if (battleMode === 'local2p') {
      startMatch('local2p');
      return;
    }
    setInviteTarget(null);
    setPlayFlow(battleMode === 'duo' ? 'duo' : 'battle');
  };

  const startTraining = (options: TrainingOptions) => {
    const engine = engineRef.current;
    if (!engine) return;
    setServerBattleActive(false);
    resetEmoteMatchState();
    setLastTrainingOptions(options);
    setShowTraining(false);
    engine.startTraining(options);
    setHud(engine.getSnapshot());
  };

  return (
    <div
      className="relative flex flex-col items-center justify-between w-full h-[100dvh] overflow-hidden pl-[max(0.375rem,var(--safe-l))] pr-[max(0.375rem,var(--safe-r))] pt-[max(0.25rem,var(--safe-t))] pb-[max(0.25rem,var(--safe-b))] transition-[background] duration-500"
      style={{ background: hud.arena.pageBg }}
    >
      {/* Ambient background edge halos matched to active arena */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-44"
        style={{ background: `linear-gradient(to bottom, ${hud.arena.topHalo}, transparent)` }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-44"
        style={{ background: `linear-gradient(to top, ${hud.arena.bottomHalo}, transparent)` }}
      />

      {/* 1P TOP HUD BAR */}
      {showActiveHud && !isLocal2P && (
        <header className="relative z-20 w-full max-w-[560px] shrink-0 rounded-xl border border-slate-700/70 bg-[#081022]/90 backdrop-blur-md px-2.5 sm:px-3 py-1.5 mb-1 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            {/* Blue Citadel status & destroyed enemy towers */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1">
                  <span>Вы</span>
                  <span className="text-[8.5px] font-extrabold text-amber-200/90 tabular-nums">
                    Ур.{hud.blue.towerLevel}
                  </span>
                </span>
                <CrownCores count={hud.blue.crowns} team="blue" size="sm" />
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-950 border border-cyan-500/35 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-600 to-cyan-300 transition-[width] duration-150"
                  style={{ width: `${blueCitadelPct}%` }}
                />
              </div>
              <div className="text-[9px] font-bold text-slate-400 tabular-nums mt-0.5">
                Цитадель: <span className="text-cyan-200">{hud.blue.citadelHp}</span>
              </div>
            </div>

            {/* Center match countdown timer, arena tier & surge indicator */}
            <div className="flex flex-col items-center shrink-0 px-1.5">
              <div className="text-[8px] font-extrabold uppercase tracking-wider text-amber-200/85 leading-none mb-0.5 tabular-nums">
                {hud.mode === 'training'
                  ? 'Тренировка · без наград'
                  : hud.mode === '2v2'
                    ? '2×2 · без рейтинга'
                    : 'Арена ' + hud.arena.roman + ' · 🏆' + hud.profile.trophies}
              </div>
              <div
                className={`px-2.5 py-0.5 rounded-lg border font-black text-base sm:text-lg leading-tight tabular-nums tracking-tight ${
                  hud.doubleEnergy
                    ? 'border-fuchsia-400/80 bg-fuchsia-950/60 text-amber-200 animate-surge'
                    : hud.timeLimit && hud.timeLeft <= 15
                      ? 'border-rose-400/80 bg-rose-950/60 text-rose-200'
                      : 'border-slate-600/80 bg-slate-950/85 text-slate-100'
                }`}
              >
                {timeLabel}
              </div>
              <div className="flex items-center gap-1 mt-0.5 text-[9px] font-black tabular-nums leading-none">
                <span className="text-cyan-300">{hud.blue.crowns}</span>
                <span className="text-slate-600">:</span>
                <span className="text-rose-400">{hud.red.crowns}</span>
                {(hud.tripleEnergy || hud.doubleEnergy) && (
                  <span
                    className={`ml-1 px-1 rounded border text-[8px] ${
                      hud.tripleEnergy
                        ? 'bg-fuchsia-500/35 text-amber-100 border-amber-300/60'
                        : 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50'
                    }`}
                  >
                    {hud.tripleEnergy ? '×3' : '×2'}
                  </span>
                )}
                {hud.tiebreak ? (
                  <span className="ml-1 px-1 rounded bg-rose-500/25 text-rose-100 border border-rose-400/60 text-[8px]">
                    ТАЙ-БРЕЙК
                  </span>
                ) : hud.overtime ? (
                  <span className="ml-1 px-1 rounded bg-fuchsia-500/25 text-fuchsia-100 border border-fuchsia-400/60 text-[8px]">
                    ОВЕРТАЙМ
                  </span>
                ) : null}
              </div>
            </div>

            {/* Red Bot Citadel status + compact sound/pause icons */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <CrownCores count={hud.red.crowns} team="red" size="sm" />
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 flex items-center gap-1">
                  <span className="text-[8.5px] font-extrabold text-amber-200/85 tabular-nums">
                    Ур.{hud.red.towerLevel}
                  </span>
                  {onlineOpponentAvatar && <Avatar value={onlineOpponentAvatar} className="w-4 h-4" />}
                  <span className="truncate max-w-[96px]">
                    {onlineOpponent ??
                      (hud.mode === 'bot' || hud.mode === 'training'
                        ? 'ИИ'
                        : hud.mode === '2v2'
                          ? 'Соперники'
                          : 'Красные')}
                  </span>
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-950 border border-rose-500/35 overflow-hidden">
                <div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-rose-600 to-rose-300 transition-[width] duration-150"
                  style={{ width: `${redCitadelPct}%` }}
                />
              </div>
              <div className="text-[9px] font-bold text-slate-400 tabular-nums text-right mt-0.5">
                Цитадель: <span className="text-rose-200">{hud.red.citadelHp}</span>
              </div>
            </div>

            {/* Compact utility action controls */}
            <div className="flex flex-col gap-1 shrink-0 pl-0.5 border-l border-slate-700/60">
              {fullscreenSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="w-6 h-6 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                  title={isFullscreen ? 'Обычный режим' : 'На весь экран'}
                  aria-label="Полный экран"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="w-3 h-3">
                    {isFullscreen ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="w-6 h-6 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                title={hud.muted ? 'Включить звук' : 'Выключить звук'}
                aria-label="Звук"
              >
                <SoundIcon muted={hud.muted} className="w-3.5 h-3.5" />
              </button>
              {!isServerBattle && (
                <button
                  type="button"
                  onClick={() => {
                    if (!onlineRef.current) engineRef.current?.togglePause();
                  }}
                  className="w-6 h-6 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-black flex items-center justify-center cursor-pointer"
                  title="Пауза"
                  aria-label="Пауза"
                >
                  ❚❚
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* 2P TOP RED PLAYER DECK TRAY (rotates 180° for tabletop opposite-side play) */}
      {isLocal2P && (
        <div className="relative z-20 w-full shrink-0 mb-1">
          <PlayerTray
            team="red"
            player={hud.red}
            doubleEnergy={hud.doubleEnergy}
            tripleEnergy={hud.tripleEnergy}
            compact
            rotated={flipP2}
            keyHints={!flipP2 ? ['U', 'I', 'O', 'P'] : undefined}
            draggingSlot={draggingSlots.red}
            deniedSlot={deniedSlots.red}
            onCardPointerDown={handleCardPointerDown}
          />
          {/* Ultra-slim 2P shared telemetry strip right below Red's tray */}
          <div className="w-full max-w-[560px] mx-auto mt-1 flex items-center justify-between gap-1.5 rounded-lg border border-slate-700/65 bg-slate-950/88 px-2 py-1 text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <CrownCores count={hud.red.crowns} team="red" size="sm" />
              <div className="hidden sm:block flex-1 max-w-[74px] h-1.5 rounded-full bg-slate-900 border border-rose-500/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-rose-300 transition-[width] duration-150"
                  style={{ width: `${redCitadelPct}%` }}
                />
              </div>
              <span className="font-bold text-rose-300 tabular-nums text-[9px]">
                {hud.red.citadelHp}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`px-2 py-0.5 rounded font-black text-xs leading-none tabular-nums ${
                  hud.doubleEnergy
                    ? 'bg-fuchsia-500/30 text-amber-200 border border-fuchsia-400/60'
                    : 'bg-slate-900 text-slate-100 border border-slate-700'
                }`}
              >
                {timeLabel}
                {hud.tripleEnergy ? ' ×3' : hud.doubleEnergy ? ' ×2' : ''}
                {hud.tiebreak ? ' · ТБ' : hud.overtime ? ' · ОТ' : ''}
              </span>
              <button
                type="button"
                onClick={() => setFlipP2((v) => !v)}
                className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold leading-none cursor-pointer transition-colors ${
                  flipP2
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
                title="Перевернуть панель верхнего игрока на 180° (настольный режим / ПК)"
              >
                ↻ {flipP2 ? '180°' : 'ПК'}
              </button>
              {fullscreenSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="w-5 h-5 rounded border border-slate-700 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer"
                  aria-label="Полный экран"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className="w-2.5 h-2.5">
                    {isFullscreen ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="w-5 h-5 rounded border border-slate-700 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer"
                aria-label="Звук"
              >
                <SoundIcon muted={hud.muted} className="w-3 h-3" />
              </button>
              {!isServerBattle && (
                <button
                  type="button"
                  onClick={() => {
                    if (!onlineRef.current) engineRef.current?.togglePause();
                  }}
                  className="w-5 h-5 rounded border border-slate-700 bg-slate-900 text-slate-300 text-[8px] font-black flex items-center justify-center cursor-pointer"
                  aria-label="Пауза"
                >
                  ❚❚
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
              <span className="font-bold text-cyan-300 tabular-nums text-[9px]">
                {hud.blue.citadelHp}
              </span>
              <div className="hidden sm:block flex-1 max-w-[74px] h-1.5 rounded-full bg-slate-900 border border-cyan-500/35 overflow-hidden">
                <div
                  className="ml-auto h-full bg-gradient-to-l from-sky-600 to-cyan-300 transition-[width] duration-150"
                  style={{ width: `${blueCitadelPct}%` }}
                />
              </div>
              <CrownCores count={hud.blue.crowns} team="blue" size="sm" />
            </div>
          </div>
        </div>
      )}

      {/* CENTRAL ARENA VIEWPORT */}
      <main
        ref={stageRef}
        className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center"
      >
        {(opponentAway || teammateAway || !socketOnline) && onlineRef.current && (
          <div className="absolute top-1 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-amber-400/60 bg-amber-500/20 px-3 py-1 text-[10px] font-black text-amber-100 backdrop-blur-sm">
            {!socketOnline
              ? 'Переподключение…'
              : teammateAway
                ? 'Союзник отключился — за него играет ИИ'
                : 'Соперник отключился — за него играет ИИ'}
          </div>
        )}
        <div
          className="relative rounded-2xl overflow-hidden shadow-[0_0_50px_rgba(2,6,23,0.92),0_0_24px_rgba(56,189,248,0.12)] ring-1 ring-slate-600/45"
          style={{ width: canvasSize.w, height: canvasSize.h }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerLeave={() => {
              hoverRef.current.active = false;
            }}
            className="block w-full h-full touch-none cursor-crosshair"
          />

          <FieldRigs engineRef={engineRef} rendererRef={rendererRef} width={canvasSize.w} height={canvasSize.h} />
          <EmoteBubbleLayer bubbles={emoteBubbles} />

          {/* Compact desktop hotkey legend subtly floating outside the bridge lanes only when PC 2P upright mode is chosen */}
          {isLocal2P && !flipP2 && hud.phase === 'playing' && (
            <>
              <div className="hidden lg:block pointer-events-none absolute top-1.5 right-2 rounded bg-slate-950/65 px-1.5 py-0.5 text-[9px] font-semibold text-rose-200/80 border border-rose-400/25">
                U/I/O/P · ↑↓←→ · Enter
              </div>
              <div className="hidden lg:block pointer-events-none absolute bottom-1.5 right-2 rounded bg-slate-950/65 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-200/80 border border-cyan-400/25">
                1-4 · WASD · Space
              </div>
            </>
          )}
        </div>
      </main>

      {/* 2V2 ALLY RAIL — smaller, fixed-height, read-only view of the teammate's hand */}
      {showActiveHud && (hud.ally || hud.mode === '2v2') && (
        <div className="relative z-20 w-full shrink-0 mt-1" data-ally-rail>
          <div className="mx-auto mb-0.5 flex max-w-[500px] items-center justify-between px-2 text-[8px] font-black uppercase tracking-wider text-cyan-300/70">
            <span className="truncate">
              Союзник{onlineTeammate ? ` · ${onlineTeammate}` : ''}
            </span>
            <span className="text-slate-500">только просмотр</span>
          </div>
          {/* Reserved height: the ally rail never changes the arena scale. */}
          <div className="h-[var(--ally-tray-h)]">
            {hud.ally ? (
              <PlayerTray
                team="blue"
                player={hud.ally}
                doubleEnergy={hud.doubleEnergy}
                tripleEnergy={hud.tripleEnergy}
                compact
                ally
                readOnly
                draggingSlot={null}
                deniedSlot={null}
                onCardPointerDown={() => undefined}
              />
            ) : (
              <div className="mx-auto flex h-full w-full max-w-[500px] items-center justify-center rounded-lg border border-cyan-400/20 bg-[#081224]/88 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                Ожидаем данные союзника…
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM BLUE PLAYER DECK TRAY + battle emote controls */}
      {showActiveHud && (
        <div className="relative z-20 w-full shrink-0 mt-1">
          <div className="relative mx-auto w-full max-w-[560px]">
            <PlayerTray
              team="blue"
              player={hud.blue}
              doubleEnergy={hud.doubleEnergy}
              tripleEnergy={hud.tripleEnergy}
              compact={isLocal2P}
              showLevels={!isLocal2P}
              keyHints={!isLocal2P || !flipP2 ? ['1', '2', '3', '4'] : undefined}
              draggingSlot={draggingSlots.blue}
              deniedSlot={deniedSlots.blue}
              emoteControl={
                hud.phase === 'playing' ? (
                  <EmoteTriggerButton
                    cooldownLeft={emoteCooldownLeft}
                    nudgeKey={emoteNudge}
                    onTrigger={openEmotePicker}
                  />
                ) : undefined
              }
              extraControls={
                hud.phase === 'playing' ? (
                  <EmoteMuteButton muted={emoteMuted} onToggleMute={toggleEmoteMute} />
                ) : undefined
              }
              onCardPointerDown={handleCardPointerDown}
            />
            {emoteOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 cursor-default"
                  onClick={() => setEmoteOpen(false)}
                  aria-hidden="true"
                  data-emote-backdrop
                />
                <EmotePicker
                  emotes={emotePickerDeck}
                  phrases={[...EMOTE_PHRASES]}
                  onPickEmote={(id) => sendEmote('emote', id)}
                  onPickPhrase={(id) => sendEmote('phrase', id)}
                  className="absolute bottom-full left-0 z-40 mb-2 w-[min(340px,calc(100vw-1rem))]"
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* MAIN MENU — bottom-tab screen */}
      {hud.phase === 'menu' && (
        <div className="fixed inset-0 z-30 flex flex-col bg-[radial-gradient(circle_at_50%_38%,rgba(5,10,24,0.32)_0%,rgba(3,6,15,0.9)_100%)] backdrop-blur-[2px]">
          {menuTab !== 'decks' && (
            <div
              key={menuTab}
              className="menu-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2.5 pt-[max(0.625rem,var(--safe-t))] sm:px-4 sm:pt-[max(1rem,var(--safe-t))]"
            >
              <div className={`animate-tab-enter mx-auto w-full pb-3 ${MENU_PAGE_WIDTH[menuTab]}`}>
                {menuTab === 'battle' && (
                <>
                <div className="grid justify-center gap-3 lg:grid-cols-[minmax(0,540px)_minmax(300px,340px)] lg:items-start">
                <div className="flex flex-col rounded-3xl border border-cyan-400/30 bg-[#071022]/90 backdrop-blur-md px-4 sm:px-5 py-5 shadow-[0_24px_80px_rgba(0,0,0,0.78)]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <svg viewBox="0 0 80 80" className="w-12 h-12 shrink-0 drop-shadow-[0_0_18px_rgba(56,189,248,0.6)]">
                        <defs>
                          <linearGradient id="crestGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#fb7185" />
                            <stop offset="50%" stopColor="#e879f9" />
                            <stop offset="100%" stopColor="#22d3ee" />
                          </linearGradient>
                        </defs>
                        <polygon points="40,5 70,22 70,58 40,75 10,58 10,22" fill="#0b152b" stroke="url(#crestGrad2)" strokeWidth="3.2" />
                        <polygon points="40,18 54,40 40,62 26,40" fill="url(#crestGrad2)" />
                        <polygon points="40,25 47,40 40,54 33,40" fill="#ffffff" fillOpacity="0.72" />
                      </svg>
                      <div className="min-w-0">
                        <div className="text-[9px] font-black uppercase tracking-[0.24em] text-cyan-300/90">
                          Кибер-Фэнтези Арена
                        </div>
                        <h1 className="text-[20px] font-black tracking-tight text-white leading-none min-[360px]:text-[22px] sm:text-2xl">
                          TRASH <span className="bg-gradient-to-r from-cyan-300 via-sky-100 to-rose-300 bg-clip-text text-transparent">MANAL</span>
                        </h1>
                      </div>
                    </div>

                    {/* Settings hub: history, leaderboards and graphics */}
                    <button
                      type="button"
                      onClick={() => setShowSettings(true)}
                      className="group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#062246] bg-gradient-to-b from-[#5bcaff] via-[#1e93f2] to-[#0a58b8] text-white shadow-[0_4px_0_#062246,inset_0_2px_0_rgba(255,255,255,0.5)] transition-[filter,transform] duration-100 hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_#062246] cursor-pointer"
                      aria-label="Настройки"
                      title="Настройки"
                    >
                      <GearIcon className="h-5 w-5 transition-transform duration-300 group-hover:rotate-45" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowArenas(true)}
                    className="mt-3.5 w-full rounded-2xl border border-amber-300/35 bg-slate-950/80 hover:bg-slate-900/90 hover:border-amber-300/65 px-3 py-2 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: hud.arena.accent }}>
                            Арена {hud.arena.roman}
                            {hud.masterTier > 0 ? ` · M${hud.masterTier}` : ''}
                          </span>
                          {claimableMilestones.length > 0 && (
                            <span className="px-1.5 py-[1px] rounded bg-emerald-400 text-slate-950 text-[8px] font-black uppercase">
                              Капсула!
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-slate-100 truncate">{hud.arena.name}</div>
                      </div>
                      <div className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/16 border border-amber-300/45 text-amber-200 text-xs font-black tabular-nums">
                        <span>🏆</span>
                        <span>{hud.profile.trophies}</span>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-900 border border-slate-700/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-100 transition-[width] duration-300"
                          style={{ width: `${arenaProgress.pct}%` }}
                        />
                      </div>
                      <span className="text-[9.5px] font-bold text-slate-400 tabular-nums shrink-0">{arenaProgress.label}</span>
                    </div>
                  </button>

                  {account ? (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/20 px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-emerald-100 truncate">
                          {account.nick} <span className="text-emerald-300/70">#{account.tag}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Аккаунт синхронизирован · прогресс сохраняется</div>
                      </div>
                      <span className="text-[10px] font-black uppercase text-emerald-300">онлайн</span>
                    </div>
                  ) : battleMode === 'ranked' ? (
                    <button
                      type="button"
                      onClick={() => setPlayFlow('login')}
                      className="mt-3 w-full rounded-xl border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2 text-xs font-bold text-cyan-100 cursor-pointer"
                    >
                      Для рейтинга нужен аккаунт — войти или зарегистрироваться
                    </button>
                  ) : null}

                  <div className="mt-3 flex items-stretch gap-2">
                    <button
                      type="button"
                      disabled={!battleModeInfo.available}
                      onClick={handleBattleCta}
                      className={`flex-1 rounded-2xl py-4 font-black text-xl uppercase tracking-wide transition-all ${
                        battleModeInfo.available
                          ? 'bg-gradient-to-r from-cyan-400 via-sky-400 to-cyan-300 text-slate-950 shadow-[0_8px_30px_rgba(34,211,238,0.45)] hover:brightness-110 active:scale-[0.98] cursor-pointer'
                          : 'border border-slate-700 bg-slate-900/85 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {battleModeInfo.cta}
                    </button>

                    {/* Mode picker, attached to the right of the battle CTA */}
                    <button
                      type="button"
                      onClick={() => setShowModes(true)}
                      aria-label={`Выбрать режим боя. Сейчас: ${battleModeInfo.title}`}
                      aria-haspopup="dialog"
                      aria-expanded={showModes}
                      title="Выбрать режим боя"
                      className="group relative flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-[#062246] bg-gradient-to-b from-[#1b3f6b] via-[#0e2a4c] to-[#081a32] text-white shadow-[0_4px_0_#041421,inset_0_2px_0_rgba(120,220,255,0.25)] transition-all hover:border-cyan-400/50 hover:brightness-110 active:translate-y-[3px] active:shadow-[0_1px_0_#041421] cursor-pointer sm:w-[72px]"
                    >
                      <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/2 rounded-t-xl bg-gradient-to-b from-white/15 to-transparent" />
                      <span className="relative text-xl leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]">
                        {battleModeInfo.icon}
                      </span>
                      <span className="relative text-[8px] font-black uppercase tracking-wide text-cyan-200">
                        Режим
                      </span>
                      <span className="absolute right-1 top-0.5 text-[10px] leading-none text-cyan-300/80">▾</span>
                    </button>
                  </div>
                  <p
                    className={`mt-1.5 text-center text-[10px] font-semibold ${
                      battleModeInfo.available ? 'text-slate-400' : 'text-amber-200/90'
                    }`}
                  >
                    {battleModeInfo.hint}
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowArenas(true)}
                      className="flex-1 py-2 rounded-xl border border-slate-700/80 bg-slate-900/75 hover:bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Арены {claimableMilestones.length > 0 ? `· ${claimableMilestones.length}` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      className="w-10 py-2 rounded-xl border border-slate-700/80 bg-slate-900/75 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
                      aria-label="Звук"
                    >
                      <SoundIcon muted={hud.muted} className="w-4 h-4" />
                    </button>
                    {fullscreenSupported && (
                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="w-10 py-2 rounded-xl border border-slate-700/80 bg-slate-900/75 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
                        title={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-4 h-4">
                          {isFullscreen ? (
                            <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                          ) : (
                            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                          )}
                        </svg>
                      </button>
                    )}
                  </div>
                </div>

                <aside className="hidden flex-col gap-3 lg:flex">
                  <div className="rounded-3xl border border-slate-700/60 bg-[#071022]/88 p-4 backdrop-blur-md shadow-[0_18px_50px_rgba(0,0,0,0.5)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                        Ваш прогресс
                      </span>
                      <span
                        className="rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase"
                        style={{
                          color: hud.arena.accent,
                          borderColor: `${hud.arena.accent}66`,
                          backgroundColor: `${hud.arena.accent}14`,
                        }}
                      >
                        Арена {hud.arena.roman}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-end justify-between gap-2">
                      <div className="flex items-baseline gap-1 text-2xl font-black leading-none text-amber-200 tabular-nums">
                        <span className="text-lg">🏆</span>
                        {hud.profile.trophies}
                      </div>
                      <div className="text-right text-[10px] font-bold leading-tight text-slate-400">
                        рекорд <span className="text-slate-200 tabular-nums">{hud.profile.bestTrophies}</span>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full border border-slate-700/70 bg-slate-900">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-100 transition-[width] duration-300"
                          style={{ width: `${arenaProgress.pct}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[9px] font-bold tabular-nums text-slate-400">
                        {arenaProgress.label}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                      {[
                        { label: 'Победы', value: hud.profile.wins, tone: 'text-emerald-300' },
                        { label: 'Поражения', value: hud.profile.losses, tone: 'text-rose-300' },
                        { label: 'Винрейт', value: `${winrate}%`, tone: 'text-amber-200' },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-xl border border-slate-700/60 bg-slate-950/60 px-1 py-1.5"
                        >
                          <div className={`text-sm font-black tabular-nums ${stat.tone}`}>{stat.value}</div>
                          <div className="text-[8px] font-bold uppercase tracking-wide text-slate-500">
                            {stat.label}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-700/60 bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
                      <span className="font-bold text-slate-400">Монеты</span>
                      <span className="font-black tabular-nums text-amber-200">🪙 {hud.profile.coins}</span>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-slate-700/60 bg-[#071022]/88 p-4 backdrop-blur-md shadow-[0_18px_50px_rgba(0,0,0,0.5)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                        Боевая колода
                      </span>
                      <button
                        type="button"
                        onClick={() => setMenuTab('decks')}
                        className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-black uppercase text-cyan-200 transition-colors hover:bg-cyan-500/20 cursor-pointer"
                      >
                        Изменить
                      </button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                      {hud.decks.blue.map((cardId, index) => (
                        <div
                          key={`${cardId}-${index}`}
                          className="relative flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-lg border border-cyan-500/25 bg-slate-950/70 p-0.5"
                        >
                          <UnitRig cardId={cardId} mode="thumb" team="blue" className="rig-thumb h-full w-full" />
                          <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/85 px-0.5 text-center text-[8px] font-bold leading-[13px] text-slate-200">
                            {CARDS[cardId].name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
                </div>
                <ChestSlots
                  api={accountRef.current?.api ?? null}
                  onRequireAuth={() => setPlayFlow('login')}
                  onSessionRefresh={() => void refreshSession()}
                  onGoShop={() => setMenuTab('shop')}
                />
                </>
              )}

              {menuTab === 'friends' && (
                <FriendsPanel
                  api={accountRef.current?.api ?? null}
                  onRequireAuth={() => setPlayFlow('login')}
                  onSessionRefresh={() => void refreshSession()}
                  onInvite={(userId, mode) => {
                    sound.unlock();
                    setInviteMode(mode);
                    setInviteTarget(userId);
                    setPlayFlow('battle');
                  }}
                />
              )}

              {menuTab === 'shop' && (
                <ShopPanel
                  api={accountRef.current?.api ?? null}
                  onRequireAuth={() => setPlayFlow('login')}
                  onSessionRefresh={() => void refreshSession()}
                />
              )}

              {menuTab === 'profile' && (
                <ProfilePanel
                  api={accountRef.current?.api ?? null}
                  account={account}
                  profile={hud.profile}
                  deck={hud.decks.blue}
                  onRequireAuth={() => setPlayFlow('login')}
                  onLogout={() => {
                    void accountRef.current?.api.logout().catch(() => undefined);
                    clearStoredSession();
                    accountRef.current = null;
                    setAccount(null);
                    setDeckSlots([]);
                  }}
                />
              )}
              </div>
            </div>
          )}

          {menuTab === 'decks' && (
            <div className="flex min-h-0 w-full flex-1 px-2 pb-[max(0.5rem,var(--safe-b))] pt-[max(0.5rem,var(--safe-t))] sm:px-3 sm:pt-[max(0.75rem,var(--safe-t))] md:pb-1">
              <DeckModal
                embedded
                decks={hud.decks}
                profile={hud.profile}
                presets={deckSlots}
                activeSlot={activeSlot}
                onSelectPreset={selectDeckPreset}
                onCreatePreset={createDeckPreset}
                onSaveDeck={(team, deck) => {
                  engineRef.current?.setTeamDeck(team, deck);
                  if (team === 'blue' && accountRef.current) {
                    void accountRef.current.api
                      .saveDeck(activeSlot, `Колода ${activeSlot + 1}`, deck)
                      .then((result) => {
                        setDeckSlots((prev) =>
                          [...prev.filter((entry) => entry.slot !== activeSlot), result.deck].sort(
                            (a, b) => a.slot - b.slot
                          )
                        );
                      })
                      .catch(() => undefined);
                  }
                }}
                onUpgradeCard={(cardId) => {
                  const ok = engineRef.current?.upgradeCard(cardId) ?? false;
                  if (ok) upgradeOnServer(cardId);
                  return ok;
                }}
                onClose={() => setMenuTab('battle')}
              />
            </div>
          )}

          {/* Persistent bottom dock — hidden only in the mobile deck editor */}
          <nav
            className={`relative z-40 shrink-0 px-2 pt-1 sm:px-4 ${
              menuTab === 'decks' ? 'hidden md:block' : ''
            }`}
            style={{
              paddingLeft: 'max(0.5rem, var(--safe-l))',
              paddingRight: 'max(0.5rem, var(--safe-r))',
              paddingBottom: 'max(0.5rem, var(--nav-safe))',
            }}
            aria-label="Основная навигация"
          >
            <div className="mx-auto w-full max-w-[560px] sm:max-w-[620px]">
              <div className="relative rounded-2xl border border-slate-700/70 bg-[#060d1d]/95 p-1 shadow-[0_-10px_34px_rgba(0,0,0,0.55)] backdrop-blur-xl">
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 shadow-[0_0_18px_rgba(34,211,238,0.16)] transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none"
                    style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
                  />
                  <div className="relative z-10 grid grid-cols-5">
                    {MENU_TABS.map((tab) => {
                      const active = menuTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setMenuTab(tab.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`group flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 transition-[color,transform] duration-200 active:scale-[0.96] cursor-pointer ${
                            active ? 'text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <span
                            className={`flex items-center justify-center transition-transform duration-200 ${
                              tab.primary
                                ? 'h-7 w-7 rounded-full bg-gradient-to-br from-cyan-400 to-sky-500 text-[15px] shadow-[0_0_16px_rgba(34,211,238,0.35)] sm:h-8 sm:w-8 sm:text-base'
                                : 'h-6 text-lg'
                            } ${active ? 'scale-110' : 'group-hover:scale-105'} ${
                              tab.primary && active ? 'animate-dock-pulse ring-2 ring-cyan-200/60' : ''
                            }`}
                          >
                            {tab.icon}
                          </span>
                          <span className="max-w-full truncate text-[9px] font-black uppercase leading-none tracking-wide sm:text-[10px]">
                            {tab.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </nav>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/72 backdrop-blur-sm p-4">
          <div className="w-full max-w-[310px] rounded-2xl border border-slate-700 bg-[#081226]/95 p-5 text-center shadow-2xl">
            <h2 className="text-xl font-black tracking-wide uppercase text-white mb-4">Пауза</h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 rounded-xl bg-cyan-400 hover:brightness-110 text-slate-950 font-black text-sm uppercase tracking-wide cursor-pointer"
              >
                Продолжить
              </button>
              <button
                type="button"
                onClick={() => setShowDeck(true)}
                className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Колода
              </button>
              {hud.mode === 'training' && (
                <button
                  type="button"
                  onClick={() => setShowTraining(true)}
                  className="w-full py-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold text-sm cursor-pointer"
                >
                  Настройки тренировки
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (hud.mode === 'training' && lastTrainingOptions) startTraining(lastTrainingOptions);
                  else startMatch(hud.mode);
                }}
                className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Начать заново
              </button>
              <button
                type="button"
                onClick={() => leaveMatchToMenu()}
                className="w-full py-2.5 rounded-xl border border-rose-500/35 bg-rose-950/35 hover:bg-rose-950/60 text-rose-200 font-bold text-sm cursor-pointer"
              >
                В главное меню
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MATCH OVER OVERLAY */}
      {hud.phase === 'gameover' && hud.result && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/76 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-[380px] rounded-3xl border border-cyan-400/30 bg-[#081226]/96 p-5 text-center shadow-[0_24px_80px_rgba(0,0,0,0.82)] my-auto">
            {hud.mode === 'local2p' && flipP2 && (
              <div className={`rotate-180 text-sm font-black uppercase tracking-wider mb-2.5 pb-2 border-t border-slate-800 ${winnerInfo.color}`}>
                {winnerInfo.title} · {hud.result.redCrowns} : {hud.result.blueCrowns}
              </div>
            )}

            <div className={`text-3xl font-black uppercase tracking-tight ${winnerInfo.color}`}>
              {winnerInfo.title}
            </div>
            <p className="text-xs font-medium text-slate-300 mt-0.5">{hud.result.reason}</p>

            {/* Destroyed reactor core crowns tally */}
            <div className="mt-3 flex items-center justify-center gap-4 rounded-2xl border border-slate-800 bg-slate-950/80 py-2.5 px-4">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-black uppercase text-cyan-300">
                  {hud.mode === 'bot' || hud.mode === 'online' || hud.mode === '2v2' || hud.mode === 'training' ? 'Вы' : 'Синие'}
                </span>
                <CrownCores count={hud.result.blueCrowns} team="blue" size="lg" />
              </div>
              <div className="text-2xl font-black tabular-nums text-slate-200">
                {hud.result.blueCrowns} <span className="text-slate-600">:</span> {hud.result.redCrowns}
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-black uppercase text-rose-400">
                  {hud.mode === 'bot' || hud.mode === 'training' ? 'ИИ' : hud.mode === 'online' || hud.mode === '2v2' ? 'Соперник' : 'Красные'}
                </span>
                <CrownCores count={hud.result.redCrowns} team="red" size="lg" />
              </div>
            </div>

            {chestDrop && (
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-amber-300/45 bg-amber-400/10 p-2.5 text-left">
                <ChestArt tier={chestDrop.tier} className="h-16 w-16 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[9px] font-black uppercase tracking-[0.18em] text-amber-200/80">
                    Получен сундук
                  </div>
                  <div className="truncate text-sm font-black text-amber-100">
                    {CHEST_TIERS[chestDrop.tier].name}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    Откройте вкладку «Бой», чтобы забрать награды
                  </div>
                </div>
              </div>
            )}

            {/* Ranked trophy delta & card duplicate drops (vs Bot) */}
            {hud.result.reward && (() => {
              const rw = hud.result.reward;
              const promotedArena = ARENAS[rw.newArenaIndex];
              const deltaText =
                rw.trophyDelta > 0 ? `+${rw.trophyDelta}` : `${rw.trophyDelta}`;
              const deltaTone =
                rw.trophyDelta > 0
                  ? 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15'
                  : rw.trophyDelta < 0
                    ? 'text-rose-300 border-rose-400/50 bg-rose-500/15'
                    : 'text-amber-200 border-amber-400/40 bg-amber-500/12';

              return (
                <div className="mt-3 rounded-2xl border border-amber-300/30 bg-slate-950/82 p-3 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-lg border text-xs font-black tabular-nums ${deltaTone}`}>
                        {deltaText} 🏆
                      </span>
                      {rw.streakBonus > 0 && (
                        <span className="text-[10px] font-extrabold text-amber-300 tabular-nums">
                          🔥+{rw.streakBonus}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowArenas(true)}
                      className="text-[11px] font-black text-amber-200 hover:underline tabular-nums cursor-pointer"
                    >
                      🏆 {rw.newTrophies} · Арена {promotedArena.roman}
                    </button>
                  </div>

                  {/* Progress meter toward next 150-trophy arena */}
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-900 border border-slate-700/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-100"
                        style={{ width: `${arenaProgress.pct}%` }}
                      />
                    </div>
                    <span className="text-[9px] font-bold text-slate-400 tabular-nums">
                      {arenaProgress.label}
                    </span>
                  </div>

                  {/* Arena transition alert */}
                  {rw.arenaChanged === 'up' && (
                    <button
                      type="button"
                      onClick={() => setShowArenas(true)}
                      className="mt-2 w-full py-1.5 px-2.5 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-500/24 to-fuchsia-500/20 text-center cursor-pointer hover:brightness-110 transition-all"
                    >
                      <div className="text-[9.5px] font-black uppercase tracking-widest text-amber-200">
                        Новая арена открыта!
                      </div>
                      <div className="text-xs font-black text-white">
                        Арена {promotedArena.roman}: {promotedArena.name}
                        {rw.unlockedMilestone !== null ? ' · Забрать капсулу →' : ''}
                      </div>
                    </button>
                  )}
                  {rw.arenaChanged === 'down' && (
                    <div className="mt-2 py-1 px-2.5 rounded-lg border border-rose-500/35 bg-rose-950/30 text-[10.5px] font-bold text-rose-200 text-center">
                      Понижение: Арена {promotedArena.roman} — {promotedArena.name}
                    </div>
                  )}

                  {/* Earned duplicate card rewards */}
                  <div className="mt-2.5">
                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5 text-center">
                      Полученные карточки
                    </div>
                    <div
                      className={`grid gap-2 ${
                        rw.cards.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {rw.cards.map((cr, idx) => (
                        <div
                          key={cr.cardId}
                          style={{ animationDelay: `${idx * 75}ms` }}
                          className={`animate-reward-pop relative flex flex-col items-center rounded-xl border bg-slate-900/90 py-1.5 px-1 ${
                            cr.canUpgradeNow
                              ? 'border-emerald-400/75 shadow-[0_0_12px_rgba(52,211,153,0.22)]'
                              : 'border-slate-700/80'
                          }`}
                        >
                          <UnitRig mode="thumb" cardId={cr.cardId} team="blue" className="w-9 h-9" />
                          <span className="text-[10px] font-bold text-slate-200 truncate w-full text-center mt-0.5">
                            {CARDS[cr.cardId].name}
                          </span>
                          <span className="text-[11px] font-black text-emerald-300 tabular-nums leading-tight">
                            +{cr.amount}
                          </span>
                          {cr.canUpgradeNow && (
                            <span className="absolute -top-1.5 -right-1.5 px-1 rounded bg-emerald-400 text-slate-950 text-[8px] font-black shadow">
                              ↑
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Compact side-by-side summary stats */}
            <div className="mt-2.5 rounded-xl border border-slate-800/90 bg-slate-900/55 divide-y divide-slate-800/80 text-[11px] tabular-nums">
              {[
                {
                  label: 'Урон башням',
                  b: hud.result.blueStats.towerDamage,
                  r: hud.result.redStats.towerDamage,
                },
                {
                  label: 'Сыграно карт',
                  b: hud.result.blueStats.cardsPlayed,
                  r: hud.result.redStats.cardsPlayed,
                },
                {
                  label: 'Сбито юнитов',
                  b: hud.result.blueStats.unitsDestroyed,
                  r: hud.result.redStats.unitsDestroyed,
                },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-3 items-center px-3 py-1">
                  <span className="text-left font-extrabold text-cyan-300">{row.b}</span>
                  <span className="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">
                    {row.label}
                  </span>
                  <span className="text-right font-extrabold text-rose-300">{row.r}</span>
                </div>
              ))}
            </div>

            {botReport && (
              <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-center text-xs font-bold text-emerald-100">
                Кубки: {botReport.trophyDelta >= 0 ? '+' : ''}
                {botReport.trophyDelta} · 🪙 +{botReport.coins} · новых карт: {botReport.cards}
              </div>
            )}

            {onlineEnd && (
              <div className="mt-3 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-center text-xs font-bold text-cyan-100">
                {hud.mode === '2v2'
                  ? '2×2 · без рейтинга и наград'
                  : onlineEnd.ranked
                    ? `Рейтинг: ${onlineEnd.trophyDelta >= 0 ? '+' : ''}${onlineEnd.trophyDelta} кубков · 🪙 +${onlineEnd.coins ?? 0}`
                    : 'Дружеский бой · рейтинг не изменился'}
                {onlineEnd.byForfeit ? ' · бой завершён досрочно' : ''}
              </div>
            )}

            {hud.mode === 'training' && (
              <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-center text-[11px] font-bold text-emerald-100">
                Тренировка · кубки, карты и монеты не начисляются
              </div>
            )}

            {hud.mode === 'training' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="min-w-[88px] flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  В меню
                </button>
                <button
                  type="button"
                  onClick={() => setShowTraining(true)}
                  className="min-w-[88px] flex-1 py-2.5 rounded-xl border border-emerald-400/55 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  Настройки
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (lastTrainingOptions) startTraining(lastTrainingOptions);
                    else setShowTraining(true);
                  }}
                  className="min-w-[88px] flex-[1.2] py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 active:scale-[0.98] text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wide shadow-[0_6px_24px_rgba(52,211,153,0.35)] cursor-pointer transition-all"
                >
                  Ещё раз
                </button>
              </div>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onlineRef.current) leaveMatchToMenu();
                    else engineRef.current?.returnToMenu();
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  В меню
                </button>
                {hud.mode === 'bot' && (
                  <button
                    type="button"
                    onClick={() => setShowDeck(true)}
                    className={`flex-1 py-2.5 rounded-xl border font-extrabold text-xs sm:text-sm cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                      upgradableCount > 0
                        ? 'border-emerald-400/75 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    <span>Карты</span>
                    {upgradableCount > 0 && (
                      <span className="px-1 rounded bg-emerald-400 text-slate-950 text-[9px] font-black">
                        ↑{upgradableCount}
                      </span>
                    )}
                  </button>
                )}
                {onlineRef.current ? (
                  <button
                    type="button"
                    onClick={() => exitOnline()}
                    className="flex-[1.35] py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-400 to-violet-400 hover:brightness-110 active:scale-[0.98] text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wide cursor-pointer transition-all"
                  >
                    В лобби
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => startMatch(hud.mode)}
                    className="flex-[1.35] py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 hover:brightness-110 active:scale-[0.98] text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wide shadow-[0_6px_24px_rgba(34,211,238,0.4)] cursor-pointer transition-all"
                  >
                    Реванш
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {incomingInvite && (
        <div className="fixed inset-x-2 top-2 z-[70] mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-fuchsia-400/60 bg-[#081124]/98 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.75)]">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
              Приглашение на дружеский бой
            </div>
            <div className="text-sm font-black text-white truncate">
              {incomingInvite.from ? `${incomingInvite.from.nick} #${incomingInvite.from.tag}` : 'Друг'}
            </div>
            <div className="text-[10px] font-black uppercase tracking-wide" style={{ color: getFriendlyMode(incomingInvite.friendlyMode).accent }}>
              {getFriendlyMode(incomingInvite.friendlyMode).name}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              setInviteTarget(null);
              setAcceptInviteId(incomingInvite.inviteId);
              setIncomingInvite(null);
              setPlayFlow('battle');
            }}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
          >
            Принять
          </button>
          <button
            type="button"
            onClick={() => {
              lobbySocketRef.current?.send({ t: 'battle.decline', inviteId: incomingInvite.inviteId });
              setIncomingInvite(null);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-600 text-slate-300 text-[10px] font-black uppercase cursor-pointer"
          >
            Отклонить
          </button>
        </div>
      )}

      {playFlow && (
        <PlayFlow
          apiBase={ONLINE_API_BASE}
          socketUrl={onlineSocketUrl()}
          mode={playFlow}
          inviteTo={inviteTarget ?? undefined}
          inviteMode={inviteMode}
          acceptInviteId={acceptInviteId ?? undefined}
          onClose={() => {
            setPlayFlow(null);
            setInviteTarget(null);
            setInviteMode('standard');
            setAcceptInviteId(null);
          }}
          onBattleStart={handleOnlineBattleStart}
          onSession={applyServerProfile}
        />
      )}

      {showSettings && hud.phase === 'menu' && (
        <SettingsPanel
          api={accountRef.current?.api ?? null}
          apiBase={ONLINE_API_BASE}
          quality={quality}
          onQualityChange={setQuality}
          muted={hud.muted}
          onToggleMute={() => engineRef.current?.toggleMute()}
          fullscreenSupported={fullscreenSupported}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onRequireAuth={() => {
            setShowSettings(false);
            setPlayFlow('login');
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showModes && hud.phase === 'menu' && (
        <BattleModeModal
          selected={battleMode}
          onSelect={chooseBattleMode}
          onClose={() => setShowModes(false)}
        />
      )}

      {showTraining &&
        (hud.phase === 'menu' ||
          (hud.phase === 'gameover' && hud.mode === 'training') ||
          (hud.phase === 'paused' && hud.mode === 'training')) && (
          <TrainingSetup
            playerDeck={hud.decks.blue}
            initial={lastTrainingOptions}
            onStart={startTraining}
            onClose={() => setShowTraining(false)}
          />
        )}

      {showDeck && (
        <DeckModal
          decks={hud.decks}
          profile={hud.profile}
          inMatch={hud.phase === 'paused'}
          onSaveDeck={(team, deck) => {
            engineRef.current?.setTeamDeck(team, deck);
            if (team === 'blue' && accountRef.current) {
              void accountRef.current.api.saveDeck(0, 'Основная', deck).catch(() => {
                // offline or expired session: keep the local copy
              });
            }
          }}
          onUpgradeCard={(cardId) => {
            const ok = engineRef.current?.upgradeCard(cardId) ?? false;
            if (ok) upgradeOnServer(cardId);
            return ok;
          }}
          onClose={() => setShowDeck(false)}
        />
      )}

      {showUnits && <UnitShowcase onClose={() => setShowUnits(false)} />}

      {showArenas && (
        <ArenasModal
          profile={hud.profile}
          onClaimMilestone={(idx) => claimMilestoneOnServer(idx)}
          onOpenDeck={() => setShowDeck(true)}
          onClose={() => setShowArenas(false)}
        />
      )}
    </div>
  );
}

export default App;
