import type { Settings } from '../../app/settings';

interface ToneOpts {
  type?: OscillatorType;
  from: number;
  to?: number;
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  at?: Spatial;
}
interface NoiseOpts {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  at?: Spatial;
}
interface Spatial {
  x: number;
  z: number;
}

/**
 * Everything is synthesised: no sample files, no licences to track.
 * One-shot nodes free themselves when they stop; loops are stopped in dispose().
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private effects!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private chaseGain!: GainNode;
  private hum!: GainNode;
  private loops: AudioScheduledSourceNode[] = [];
  private nextAmbient = 6;
  private heartIn = 0;

  constructor(private settings: Settings) {}

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(limiter);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.effects = ctx.createGain();
    this.effects.connect(this.master);

    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.apply(this.settings);
    this.startAmbience(ctx);
  }

  apply(s: Settings): void {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.master, t, 0.03);
    this.music.gain.setTargetAtTime(s.music, t, 0.03);
    this.effects.gain.setTargetAtTime(s.effects, t, 0.03);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }
  resume(): void {
    void this.ctx?.resume();
  }

  dispose(): void {
    for (const l of this.loops) l.stop();
    this.loops = [];
    void this.ctx?.close();
    this.ctx = null;
  }

  private startAmbience(ctx: AudioContext): void {
    const loopOsc = (type: OscillatorType, freq: number, gain: number, out: AudioNode) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g).connect(out);
      o.start();
      this.loops.push(o);
      return g;
    };
    // Beating low drones
    loopOsc('sine', 41, 0.16, this.music);
    loopOsc('sine', 43.3, 0.13, this.music);
    loopOsc('triangle', 61.7, 0.03, this.music);
    // Ventilation
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer;
    air.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 230;
    const ag = ctx.createGain();
    ag.gain.value = 0.1;
    air.connect(lp).connect(ag).connect(this.music);
    air.start();
    this.loops.push(air);
    // Powered-facility hum, silent until the breaker is on
    this.hum = loopOsc('sawtooth', 100, 0, this.music);
    // Chase layer: a dissonant pulse
    this.chaseGain = ctx.createGain();
    this.chaseGain.gain.value = 0;
    this.chaseGain.connect(this.music);
    const pulse = ctx.createGain();
    pulse.gain.value = 0.5;
    pulse.connect(this.chaseGain);
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 4.6;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(pulse.gain);
    lfo.start();
    this.loops.push(lfo);
    const clp = ctx.createBiquadFilter();
    clp.type = 'lowpass';
    clp.frequency.value = 620;
    clp.connect(pulse);
    loopOsc('sawtooth', 73.4, 0.3, clp);
    loopOsc('sawtooth', 77.8, 0.26, clp);
    loopOsc('sawtooth', 110, 0.14, clp);
  }

  /** Per-frame: listener pose, chase layer, heartbeat and sparse ambient knocks. */
  update(dt: number, pose: { x: number; z: number; yaw: number }, danger: { chase: boolean; near: number; powered: boolean }): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const l = ctx.listener;
    const t = ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pose.x, t, 0.02);
      l.positionZ.setTargetAtTime(pose.z, t, 0.02);
      l.forwardX.setTargetAtTime(-Math.sin(pose.yaw), t, 0.02);
      l.forwardZ.setTargetAtTime(-Math.cos(pose.yaw), t, 0.02);
    }
    this.chaseGain.gain.setTargetAtTime(danger.chase ? 0.55 : 0, t, danger.chase ? 0.15 : 0.9);
    this.hum.gain.setTargetAtTime(danger.powered ? 0.006 : 0, t, 0.5);

    this.heartIn -= dt;
    if (danger.near > 0.15 && this.heartIn <= 0) {
      this.heartIn = 1.1 - danger.near * 0.6;
      this.tone({ from: 62, to: 38, dur: 0.14, gain: 0.35 * danger.near });
      this.tone({ from: 55, to: 34, dur: 0.16, gain: 0.26 * danger.near, delay: 0.17 });
    }
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      this.nextAmbient = 9 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      const at = { x: pose.x + Math.cos(a) * 11, z: pose.z + Math.sin(a) * 11 };
      if (Math.random() < 0.5) this.clank(at, 0.35);
      else this.tone({ type: 'triangle', from: 190, to: 96, dur: 2.4, gain: 0.12, attack: 0.7, at });
    }
  }

  // ------------------------------------------------------------ primitives

  private out(at: Spatial | undefined): AudioNode {
    if (!at || !this.ctx) return this.effects;
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 3;
    p.rolloffFactor = 1.25;
    p.positionX.value = at.x;
    p.positionZ.value = at.z;
    p.connect(this.effects);
    return p;
  }

  private envelope(start: number, dur: number, gain: number, attack: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    return g;
  }

  private tone(o: ToneOpts): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    osc.connect(this.envelope(t, o.dur, o.gain, o.attack ?? 0.005)).connect(this.out(o.at));
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
  }

  private burst(o: NoiseOpts): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    f.Q.value = o.q ?? 1;
    src.connect(f).connect(this.envelope(t, o.dur, o.gain, o.attack ?? 0.004)).connect(this.out(o.at));
    src.start(t, Math.random());
    src.stop(t + o.dur + 0.02);
  }

  // ------------------------------------------------------------------ cues

  footstep(loud: number): void {
    this.burst({ filter: 'lowpass', from: 420 + loud * 500, to: 110, dur: 0.11, gain: 0.1 + loud * 0.28 });
  }
  monsterStep(at: Spatial, loud: number): void {
    this.tone({ from: 74, to: 32, dur: 0.24, gain: 0.7 + loud * 0.5, at });
    this.burst({ filter: 'bandpass', from: 900, to: 260, q: 2, dur: 0.12, gain: 0.35, delay: 0.03, at });
  }
  growl(at: Spatial, big: boolean): void {
    const n = big ? 5 : 2;
    for (let i = 0; i < n; i++) {
      this.tone({ type: 'sawtooth', from: 74 + i * 9, to: 38 + i * 3, dur: big ? 1.3 : 0.7, gain: 0.32, delay: i * 0.03, attack: 0.08, at });
    }
    if (big) this.burst({ filter: 'bandpass', from: 1500, to: 380, q: 5, dur: 1.1, gain: 1.1, attack: 0.05, at });
  }
  confused(at: Spatial): void {
    this.tone({ type: 'triangle', from: 120, to: 260, dur: 0.6, gain: 0.7, attack: 0.1, at });
    // It tries the duck. Curiosity is universal.
    this.squeak(at, 0.55, 1.5);
  }
  lunge(at: Spatial): void {
    this.burst({ filter: 'highpass', from: 700, to: 3000, dur: 0.38, gain: 0.8, attack: 0.25, at });
  }
  hit(): void {
    this.burst({ filter: 'lowpass', from: 2400, to: 90, dur: 0.5, gain: 1 });
    this.tone({ type: 'sawtooth', from: 160, to: 30, dur: 0.6, gain: 0.6 });
  }
  squeak(at: Spatial, gain = 1.5, delay = 0): void {
    this.tone({ type: 'square', from: 820, to: 1750, dur: 0.11, gain: gain * 0.4, delay, at });
    this.tone({ type: 'square', from: 1650, to: 640, dur: 0.2, gain: gain * 0.4, delay: delay + 0.12, at });
  }
  duckBounce(at: Spatial): void {
    this.tone({ type: 'square', from: 700, to: 1100, dur: 0.06, gain: 0.22, at });
    this.burst({ filter: 'lowpass', from: 600, dur: 0.06, gain: 0.3, at });
  }
  whoosh(): void {
    this.burst({ filter: 'bandpass', from: 500, to: 1500, q: 1.5, dur: 0.24, gain: 0.35, attack: 0.08 });
  }
  slurp(): void {
    this.burst({ filter: 'bandpass', from: 480, to: 2300, q: 7, dur: 0.6, gain: 1.6, attack: 0.15 });
    for (let i = 0; i < 5; i++) this.tone({ from: 260 + i * 60, to: 520 + i * 80, dur: 0.06, gain: 0.12, delay: 0.08 + i * 0.1 });
  }
  gulp(): void {
    this.tone({ from: 300, to: 90, dur: 0.18, gain: 0.5 });
    this.tone({ from: 420, to: 620, dur: 0.35, gain: 0.16, delay: 0.3 });
  }
  pickup(item: boolean): void {
    const notes = item ? [523, 659, 622, 880] : [392, 587, 784];
    notes.forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.22, gain: 0.24, delay: i * 0.075 }));
  }
  denied(): void {
    this.tone({ type: 'square', from: 150, to: 120, dur: 0.16, gain: 0.14 });
  }
  click(): void {
    this.burst({ filter: 'highpass', from: 2600, dur: 0.03, gain: 0.35 });
  }
  paper(): void {
    this.burst({ filter: 'highpass', from: 2200, to: 4800, dur: 0.18, gain: 0.16, attack: 0.05 });
  }
  clank(at: Spatial, gain = 0.8): void {
    for (const f of [211, 347, 533, 911]) this.tone({ type: 'triangle', from: f, to: f * 0.97, dur: 0.5, gain: gain * 0.35, at });
    this.burst({ filter: 'lowpass', from: 1500, to: 200, dur: 0.18, gain, at });
  }
  locker(): void {
    this.burst({ filter: 'bandpass', from: 1300, to: 500, q: 3, dur: 0.2, gain: 0.5 });
    this.tone({ type: 'triangle', from: 230, to: 170, dur: 0.25, gain: 0.25, delay: 0.1 });
  }
  breaker(): void {
    this.burst({ filter: 'lowpass', from: 1800, to: 80, dur: 0.45, gain: 1 });
    this.tone({ type: 'sawtooth', from: 28, to: 100, dur: 1.9, gain: 0.25, attack: 0.4, delay: 0.15 });
  }
  consoleTick(): void {
    this.tone({ type: 'square', from: 880, dur: 0.07, gain: 0.12 });
    this.tone({ type: 'square', from: 660, dur: 0.09, gain: 0.12, delay: 0.1 });
  }
  signal(): void {
    for (let i = 0; i < 4; i++) this.tone({ type: 'sawtooth', from: 330, to: 660, dur: 0.5, gain: 0.2, delay: i * 0.6, attack: 0.1 });
  }
  exitOpen(): void {
    this.burst({ filter: 'highpass', from: 900, to: 4000, dur: 1.2, gain: 0.35, attack: 0.1 });
    [523, 659, 784].forEach((f, i) => this.tone({ from: f, dur: 0.5, gain: 0.22, delay: i * 0.16 }));
  }
  warning(): void {
    for (let i = 0; i < 3; i++) this.tone({ type: 'square', from: 720, dur: 0.12, gain: 0.13, delay: i * 0.2 });
  }
  end(escaped: boolean): void {
    const notes = escaped ? [392, 494, 587, 784, 988] : [220, 207, 164, 82];
    notes.forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: escaped ? 0.6 : 1.1, gain: 0.3, delay: i * (escaped ? 0.13 : 0.3) }));
  }
}
