import { GameEngine } from '../../src/game/engine';
import type { CardId, Difficulty, EffectEvent, PlayerStats, Team } from '../../src/game/types';
import type { MatchResult } from '../../src/game/types';
import { OnlineSoundRecorder } from './onlineAudio';
import {
  DEFAULT_EMOTE_DECK,
  EMOTE_COOLDOWN_MS,
  EMOTE_PHRASES,
  isValidEmotePayload,
} from '../../src/game/emotes';
import type {
  MatchEmoteWire,
  MatchState,
  PlayerStateWire,
  ProjectileState,
  TowerState,
  UnitState,
} from '../../src/game/net-protocol';

export type { MatchState, PlayerStateWire, ProjectileState, TowerState, UnitState };

export interface BattlePlayer {
  /** null for a bot seat. */
  userId: number | null;
  team: Team;
  seat: 0 | 1;
  deck: CardId[];
  levels: Record<CardId, number>;
  towerLevel: number;
  bot?: boolean;
}

export type BattleMode = 'ranked' | 'friendly' | '2v2' | 'bot';

export interface BattleResult {
  matchId: number;
  mode: BattleMode;
  ranked: boolean;
  /** Difficulty of the AI seat, used when settling a bot match. */
  difficulty?: Difficulty;
  winner: Team | 'draw';
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  byForfeit: boolean;
  blueStats: PlayerStats;
  redStats: PlayerStats;
  /** Decks actually used in this battle, for card-level balance telemetry. */
  decks: Record<Team, CardId[]>;
  /** Human-readable finish reason (overtime, tiebreaker, timeout...). */
  reason?: string;
}

export interface BattleOptions {
  matchId: number;
  mode: BattleMode;
  ranked: boolean;
  players: BattlePlayer[];
  difficulty?: Difficulty;
  onState: (userId: number, state: MatchState) => void;
  /** Optional raw path: lets the hub JSON-serialize one snapshot for all players. */
  onStateRaw?: (userId: number, payload: string) => void;
  /** Relays battle emotes/phrases to other human participants. */
  onEmote?: (userId: number, emote: MatchEmoteWire) => void;
  onEnd: (result: BattleResult) => void;
  tickMs?: number;
  now?: () => number;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * Authoritative 1v1 simulation. Runs the real GameEngine headless at 60 Hz and
 * broadcasts compact snapshots at ~20 Hz. Clients only send intents.
 */
export class Battle {
  public readonly matchId: number;
  public readonly mode: BattleMode;
  public readonly ranked: boolean;
  public readonly difficulty: Difficulty;
  private readonly engine: GameEngine;
  private readonly soundRecorder: OnlineSoundRecorder;
  private readonly players: BattlePlayer[];
  private readonly options: BattleOptions;
  private readonly botControlled = new Set<number>();
  private readonly lastEmoteAt = new Map<number, number>();
  private nextBotEmoteAt: number;
  private readonly now: () => number;
  private readonly timer: NodeJS.Timeout;
  private lastTickAt: number;
  private tick = 0;
  private ended = false;

  constructor(options: BattleOptions) {
    this.options = options;
    this.matchId = options.matchId;
    this.mode = options.mode;
    this.ranked = options.ranked;
    this.players = options.players;
    this.difficulty = options.difficulty ?? 'normal';
    this.now = options.now ?? Date.now;
    this.lastTickAt = this.now();
    // Bots occasionally react with a sticker or a quick phrase.
    this.nextBotEmoteAt = this.now() + 6500 + Math.random() * 5000;

    const blue = this.playerByTeamSeat('blue', 0);
    const red = this.playerByTeamSeat('red', 0);
    if (!blue || !red) throw new Error('battle requires both teams');

    const blueAlly = this.mode === '2v2' ? this.playerByTeamSeat('blue', 1) : undefined;
    const redAlly = this.mode === '2v2' ? this.playerByTeamSeat('red', 1) : undefined;

    this.soundRecorder = new OnlineSoundRecorder();
    this.engine = new GameEngine(() => {}, undefined, { audio: this.soundRecorder });
    this.engine.recordEffectEvents = true;
    this.engine.startPvpMatch(
      blue.deck,
      red.deck,
      blue.levels,
      red.levels,
      blue.towerLevel,
      red.towerLevel,
      {
        mode: this.mode === '2v2' ? '2v2' : 'online',
        allyDecks: this.mode === '2v2'
          ? { blue: blueAlly?.deck, red: redAlly?.deck }
          : undefined,
      }
    );
    this.engine.difficulty = this.difficulty;
    for (const player of this.players) {
      if (player.userId === null || player.bot) {
        this.engine.setSeatAi(player.team, player.seat, true);
      }
    }

    this.timer = setInterval(() => {
      try {
        this.loop();
      } catch (error) {
        console.error('[battle] loop failed', this.matchId, error);
        try {
          this.finish(this.fromMatchResult(this.engine.result!));
        } catch (finishError) {
          console.error('[battle] forced finish failed', this.matchId, finishError);
        }
      }
    }, options.tickMs ?? 16);
    this.broadcast();
  }

  public applyPlay(userId: number, slot: number, x: number, y: number): boolean {
    if (this.ended) return false;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player || this.botControlled.has(userId)) return false;
    const played = this.engine.tryPlayCard(player.team, slot, x, y, true, player.seat);
    // Confirmation must not wait for the next 30 Hz snapshot: send the new hand,
    // energy and spawn event immediately after the authoritative input.
    if (played) this.broadcast();
    return played;
  }

  public applySelect(userId: number, slot: number | null): void {
    if (this.ended) return;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player || this.botControlled.has(userId)) return;
    this.engine.selectSlot(player.team, slot, player.seat);
  }

  /** Relays a player's battle emote/phrase to the other humans. */
  public applyEmote(userId: number, kind: 'emote' | 'phrase', id: string): boolean {
    if (this.ended || this.engine.phase !== 'playing') return false;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player || this.botControlled.has(userId)) return false;
    if (!isValidEmotePayload(kind, id)) return false;
    const now = this.now();
    const previous = this.lastEmoteAt.get(userId) ?? 0;
    // Small tolerance under the client's 3s lock so latency doesn't reject a valid send.
    if (now - previous < EMOTE_COOLDOWN_MS - 250) return false;
    this.lastEmoteAt.set(userId, now);
    this.broadcastEmote(player.team, player.seat, kind, id, userId);
    return true;
  }

  private broadcastEmote(
    team: Team,
    seat: number,
    kind: 'emote' | 'phrase',
    id: string,
    exceptUserId?: number
  ): void {
    if (!this.options.onEmote) return;
    const message: MatchEmoteWire = { t: 'match.emote', kind, id, team, seat };
    for (const player of this.players) {
      if (player.userId === null) continue;
      if (exceptUserId !== undefined && player.userId === exceptUserId) continue;
      this.options.onEmote(player.userId, message);
    }
  }

  private maybeBotEmote(now: number): void {
    if (this.engine.phase !== 'playing') return;
    if (now < this.nextBotEmoteAt) return;
    const bots = this.players.filter((player) => player.userId === null || player.bot);
    if (bots.length === 0) {
      this.nextBotEmoteAt = now + 60_000;
      return;
    }
    const bot = bots[Math.floor(Math.random() * bots.length)];
    const phraseRoll = Math.random() < 0.26;
    const pool: readonly string[] = phraseRoll
      ? EMOTE_PHRASES.map((phrase) => phrase.id)
      : DEFAULT_EMOTE_DECK;
    const id = pool[Math.floor(Math.random() * pool.length)];
    this.broadcastEmote(bot.team, bot.seat, phraseRoll ? 'phrase' : 'emote', id);
    this.nextBotEmoteAt = now + 8500 + Math.random() * 6000;
  }

  /** Replaces a human seat with AI (2v2 disconnect) or gives control back. */
  public setBotControlled(userId: number, controlled: boolean): void {
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player) return;
    if (controlled) this.botControlled.add(userId);
    else this.botControlled.delete(userId);
    this.engine.setSeatAi(player.team, player.seat, controlled);
  }

  public forfeit(userId: number): void {
    if (this.ended) return;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player) return;

    if (this.mode === '2v2') {
      this.setBotControlled(userId, true);
      const humans = this.players.filter(
        (entry) => entry.team === player.team && entry.userId !== null && !entry.bot
      );
      const allHumansDisconnected =
        humans.length >= 2 &&
        humans.every((entry) => entry.userId !== null && this.botControlled.has(entry.userId));
      if (!allHumansDisconnected) return;
    }

    const winner: Team = player.team === 'blue' ? 'red' : 'blue';
    const snap = this.engine.getSnapshot();
    this.finish(
      {
        matchId: this.matchId,
        mode: this.mode,
        ranked: this.ranked,
        winner,
        difficulty: this.difficulty,
        blueCrowns: snap.blue.crowns,
        redCrowns: snap.red.crowns,
        duration: Math.round(this.engine.elapsed),
        byForfeit: true,
        blueStats: this.teamStats('blue'),
        redStats: this.teamStats('red'),
        decks: this.decks(),
      }
    );
  }

  public stop(): void {
    this.ended = true;
    clearInterval(this.timer);
  }

  public participants(): Array<{ userId: number; team: Team; seat: 0 | 1 }> {
    return this.players
      .filter((player): player is BattlePlayer & { userId: number } => player.userId !== null)
      .map((player) => ({ userId: player.userId, team: player.team, seat: player.seat }));
  }

  public snapshot(): MatchState {
    const hud = this.engine.getSnapshot();
    const wire = (team: 'blue' | 'red', seat: 0 | 1): PlayerStateWire => {
      const seatState = this.engine.seats[team][seat];
      const fallback = team === 'blue' ? hud.blue : hud.red;
      return {
        energy: round1(seatState?.energy ?? fallback.energy),
        maxEnergy: seatState?.maxEnergy ?? fallback.maxEnergy,
        hand: seatState?.hand ?? fallback.hand,
        next: seatState?.queue[0] ?? fallback.nextCard,
        crowns: fallback.crowns,
        citadelHp: fallback.citadelHp,
        selectedSlot: seatState?.selectedSlot ?? null,
      };
    };

    return {
      t: 'match.state',
      matchId: this.matchId,
      tick: this.tick,
      timeLeft: round1(this.engine.timeLeft),
      doubleEnergy: this.engine.doubleEnergy,
      overtime: this.engine.overtime,
      tripleEnergy: this.engine.tripleEnergy,
      tiebreak: this.engine.tiebreak,
      phase: this.engine.phase,
      blue: wire('blue', 0),
      red: wire('red', 0),
      blue2: this.engine.seats.blue.length > 1 ? wire('blue', 1) : undefined,
      red2: this.engine.seats.red.length > 1 ? wire('red', 1) : undefined,
      units: this.engine.units.map((u) => ({
        id: u.id,
        c: u.cardId,
        tm: u.team,
        x: round1(u.x),
        y: round1(u.y),
        hp: Math.round(u.hp),
        mx: Math.round(u.maxHp),
        a: round1(u.angle),
        d: round1(u.deployTimer),
        w: round1(u.walkPhase),
        f: round1(u.freezeTimer),
        st: round1(u.stunTimer),
        s: u.stealthed ? 1 : 0,
        aa: round1(u.attackAnim),
        b: u.isBuilding ? 1 : 0,
        lv: u.level,
        hf: round1(u.hitFlash),
        ht: round1(u.hasteTimer),
        sw: round1(u.slowTimer),
        cr: round1(u.chargeRatio),
        sp: round1(u.spawnPulse),
        lt: round1(u.lifeTimer),
        ml: round1(u.maxLife),
        stm: round1(u.spawnTimer),
        spi: round1(u.spawnInterval),
      })),
      towers: this.engine.towers.map((t) => ({
        id: t.id,
        tm: t.team,
        sl: t.slot,
        hp: Math.round(t.hp),
        mx: Math.round(t.maxHp),
        ac: t.active ? 1 : 0,
        ds: t.destroyed ? 1 : 0,
        lv: t.level,
        a: round1(t.aimAngle),
        st: round1(t.stunTimer),
        f: round1(t.freezeTimer),
        sw: round1(t.slowTimer),
        ht: round1(t.hasteTimer),
        rc: round1(t.recoil),
        hf: round1(t.hitFlash),
        aw: round1(t.awakenProgress),
      })),
      events: [
        ...this.engine.effectEvents.splice(0, 80),
        // World SFX decided by the authoritative simulation, replayed by clients.
        ...this.soundRecorder.drain().map((cue): EffectEvent => ({ k: 's', cue })),
      ],
      bombs: this.engine.bombs.map((bomb) => ({
        id: bomb.id,
        tm: bomb.team,
        x: round1(bomb.x),
        y: round1(bomb.y),
        timer: round1(bomb.timer),
        dur: bomb.duration,
        r: bomb.radius,
        d: bomb.damage,
      })),
      projectiles: this.engine.projectiles.map((p) => ({
        id: p.id,
        k: p.kind,
        tm: p.team,
        x: round1(p.x),
        y: round1(p.y),
        a: round1(p.angle),
        tx: round1(p.targetX),
        ty: round1(p.targetY),
      })),
      hasteZones: this.engine.hasteZones.map((zone) => ({
        id: zone.id,
        tm: zone.team,
        x: round1(zone.x),
        y: round1(zone.y),
        r: round1(zone.radius),
        timer: round1(zone.timer),
        dur: zone.duration,
        phase: round1(zone.phase),
      })),
      banner: this.engine.banner ? { ...this.engine.banner } : null,
      shake: round1(this.engine.shakeMag),
      surgeFlash: round1(this.engine.surgeFlash),
    };
  }

  private loop(): void {
    if (this.ended) return;
    const now = this.now();
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTickAt) / 1000));
    this.lastTickAt = now;

    this.engine.step(dt);
    this.tick += 1;

    // ~31 snapshots per second instead of ~21: lower input-to-screen latency
    if (this.tick % 2 === 0) this.broadcast();
    this.maybeBotEmote(now);

    if (this.engine.phase === 'gameover' && this.engine.result) {
      this.finish(this.fromMatchResult(this.engine.result));
    }
  }

  private fromMatchResult(result: MatchResult): BattleResult {
    return {
      matchId: this.matchId,
      mode: this.mode,
      ranked: this.ranked,
      difficulty: this.difficulty,
      winner: result.winner,
      blueCrowns: result.blueCrowns,
      redCrowns: result.redCrowns,
      duration: result.durationPlayed,
      byForfeit: false,
      blueStats: this.teamStats('blue'),
      redStats: this.teamStats('red'),
      decks: this.decks(),
      reason: result.reason,
    };
  }

  private teamStats(team: Team): PlayerStats {
    const total: PlayerStats = {
      cardsPlayed: 0,
      energySpent: 0,
      towerDamage: 0,
      unitsDestroyed: 0,
      byCard: {},
    };
    for (const player of this.engine.seats[team] ?? []) {
      total.cardsPlayed += player.stats.cardsPlayed;
      total.energySpent += player.stats.energySpent;
      total.towerDamage += player.stats.towerDamage;
      total.unitsDestroyed += player.stats.unitsDestroyed;
      for (const [cardId, stats] of Object.entries(player.stats.byCard)) {
        if (!stats) continue;
        const id = cardId as CardId;
        const current = (total.byCard[id] ??= { plays: 0, elixir: 0 });
        current.plays += stats.plays;
        current.elixir += stats.elixir;
      }
    }
    return total;
  }

  private decks(): Record<Team, CardId[]> {
    return {
      blue: this.players.find((player) => player.team === 'blue')?.deck ?? [],
      red: this.players.find((player) => player.team === 'red')?.deck ?? [],
    };
  }

  private finish(result: BattleResult): void {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    try {
      this.broadcast();
    } catch (error) {
      console.error('[battle] final broadcast failed', this.matchId, error);
    }
    this.options.onEnd(result);
  }

  private broadcast(): void {
    const state = this.snapshot();
    if (this.options.onStateRaw) {
      const payload = JSON.stringify(state);
      for (const player of this.players) {
        if (player.userId !== null) this.options.onStateRaw(player.userId, payload);
      }
      return;
    }
    for (const player of this.players) {
      if (player.userId !== null) this.options.onState(player.userId, state);
    }
  }

  private playerByTeamSeat(team: Team, seat: 0 | 1): BattlePlayer | undefined {
    return this.players.find((player) => player.team === team && player.seat === seat);
  }
}
