import type { CardRole, GameAudio, SoundCue, Team } from '../../src/game/types';

/**
 * Headless audio sink for the authoritative battle engine.
 *
 * The server runs the real simulation, so it decides every shot and explosion,
 * but it has no speakers. This recorder captures the world sounds the engine
 * would have played and queues them for the next snapshot. Online clients then
 * replay exactly the same SFX as a local match, including sounds produced by
 * the opponent and by the AI.
 */
export class OnlineSoundRecorder implements GameAudio {
  private cues: SoundCue[] = [];

  /** Returns and clears the cues accumulated since the previous snapshot. */
  public drain(): SoundCue[] {
    if (this.cues.length === 0) return [];
    const drained = this.cues;
    this.cues = [];
    return drained;
  }

  private emit(cue: SoundCue): void {
    // Keep the payload bounded; the client already rate-limits identical cues.
    if (this.cues.length >= 48) this.cues.shift();
    this.cues.push(cue);
  }

  // --- world sounds: recorded and replayed by clients -------------------
  public playDeploy(team: Team, role: CardRole): void {
    this.emit({ id: 'deploy', team, role });
  }
  public playMelee(): void {
    this.emit({ id: 'melee' });
  }
  public playHeal(): void {
    this.emit({ id: 'heal' });
  }
  public playDroneZap(): void {
    this.emit({ id: 'droneZap' });
  }
  public playGolemSlam(): void {
    this.emit({ id: 'golemSlam' });
  }
  public playArrow(): void {
    this.emit({ id: 'arrow' });
  }
  public playAirShot(): void {
    this.emit({ id: 'airShot' });
  }
  public playTowerShot(heavy = false): void {
    this.emit({ id: 'towerShot', heavy });
  }
  public playPylonZap(): void {
    this.emit({ id: 'pylonZap' });
  }
  public playOrbLaunch(): void {
    this.emit({ id: 'orbLaunch' });
  }
  public playOrbExplode(): void {
    this.emit({ id: 'orbExplode' });
  }
  public playWhirlwind(): void {
    this.emit({ id: 'whirlwind' });
  }
  public playFrostBolt(): void {
    this.emit({ id: 'frostBolt' });
  }
  public playFrostHit(): void {
    this.emit({ id: 'frostHit' });
  }
  public playFrostNova(): void {
    this.emit({ id: 'frostNova' });
  }
  public playIceShatter(): void {
    this.emit({ id: 'iceShatter' });
  }
  public playRailgun(): void {
    this.emit({ id: 'railgun' });
  }
  public playBombExplode(): void {
    this.emit({ id: 'bombExplode' });
  }
  public playFactorySpawn(): void {
    this.emit({ id: 'factorySpawn' });
  }
  public playHaste(): void {
    this.emit({ id: 'haste' });
  }
  public playTowerDestroy(isCitadel: boolean): void {
    this.emit({ id: 'towerDestroy', citadel: isCitadel });
  }
  public playCitadelAwaken(): void {
    this.emit({ id: 'citadelAwaken' });
  }
  public playDoubleEnergy(): void {
    this.emit({ id: 'doubleEnergy' });
  }
  public playUnitDeath(): void {
    this.emit({ id: 'unitDeath' });
  }

  // --- per-player / UI sounds: never broadcast --------------------------
  public unlock(): void {}
  public isMuted(): boolean {
    return true;
  }
  public setMuted(): void {}
  public toggleMute(): boolean {
    return true;
  }
  public playSelect(): void {}
  public playCantAfford(): void {}
  public playMatchStart(): void {}
  public playEnergyTick(): void {}
  public playVictory(): void {}
  public playDefeat(): void {}
  public playCardUpgrade(): void {}
  public playCapsuleOpen(): void {}
  public playArenaUp(): void {}
  public playCue(): void {}
}
