import { GameEngine } from '../../src/game/engine';
import type { CardId, PlayerStats, Team } from '../../src/game/types';
import type { MatchResult } from '../../src/game/types';
import type {
  MatchState,
  PlayerStateWire,
  ProjectileState,
  TowerState,
  UnitState,
} from '../../src/game/net-protocol';

export type { MatchState, PlayerStateWire, ProjectileState, TowerState, UnitState };

export interface BattlePlayer {
  userId: number;
  team: Team;
  deck: CardId[];
  levels: Record<CardId, number>;
  towerLevel: number;
}

export type BattleMode = 'ranked' | 'friendly';

export interface BattleResult {
  matchId: number;
  mode: BattleMode;
  ranked: boolean;
  winner: Team | 'draw';
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  byForfeit: boolean;
  blueStats: PlayerStats;
  redStats: PlayerStats;
  /** Decks actually used in this battle, for card-level balance telemetry. */
  decks: Record<Team, CardId[]>;
}

export interface BattleOptions {
  matchId: number;
  mode: BattleMode;
  ranked: boolean;
  players: BattlePlayer[];
  onState: (userId: number, state: MatchState) => void;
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
  private readonly engine: GameEngine;
  private readonly players: BattlePlayer[];
  private readonly options: BattleOptions;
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
    this.now = options.now ?? Date.now;
    this.lastTickAt = this.now();

    const blue = this.playerByTeam('blue');
    const red = this.playerByTeam('red');
    if (!blue || !red) throw new Error('battle requires both teams');

    this.engine = new GameEngine(() => {}, undefined, { audio: null });
    this.engine.recordEffectEvents = true;
    this.engine.startPvpMatch(
      blue.deck,
      red.deck,
      blue.levels,
      red.levels,
      blue.towerLevel,
      red.towerLevel
    );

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
    if (!player) return false;
    return this.engine.tryPlayCard(player.team, slot, x, y, true);
  }

  public applySelect(userId: number, slot: number | null): void {
    if (this.ended) return;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player) return;
    this.engine.selectSlot(player.team, slot);
  }

  public forfeit(userId: number): void {
    if (this.ended) return;
    const player = this.players.find((entry) => entry.userId === userId);
    if (!player) return;
    const winner: Team = player.team === 'blue' ? 'red' : 'blue';
    const snap = this.engine.getSnapshot();
    this.finish(
      {
        matchId: this.matchId,
        mode: this.mode,
        ranked: this.ranked,
        winner,
        blueCrowns: snap.blue.crowns,
        redCrowns: snap.red.crowns,
        duration: Math.round(this.engine.elapsed),
        byForfeit: true,
        blueStats: { ...this.engine.players.blue.stats },
        redStats: { ...this.engine.players.red.stats },
        decks: this.decks(),
      }
    );
  }

  public stop(): void {
    this.ended = true;
    clearInterval(this.timer);
  }

  public participants(): Array<{ userId: number; team: Team }> {
    return this.players.map((player) => ({ userId: player.userId, team: player.team }));
  }

  public snapshot(): MatchState {
    const hud = this.engine.getSnapshot();
    const wire = (team: 'blue' | 'red'): PlayerStateWire => {
      const side = team === 'blue' ? hud.blue : hud.red;
      return {
        energy: round1(side.energy),
        hand: side.hand,
        next: side.nextCard,
        crowns: side.crowns,
        citadelHp: side.citadelHp,
        selectedSlot: side.selectedSlot,
      };
    };

    return {
      t: 'match.state',
      matchId: this.matchId,
      tick: this.tick,
      timeLeft: round1(this.engine.timeLeft),
      doubleEnergy: this.engine.doubleEnergy,
      overtime: this.engine.overtime,
      phase: this.engine.phase,
      blue: wire('blue'),
      red: wire('red'),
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
      })),
      events: this.engine.effectEvents.splice(0, 40),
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
      })),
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

    if (this.engine.phase === 'gameover' && this.engine.result) {
      this.finish(this.fromMatchResult(this.engine.result));
    }
  }

  private fromMatchResult(result: MatchResult): BattleResult {
    return {
      matchId: this.matchId,
      mode: this.mode,
      ranked: this.ranked,
      winner: result.winner,
      blueCrowns: result.blueCrowns,
      redCrowns: result.redCrowns,
      duration: result.durationPlayed,
      byForfeit: false,
      blueStats: { ...result.blueStats },
      redStats: { ...result.redStats },
      decks: this.decks(),
    };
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
    for (const player of this.players) this.options.onState(player.userId, state);
  }

  private playerByTeam(team: Team): BattlePlayer | undefined {
    return this.players.find((player) => player.team === team);
  }
}
