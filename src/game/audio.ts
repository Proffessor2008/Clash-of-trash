import type { CardRole, GameAudio, SoundCue, Team } from './types';
import type { EmoteSoundId } from './emotes';

class SoundEngine implements GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastPlayed = new Map<string, number>();

  constructor() {
    try {
      const saved = localStorage.getItem('reactor_arena_muted');
      if (saved === '1') this.muted = true;
    } catch {
      // Ignore storage access errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
    try {
      localStorage.setItem('reactor_arena_muted', value ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(value ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playSelect();
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.master = this.ctx.createGain();
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime);

      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);

      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.9);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ready(key: string, cooldownMs: number): AudioContext | null {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') {
      return null;
    }
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < cooldownMs) return null;
    this.lastPlayed.set(key, now);
    return this.ctx;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
    detune = 0
  ): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.detune.setValueAtTime(detune, t);
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    duration: number,
    gainPeak: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.01, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  public playSelect(): void {
    if (!this.ready('select', 40)) return;
    this.tone('triangle', 660, 990, 0.08, 0.14);
    this.tone('sine', 1320, 1580, 0.06, 0.06, 0.015);
  }

  public playCantAfford(): void {
    if (!this.ready('deny', 140)) return;
    this.tone('sawtooth', 175, 130, 0.09, 0.11);
    this.tone('sawtooth', 140, 102, 0.11, 0.11, 0.08);
  }

  public playDeploy(team: Team, role: CardRole): void {
    if (!this.ready(`deploy_${team}`, 55)) return;
    const pitchShift = team === 'blue' ? 1 : 0.92;
    if (role === 'building') {
      this.tone('triangle', 190 * pitchShift, 380 * pitchShift, 0.18, 0.2);
      this.tone('sine', 520 * pitchShift, 780 * pitchShift, 0.22, 0.14, 0.05);
      this.noise('bandpass', 900, 320, 2.2, 0.14, 0.12);
    } else if (role === 'troop') {
      this.tone('sine', 280 * pitchShift, 620 * pitchShift, 0.15, 0.18);
      this.tone('triangle', 560 * pitchShift, 840 * pitchShift, 0.16, 0.11, 0.03);
      this.noise('highpass', 1800, 3600, 1.0, 0.09, 0.06);
    }
  }

  /** Replays a world sound recorded by the authoritative server simulation. */
  public playCue(cue: SoundCue): void {
    switch (cue.id) {
      case 'deploy':
        this.playDeploy(cue.team ?? 'blue', cue.role ?? 'troop');
        break;
      case 'melee':
        this.playMelee();
        break;
      case 'heal':
        this.playHeal();
        break;
      case 'droneZap':
        this.playDroneZap();
        break;
      case 'golemSlam':
        this.playGolemSlam();
        break;
      case 'arrow':
        this.playArrow();
        break;
      case 'airShot':
        this.playAirShot();
        break;
      case 'towerShot':
        this.playTowerShot(cue.heavy === true);
        break;
      case 'pylonZap':
        this.playPylonZap();
        break;
      case 'orbLaunch':
        this.playOrbLaunch();
        break;
      case 'orbExplode':
        this.playOrbExplode();
        break;
      case 'whirlwind':
        this.playWhirlwind();
        break;
      case 'frostBolt':
        this.playFrostBolt();
        break;
      case 'frostHit':
        this.playFrostHit();
        break;
      case 'frostNova':
        this.playFrostNova();
        break;
      case 'iceShatter':
        this.playIceShatter();
        break;
      case 'railgun':
        this.playRailgun();
        break;
      case 'bombExplode':
        this.playBombExplode();
        break;
      case 'factorySpawn':
        this.playFactorySpawn();
        break;
      case 'haste':
        this.playHaste();
        break;
      case 'towerDestroy':
        this.playTowerDestroy(cue.citadel === true);
        break;
      case 'citadelAwaken':
        this.playCitadelAwaken();
        break;
      case 'doubleEnergy':
        this.playDoubleEnergy();
        break;
      case 'unitDeath':
        this.playUnitDeath();
        break;
    }
  }

  public playMelee(): void {
    if (!this.ready('melee', 75)) return;
    const v = 0.9 + Math.random() * 0.2;
    this.noise('bandpass', 1900 * v, 460 * v, 1.8, 0.09, 0.14);
    this.tone('triangle', 220 * v, 88 * v, 0.08, 0.12);
  }

  public playHeal(): void {
    if (!this.ready('heal', 240)) return;
    const v = 0.96 + Math.random() * 0.08;
    this.tone('sine', 523.25 * v, 783.99 * v, 0.22, 0.09);
    this.tone('sine', 783.99 * v, 1046.5 * v, 0.24, 0.06, 0.05);
    this.noise('highpass', 3400, 5200, 1.6, 0.05, 0.05);
  }

  public playDroneZap(): void {
    if (!this.ready('drone', 65)) return;
    const v = 0.85 + Math.random() * 0.35;
    this.tone('square', 980 * v, 420 * v, 0.045, 0.05);
  }

  public playGolemSlam(): void {
    if (!this.ready('golem', 140)) return;
    const v = 0.92 + Math.random() * 0.16;
    this.tone('sine', 128 * v, 38 * v, 0.28, 0.3);
    this.tone('triangle', 84 * v, 42 * v, 0.22, 0.18);
    this.noise('lowpass', 520, 120, 1.1, 0.2, 0.22);
  }

  public playArrow(): void {
    if (!this.ready('arrow', 65)) return;
    const v = 0.92 + Math.random() * 0.16;
    this.tone('triangle', 1120 * v, 480 * v, 0.085, 0.09);
    this.noise('highpass', 2600, 1400, 1.5, 0.05, 0.05);
  }

  public playAirShot(): void {
    if (!this.ready('air', 80)) return;
    const v = 0.94 + Math.random() * 0.14;
    this.tone('sawtooth', 780 * v, 310 * v, 0.09, 0.07);
    this.tone('sine', 1240 * v, 620 * v, 0.07, 0.06, 0.02);
  }

  public playTowerShot(heavy = false): void {
    if (!this.ready(heavy ? 'citadel' : 'tower', 70)) return;
    const base = heavy ? 520 : 680;
    const v = 0.95 + Math.random() * 0.1;
    this.tone('triangle', base * v, base * 0.42 * v, heavy ? 0.15 : 0.11, heavy ? 0.15 : 0.1);
    this.tone('sine', base * 1.5 * v, base * 0.95 * v, 0.08, 0.07);
  }

  public playPylonZap(): void {
    if (!this.ready('pylon', 85)) return;
    const v = 0.9 + Math.random() * 0.2;
    this.tone('sawtooth', 880 * v, 1420 * v, 0.06, 0.06);
    this.noise('bandpass', 2800, 1100, 3.0, 0.07, 0.08);
  }

  public playOrbLaunch(): void {
    if (!this.ready('orbLaunch', 120)) return;
    this.tone('sine', 240, 690, 0.28, 0.18);
    this.noise('bandpass', 600, 2200, 1.8, 0.34, 0.16);
  }

  public playOrbExplode(): void {
    if (!this.ready('orbBoom', 120)) return;
    this.tone('sine', 150, 32, 0.48, 0.38);
    this.tone('sawtooth', 110, 38, 0.32, 0.18);
    this.noise('lowpass', 1800, 160, 0.9, 0.42, 0.34);
    this.tone('triangle', 840, 260, 0.24, 0.14, 0.03);
  }

  public playWhirlwind(): void {
    if (!this.ready('whirl', 90)) return;
    const v = 0.92 + Math.random() * 0.16;
    this.noise('bandpass', 720 * v, 2600 * v, 2.2, 0.14, 0.18);
    this.noise('bandpass', 2400 * v, 620 * v, 2.0, 0.16, 0.15, 0.06);
    this.tone('triangle', 320 * v, 150 * v, 0.18, 0.12);
  }

  public playFrostBolt(): void {
    if (!this.ready('frostBolt', 80)) return;
    const v = 0.94 + Math.random() * 0.14;
    this.tone('sine', 1620 * v, 980 * v, 0.11, 0.09);
    this.tone('triangle', 2430 * v, 1740 * v, 0.09, 0.06, 0.012);
  }

  public playFrostHit(): void {
    if (!this.ready('frostHit', 85)) return;
    const v = 0.9 + Math.random() * 0.22;
    this.noise('highpass', 3200 * v, 1800 * v, 2.4, 0.09, 0.08);
    this.tone('sine', 1980 * v, 2640 * v, 0.08, 0.06);
  }

  public playFrostNova(): void {
    if (!this.ready('frostNova', 150)) return;
    this.tone('sine', 210, 62, 0.44, 0.28);
    this.noise('highpass', 4200, 1400, 1.5, 0.36, 0.22);
    const shimmer = [1046.5, 1318.5, 1567.98, 2093, 2637];
    shimmer.forEach((f, i) => {
      this.tone('sine', f, f * 0.94, 0.38, 0.08, i * 0.032);
    });
  }

  public playIceShatter(): void {
    if (!this.ready('iceBreak', 95)) return;
    this.noise('highpass', 3600, 5400, 2.2, 0.09, 0.09);
    this.tone('triangle', 2150, 1320, 0.07, 0.05);
  }

  public playRailgun(): void {
    if (!this.ready('railgun', 120)) return;
    this.tone('sawtooth', 1480, 92, 0.26, 0.22);
    this.tone('sine', 210, 38, 0.42, 0.34);
    this.tone('triangle', 2600, 680, 0.15, 0.14);
    this.noise('bandpass', 2800, 520, 1.4, 0.24, 0.24);
  }

  public playBombExplode(): void {
    if (!this.ready('bombBoom', 120)) return;
    this.tone('sine', 132, 34, 0.38, 0.34);
    this.tone('sawtooth', 98, 42, 0.26, 0.16);
    this.noise('lowpass', 1400, 140, 1.0, 0.34, 0.28);
  }

  public playFactorySpawn(): void {
    if (!this.ready('factorySpawn', 120)) return;
    this.tone('sine', 420, 740, 0.14, 0.1);
    this.tone('triangle', 630, 960, 0.14, 0.07, 0.045);
  }

  public playHaste(): void {
    if (!this.ready('haste', 120)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.tone('sine', n, n * 1.04, 0.28, 0.1, idx * 0.045);
      this.tone('triangle', n * 1.5, n * 1.52, 0.16, 0.04, idx * 0.045);
    });
  }

  public playTowerDestroy(isCitadel: boolean): void {
    if (!this.ready(isCitadel ? 'citadelBoom' : 'towerBoom', 160)) return;
    const dur = isCitadel ? 0.95 : 0.62;
    this.tone('sine', 135, 26, dur, isCitadel ? 0.46 : 0.38);
    this.tone('sawtooth', 96, 28, dur * 0.8, 0.22);
    this.noise('lowpass', 2400, 110, 0.8, dur * 0.88, 0.36);
    const shards = isCitadel ? [740, 587, 466, 370, 293] : [660, 494, 392];
    shards.forEach((f, i) => {
      this.tone('triangle', f, f * 0.55, 0.24, 0.12, 0.04 + i * 0.065);
    });
  }

  public playCitadelAwaken(): void {
    if (!this.ready('awaken', 400)) return;
    this.tone('sawtooth', 180, 360, 0.45, 0.12);
    this.tone('triangle', 360, 720, 0.48, 0.14, 0.08);
    this.tone('sine', 540, 1080, 0.38, 0.12, 0.16);
  }

  public playDoubleEnergy(): void {
    if (!this.ready('double', 800)) return;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, i) => {
      this.tone('triangle', f, f * 1.01, 0.58, 0.12, i * 0.055);
      this.tone('sine', f * 2, f * 2, 0.4, 0.06, i * 0.055 + 0.04);
    });
  }

  public playMatchStart(): void {
    if (!this.ready('start', 400)) return;
    this.tone('triangle', 392, 392, 0.22, 0.14, 0);
    this.tone('triangle', 523.25, 523.25, 0.22, 0.15, 0.09);
    this.tone('sine', 783.99, 790, 0.42, 0.18, 0.18);
  }

  public playUnitDeath(): void {
    if (!this.ready('udeath', 75)) return;
    const v = 0.85 + Math.random() * 0.3;
    this.noise('bandpass', 1400 * v, 380 * v, 1.5, 0.075, 0.07);
    this.tone('sine', 340 * v, 140 * v, 0.07, 0.06);
  }

  public playEnergyTick(): void {
    if (!this.ready('etick', 220)) return;
    this.tone('sine', 880, 1040, 0.045, 0.032);
  }

  public playVictory(): void {
    if (!this.ready('end', 500)) return;
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((f, i) => {
      this.tone('triangle', f, f, 0.42, 0.16, i * 0.11);
      this.tone('sine', f * 1.5, f * 1.5, 0.32, 0.07, i * 0.11 + 0.02);
    });
  }

  public playDefeat(): void {
    if (!this.ready('end', 500)) return;
    const melody = [440, 392, 349.23, 261.63];
    melody.forEach((f, i) => {
      this.tone('triangle', f, f * 0.98, 0.45, 0.14, i * 0.14);
    });
  }

  public playCardUpgrade(): void {
    this.unlock();
    if (!this.ready('upgrade', 120)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.015, 0.24, 0.14, i * 0.048);
      this.tone('sine', f * 2, f * 2.02, 0.18, 0.06, i * 0.048 + 0.015);
    });
    this.tone('sine', 220, 440, 0.16, 0.12, 0.18);
  }

  public playCapsuleOpen(): void {
    this.unlock();
    if (!this.ready('capsule', 180)) return;
    this.noise('bandpass', 900, 3200, 1.8, 0.18, 0.15);
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((f, i) => {
      this.tone('sine', f, f * 1.02, 0.34, 0.13, 0.06 + i * 0.055);
      this.tone('triangle', f * 1.5, f * 1.5, 0.22, 0.05, 0.06 + i * 0.055);
    });
  }


  /** Short synthesized voice for 2v2/battle emotes. Respects the global mute switch. */
  public playEmote(effect: EmoteSoundId): void {
    this.unlock();
    if (!this.ready(`emote:${effect}`, 140)) return;
    switch (effect) {
      case 'fanfare':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone('triangle', f, f, 0.24, 0.14, i * 0.07);
          this.tone('sine', f * 1.5, f * 1.5, 0.16, 0.05, i * 0.07 + 0.01);
        });
        break;
      case 'laugh':
        [520, 400, 520, 400, 520].forEach((f, i) => this.tone('triangle', f, f * 0.92, 0.09, 0.12, i * 0.1));
        break;
      case 'oops':
        this.tone('sine', 520, 300, 0.16, 0.12, 0);
        this.tone('sine', 330, 180, 0.22, 0.1, 0.12);
        break;
      case 'troll':
        this.tone('triangle', 392, 392, 0.12, 0.1, 0);
        this.tone('triangle', 466.16, 466.16, 0.16, 0.11, 0.13);
        this.tone('sine', 466.16, 440, 0.2, 0.08, 0.27);
        break;
      case 'rage':
        this.tone('sawtooth', 110, 65, 0.32, 0.09, 0);
        this.noise('lowpass', 320, 140, 1.2, 0.3, 0.08, 0.04);
        break;
      case 'panic':
        [880, 988, 1109, 988, 1175].forEach((f, i) => this.tone('square', f, f * 1.04, 0.06, 0.055, i * 0.075));
        break;
      case 'wow':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone('sine', f, f * 1.02, 0.22, 0.12, i * 0.055)
        );
        break;
      case 'cool':
        [1567.98, 2093, 2637].forEach((f, i) => {
          this.tone('sine', f, f, 0.22, 0.08, i * 0.07);
          this.tone('triangle', f * 0.5, f * 0.5, 0.2, 0.04, i * 0.07);
        });
        this.noise('highpass', 2200, 3200, 0.7, 0.28, 0.04);
        break;
      case 'fire':
        this.noise('bandpass', 600, 1400, 0.9, 0.28, 0.12);
        this.tone('sawtooth', 180, 90, 0.26, 0.07, 0.02);
        break;
      case 'scheme':
        [329.63, 293.66, 246.94].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.24, 0.09, i * 0.11));
        break;
      case 'threat':
        this.tone('sawtooth', 98, 73.42, 0.38, 0.1, 0);
        this.tone('sawtooth', 146.83, 110, 0.34, 0.06, 0.05);
        break;
      case 'dance':
        [440, 554.37, 659.25, 880, 659.25, 880].forEach((f, i) => this.tone('triangle', f, f, 0.13, 0.11, i * 0.085));
        break;
      case 'phrase_luck':
        this.tone('triangle', 659.25, 783.99, 0.16, 0.1, 0);
        this.tone('sine', 1046.5, 1046.5, 0.18, 0.06, 0.09);
        break;
      case 'phrase_gg':
        this.tone('triangle', 523.25, 523.25, 0.15, 0.1, 0);
        this.tone('triangle', 659.25, 659.25, 0.15, 0.1, 0.1);
        this.tone('sine', 783.99, 783.99, 0.26, 0.08, 0.2);
        break;
      case 'phrase_oops':
        this.tone('sine', 392, 293.66, 0.14, 0.1, 0);
        this.tone('sine', 293.66, 220, 0.18, 0.08, 0.11);
        break;
      case 'phrase_wow':
        this.tone('sine', 587.33, 880, 0.2, 0.1, 0);
        this.tone('sine', 880, 1174.66, 0.22, 0.07, 0.09);
        break;
    }
  }

  public playArenaUp(): void {
    this.unlock();
    if (!this.ready('arenaUp', 450)) return;
    const fanfare = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((f, i) => {
      this.tone('triangle', f, f, 0.56, 0.15, i * 0.075);
      this.tone('sine', f * 2, f * 2.01, 0.42, 0.06, i * 0.075 + 0.02);
    });
  }
}

export const sound = new SoundEngine();
