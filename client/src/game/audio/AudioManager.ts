import type { Settings } from '../../app/settings';

/** Recorded voices, all CC0. Sources are listed in CREDITS.md. */
const SAMPLE_URLS = import.meta.glob<string>('./samples/*.mp3', { eager: true, query: '?url', import: 'default' });
const SCREAMS = ['scream-jump', 'scream-woman', 'scream-raw', 'scream-girl'];
const SONGS = ['song-rosie', 'song-ghost'];
const WHISPERS = ['girl-ghost', 'whisper-child'];

interface Spatial {
  x: number;
  z: number;
}
interface Shape {
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  at?: Spatial;
  /** 0..1 sent to the reverb. */
  wet?: number;
  /** The source already has its own fade in and out. */
  flat?: boolean;
}
interface ToneOpts extends Shape {
  type?: OscillatorType;
  from: number;
  to?: number;
  /** Cutoff that softens the oscillator. */
  soft?: number;
  vibrato?: { rate: number; depth: number };
}
interface NoiseOpts extends Shape {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
}
export interface Danger {
  chase: boolean;
  /** 0..1 closeness. */
  near: number;
  powered: boolean;
  lights: boolean;
  /** 0..1 how winded the player is. */
  breath: number;
}

const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/**
 * Everything is synthesised except the ghost girl's voice and the screams, which are CC0 recordings.
 * Each cue is layered (body, texture, tail), placed in the world, muffled by walls and
 * fed to a shared concrete-corridor reverb. One-shot nodes free themselves when they stop.
 */
export class AudioManager {
  /** Set by the game: is there solid geometry between the player and this point? */
  occluded: (at: Spatial) => boolean = () => false;

  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private effects!: GainNode;
  private reverb!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private grit!: Float32Array<ArrayBuffer>;
  private dread!: GainNode;
  private strings!: GainNode;
  private hum!: GainNode;
  private loops: AudioScheduledSourceNode[] = [];
  private nextAmbient = 5;
  private heartIn = 0;
  private breathIn = 0;
  private beatAt = 0;
  private beat = 0;
  private foot = 1;
  private samples = new Map<string, { buffer: AudioBuffer; level: number }>();
  private lastPick: Record<string, string> = {};
  private singing: { src: AudioBufferSourceNode; fade: GainNode; until: number } | null = null;

  constructor(private settings: Settings) {}

  private get live(): AudioContext | null {
    return this.ctx instanceof AudioContext ? this.ctx : null;
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) void this.live?.resume();
    else {
      this.attach(new AudioContext());
      void this.loadSamples();
    }
  }

  /** Build the mixer on a context. Tests pass an OfflineAudioContext to measure cues. */
  attach(ctx: BaseAudioContext, ambience = true): void {
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;
    // Safety ceiling: untouched up to 0.8, then rounded off below full scale. Screams never crackle.
    const ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = (i - 1024) / 512;
      const a = Math.abs(x);
      curve[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17));
    }
    ceiling.curve = curve;
    const into = ctx.createGain();
    into.gain.value = 0.5;
    limiter.connect(into).connect(ceiling).connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(limiter);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.effects = ctx.createGain();
    this.effects.connect(this.master);

    this.white = this.noise(ctx, 0);
    this.brown = this.noise(ctx, 1);
    this.grit = new Float32Array(257);
    for (let i = 0; i < 257; i++) this.grit[i] = Math.tanh(((i - 128) / 128) * 3.2);

    // Concrete corridor: early slaps, then a darkening tail.
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const k = 0.65 * (1 - t) ** 2 + 0.04;
        low += (Math.random() * 2 - 1 - low) * k;
        d[i] = low * (1 - t) ** 3.2;
      }
      for (const ms of [13, 29, 47, 71]) d[Math.floor(((ms + ch * 5) / 1000) * ctx.sampleRate)] += 0.55;
    }
    conv.buffer = ir;
    this.reverb = ctx.createGain();
    const wetOut = ctx.createGain();
    wetOut.gain.value = 0.8;
    this.reverb.connect(conv).connect(wetOut).connect(this.effects);

    this.apply(this.settings);
    if (ambience) this.startAmbience(ctx);
  }

  /** Fetch and decode the recordings. Until then, or if one fails, the synthesised cues play alone. */
  async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    await Promise.all(Object.entries(SAMPLE_URLS).map(async ([path, url]) => {
      try {
        const buffer = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        // Recordings come at very different levels: note the loudest tenth of a second.
        const d = buffer.getChannelData(0);
        const n = Math.floor(buffer.sampleRate / 10);
        let level = 0.001;
        for (let i = 0; i + n <= d.length; i += n) {
          let sum = 0;
          for (let k = i; k < i + n; k++) sum += d[k] * d[k];
          level = Math.max(level, Math.sqrt(sum / n));
        }
        this.samples.set(path.slice(path.lastIndexOf('/') + 1, -4), { buffer, level });
      } catch (e) {
        console.info(`Voice ${path} is unavailable`, e);
      }
    }));
  }

  /** Play a recording at a target loudness. Returns null when it has not loaded. */
  play(name: string, o: { gain: number; at?: Spatial; wet?: number; delay?: number; rate?: number; max?: number; attack?: number }): { src: AudioBufferSourceNode; fade: GainNode; dur: number } | null {
    const s = this.samples.get(name);
    const ctx = this.ctx;
    if (!s || !ctx) return null;
    const t = ctx.currentTime + (o.delay ?? 0);
    const rate = o.rate ?? 1;
    const dur = Math.min(o.max ?? 99, s.buffer.duration / rate);
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    src.playbackRate.value = rate;
    const fade = ctx.createGain();
    const loud = o.gain / s.level;
    const attack = o.attack ?? 0.003;
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(loud, t + attack);
    fade.gain.setValueAtTime(loud, Math.max(t + attack, t + dur - Math.min(1.2, dur * 0.3)));
    fade.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(fade);
    this.route(fade, t, { dur, gain: 1, at: o.at, wet: o.wet, flat: true });
    src.start(t);
    src.stop(t + dur + 0.02);
    return { src, fade, dur };
  }

  private pick(group: string, names: readonly string[]): string {
    const options = names.filter((n) => n !== this.lastPick[group]);
    return (this.lastPick[group] = options[Math.floor(Math.random() * options.length)]);
  }

  /** The girl. One voice at a time; `hush` cuts her off. */
  sing(at: Spatial, seconds = 9): boolean {
    const now = this.ctx?.currentTime ?? 0;
    if (this.singing && this.singing.until > now) return false;
    const v = this.play(this.pick('song', SONGS), { gain: 0.5, at, wet: 0.75, max: seconds, attack: 0.5, rate: 0.9 });
    if (!v) return false;
    this.singing = { src: v.src, fade: v.fade, until: now + v.dur };
    return true;
  }
  hush(): void {
    if (!this.singing || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.singing.fade.gain.cancelScheduledValues(t);
    this.singing.fade.gain.setTargetAtTime(0, t, 0.03);
    this.singing = null;
  }
  giggle(at: Spatial): void {
    this.play(this.pick('giggle', ['giggle', 'laugh']), { gain: 0.5, at, wet: 0.7, max: 4 });
  }
  /** A real scream, close and dry. */
  scream(voice = this.pick('scream', SCREAMS)): void {
    this.hush();
    this.play(voice, { gain: 0.85, wet: 0.3, max: 2.4, rate: vary(0.05) });
  }

  private noise(ctx: BaseAudioContext, kind: 0 | 1): AudioBuffer {
    const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = kind ? last * 3.5 : w;
    }
    return b;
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
    void this.live?.suspend();
  }
  resume(): void {
    void this.live?.resume();
  }

  dispose(): void {
    for (const l of this.loops) l.stop();
    this.loops = [];
    void this.live?.close();
    this.ctx = null;
  }

  // -------------------------------------------------------------- ambience

  private startAmbience(ctx: BaseAudioContext): void {
    const lfo = (rate: number, depth: number, target: AudioParam) => {
      const o = ctx.createOscillator();
      o.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
      this.loops.push(o);
    };
    const osc = (type: OscillatorType, freq: number, gain: number, out: AudioNode, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g).connect(out);
      o.start();
      this.loops.push(o);
      return g;
    };
    const filter = (type: BiquadFilterType, freq: number, out: AudioNode, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      f.connect(out);
      return f;
    };
    const air = (buffer: AudioBuffer, rate: number, out: AudioNode) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(out);
      s.start();
      this.loops.push(s);
    };

    // The building: a slow, breathing low chord. 55 Hz and up, so laptop speakers carry it.
    const bed = filter('lowpass', 260, this.music, 1);
    lfo(0.05, 110, bed.frequency);
    osc('sawtooth', 55, 0.05, bed, -6);
    osc('sawtooth', 55, 0.05, bed, 7);
    osc('triangle', 82.4, 0.06, bed);
    const uneasy = osc('triangle', 116.5, 0.025, bed);
    lfo(0.031, 0.022, uneasy.gain);
    // Ventilation, drifting
    const vent = ctx.createGain();
    vent.gain.value = 0.3;
    vent.connect(this.music);
    lfo(0.07, 0.12, vent.gain);
    air(this.brown, 1, filter('lowpass', 420, vent));
    const whistle = ctx.createGain();
    whistle.gain.value = 0.012;
    whistle.connect(this.music);
    lfo(0.043, 0.011, whistle.gain);
    air(this.white, 1, filter('bandpass', 610, whistle, 18));
    // Mains hum once the breaker or the lights are on
    this.hum = ctx.createGain();
    this.hum.gain.value = 0;
    this.hum.connect(this.music);
    osc('sine', 100, 0.6, this.hum);
    osc('sine', 200, 0.3, this.hum);
    osc('triangle', 400, 0.06, this.hum);
    // Closeness: a sour cluster that fades in as it gets near
    this.dread = ctx.createGain();
    this.dread.gain.value = 0;
    this.dread.connect(this.music);
    const sour = filter('lowpass', 900, this.dread);
    lfo(0.23, 380, sour.frequency);
    for (const [f, d] of [[220, 0], [233.1, 5], [311.1, -7]]) osc('sawtooth', f, 0.035, sour, d);
    // Chase strings: tremolo semitones
    this.strings = ctx.createGain();
    this.strings.gain.value = 0;
    this.strings.connect(this.music);
    const bow = ctx.createGain();
    bow.gain.value = 0.6;
    bow.connect(this.strings);
    lfo(11, 0.4, bow.gain);
    const bright = filter('lowpass', 2100, bow);
    lfo(0.6, 700, bright.frequency);
    for (const [f, d] of [[293.7, -8], [311.1, 6], [440, 4], [466.2, -5]]) osc('sawtooth', f, 0.05, bright, d);
  }

  /** Per-frame: listener pose, music layers, drums, heartbeat, breath and sparse building noises. */
  update(dt: number, pose: { x: number; z: number; yaw: number }, danger: Danger): void {
    const ctx = this.live;
    if (!ctx || ctx.state !== 'running') return;
    const l = ctx.listener;
    const t = ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pose.x, t, 0.02);
      l.positionZ.setTargetAtTime(pose.z, t, 0.02);
      l.forwardX.setTargetAtTime(-Math.sin(pose.yaw), t, 0.02);
      l.forwardZ.setTargetAtTime(-Math.cos(pose.yaw), t, 0.02);
    }
    this.strings.gain.setTargetAtTime(danger.chase ? 0.6 : 0, t, danger.chase ? 0.25 : 1.1);
    this.dread.gain.setTargetAtTime(danger.chase ? 0 : danger.near ** 1.5 * 0.9, t, 0.5);
    this.hum.gain.setTargetAtTime((danger.powered ? 0.018 : 0) + (danger.lights ? 0.014 : 0), t, 0.5);

    if (danger.chase) this.hush();
    if (danger.chase) this.drums(t);
    else this.beatAt = 0;

    this.heartIn -= dt;
    if (!danger.chase && danger.near > 0.2 && this.heartIn <= 0) {
      this.heartIn = 1.15 - danger.near * 0.55;
      this.tone({ from: 78, to: 46, dur: 0.16, gain: 0.5 * danger.near, wet: 0 });
      this.tone({ from: 66, to: 40, dur: 0.18, gain: 0.36 * danger.near, delay: 0.19, wet: 0 });
    }
    this.breathIn -= dt;
    if (danger.breath > 0.35 && this.breathIn <= 0) {
      this.breathIn = 1.5 - danger.breath * 0.65;
      const g = 0.16 * danger.breath;
      this.burst({ filter: 'bandpass', from: 900, to: 1700, q: 1.4, dur: 0.42, gain: g, attack: 0.2, wet: 0 });
      this.burst({ filter: 'bandpass', from: 1300, to: 520, q: 1.2, dur: 0.5, gain: g * 1.2, attack: 0.1, delay: 0.5, wet: 0 });
    }
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      this.nextAmbient = 6 + Math.random() * 11;
      const a = Math.random() * Math.PI * 2;
      this.building({ x: pose.x + Math.cos(a) * 10, z: pose.z + Math.sin(a) * 10 });
    }
  }

  /** 138 bpm, scheduled slightly ahead so frame drops cannot smear it. */
  private drums(now: number): void {
    const step = 60 / 138 / 2;
    if (this.beatAt < now) {
      this.beatAt = now + 0.05;
      this.beat = 0;
    }
    while (this.beatAt < now + 0.15) {
      const delay = this.beatAt - now;
      const i = this.beat % 8;
      if (i === 0 || i === 3 || i === 4 || i === 6) this.drum(i === 0 || i === 4 ? 0.75 : 0.45, delay);
      if (i % 2 === 1) this.burst({ filter: 'highpass', from: 5200, dur: 0.05, gain: 0.07, delay, wet: 0.1 });
      if (i === 4) this.burst({ filter: 'bandpass', from: 1700, to: 700, q: 1, dur: 0.16, gain: 0.3, delay, wet: 0.35 });
      this.beat++;
      this.beatAt += step;
    }
  }
  private drum(gain: number, delay: number): void {
    this.tone({ from: 130, to: 48, dur: 0.22, gain, delay, wet: 0.15 });
    this.burst({ filter: 'lowpass', from: 900, to: 150, dur: 0.07, gain: gain * 0.5, delay, wet: 0.1 });
  }

  /** Distant pipes, metal settling, drips, something in the vents. */
  private building(at: Spatial): void {
    const pick = Math.random();
    if (pick < 0.3) {
      for (let i = 0; i < 3; i++) this.clang(at, 0.16, i * (0.24 + Math.random() * 0.1), 1.5);
    } else if (pick < 0.55) {
      const f = 70 + Math.random() * 40;
      this.tone({ type: 'sawtooth', from: f, to: f * 0.72, dur: 3, gain: 0.3, attack: 1, soft: 480, vibrato: { rate: 5, depth: 5 }, at, wet: 0.9 });
      this.tone({ type: 'sawtooth', from: f * 2.76, to: f * 2.1, dur: 2.6, gain: 0.08, attack: 1, soft: 900, at, wet: 0.9 });
    } else if (pick < 0.8) {
      for (let i = 0; i < 3; i++) this.tone({ from: 1500 * vary(0.1), to: 700, dur: 0.07, gain: 0.16, delay: i * 0.7 * vary(0.3), at, wet: 1 });
    } else {
      for (let i = 0; i < 7; i++) this.burst({ filter: 'bandpass', from: 800 * vary(0.4), q: 4, dur: 0.06, gain: 0.35, delay: i * 0.09 * vary(0.4), at, wet: 0.7 });
    }
  }

  // ------------------------------------------------------------ primitives

  /** Shape a source, then route it dry and to the reverb, muffled if behind a wall. */
  private route(src: AudioNode, start: number, o: Shape): void {
    const ctx = this.ctx!;
    const env = ctx.createGain();
    const attack = Math.min(o.attack ?? 0.004, o.dur * 0.8);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(o.gain, start + attack);
    if (!o.flat) env.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);
    src.connect(env);
    let dry: AudioNode = env;
    let wet = o.wet ?? 0.25;
    if (o.at) {
      if (this.occluded(o.at)) {
        const wall = ctx.createBiquadFilter();
        wall.type = 'lowpass';
        wall.frequency.value = 620;
        dry.connect(wall);
        dry = wall;
        wet = Math.min(1, wet * 1.5);
      }
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 3.2;
      p.rolloffFactor = 1.15;
      p.positionX.value = o.at.x;
      p.positionZ.value = o.at.z;
      dry.connect(p);
      dry = p;
    }
    dry.connect(this.effects);
    if (wet > 0) {
      const send = ctx.createGain();
      send.gain.value = wet;
      dry.connect(send).connect(this.reverb);
    }
  }

  private tone(o: ToneOpts): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const end = t + o.dur + 0.02;
    if (o.vibrato) {
      const v = ctx.createOscillator();
      v.frequency.value = o.vibrato.rate;
      const d = ctx.createGain();
      d.gain.value = o.vibrato.depth;
      v.connect(d).connect(osc.frequency);
      v.start(t);
      v.stop(end);
    }
    let src: AudioNode = osc;
    if (o.soft) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.soft;
      osc.connect(f);
      src = f;
    }
    this.route(src, t, o);
    osc.start(t);
    osc.stop(end);
  }

  private burst(o: NoiseOpts): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    f.Q.value = o.q ?? 1;
    src.connect(f);
    this.route(f, t, o);
    src.start(t, Math.random() * 2);
    src.stop(t + o.dur + 0.02);
  }

  /** A throat: rough distorted buzz pushed through two moving vowel formants. */
  private voice(o: Shape & { pitch: [number, number]; rough: number; formants: [number, number][] }): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const end = t + o.dur + 0.02;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.grit;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.55;
    const am = ctx.createOscillator();
    am.type = 'triangle';
    am.frequency.value = o.rough;
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.45;
    am.connect(amDepth).connect(flutter.gain);
    am.start(t);
    am.stop(end);
    for (const detune of [-14, 0, 17]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.detune.value = detune;
      osc.frequency.setValueAtTime(o.pitch[0], t);
      osc.frequency.exponentialRampToValueAtTime(o.pitch[1], t + o.dur);
      osc.connect(flutter);
      osc.start(t);
      osc.stop(end);
    }
    const breath = ctx.createBufferSource();
    breath.buffer = this.white;
    breath.loop = true;
    const bg = ctx.createGain();
    bg.gain.value = 0.35;
    breath.connect(bg).connect(flutter);
    breath.start(t, Math.random() * 2);
    breath.stop(end);
    flutter.connect(shaper);
    const mix = ctx.createGain();
    for (const [a, b] of o.formants) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 5;
      f.frequency.setValueAtTime(a, t);
      f.frequency.exponentialRampToValueAtTime(b, t + o.dur);
      shaper.connect(f).connect(mix);
    }
    this.route(mix, t, o);
  }

  /** Struck metal: inharmonic partials that ring at different lengths. */
  private clang(at: Spatial | undefined, gain: number, delay = 0, pitch = 1): void {
    const base = 190 * pitch * vary(0.12);
    [1, 2.76, 5.4, 8.93].forEach((r, i) =>
      this.tone({ from: base * r, to: base * r * 0.985, dur: 1.1 / (i + 1) + 0.15, gain: (gain * 0.5) / (i + 1), delay, at, wet: 0.6 }));
    this.burst({ filter: 'bandpass', from: 2600, to: 900, q: 0.8, dur: 0.07, gain: gain * 0.9, delay, at, wet: 0.5 });
  }

  // ------------------------------------------------------------------ cues

  footstep(loud: number): void {
    this.foot = -this.foot;
    const p = vary(0.08) * (this.foot > 0 ? 1.05 : 0.95);
    const g = 0.24 + loud * 0.6;
    this.tone({ from: 125 * p, to: 62, dur: 0.09, gain: g * 0.9, wet: 0.12 });
    this.burst({ filter: 'lowpass', from: 1500 * p, to: 280, dur: 0.07, gain: g, wet: 0.22 });
    this.burst({ filter: 'bandpass', from: 2700 * p, q: 1.2, dur: 0.05, gain: g * 0.3, delay: 0.055, wet: 0.2 });
  }
  monsterStep(at: Spatial, loud: number, stealthy = false): void {
    if (stealthy) {
      // Skin peeling off cold tile
      this.burst({ filter: 'lowpass', from: 520, to: 160, dur: 0.1, gain: 0.7, at, wet: 0.4 });
      this.burst({ filter: 'bandpass', from: 1500, to: 2300, q: 2, dur: 0.07, gain: 0.22, attack: 0.04, delay: 0.16, at, wet: 0.4 });
      return;
    }
    const g = 1.1 + loud * 0.8;
    this.tone({ from: 105, to: 42, dur: 0.3, gain: g, at, wet: 0.45 });
    this.burst({ filter: 'lowpass', from: 700, to: 130, dur: 0.16, gain: g * 0.8, at, wet: 0.45 });
    // Claws, a moment after the weight
    for (let i = 0; i < 3; i++) this.burst({ filter: 'bandpass', from: 3300 * vary(0.2), q: 6, dur: 0.03, gain: 0.5, delay: 0.09 + i * 0.022, at, wet: 0.4 });
  }
  growl(at: Spatial, big: boolean): void {
    if (big) {
      this.voice({ pitch: [210, 520], rough: 34, formants: [[700, 1250], [1500, 2900]], dur: 0.55, gain: 1.3, attack: 0.05, at, wet: 0.6 });
      this.voice({ pitch: [500, 95], rough: 27, formants: [[1200, 520], [2700, 1200]], dur: 1.25, gain: 1.4, attack: 0.05, delay: 0.42, at, wet: 0.7 });
      this.tone({ from: 90, to: 38, dur: 1.2, gain: 0.7, attack: 0.03, at, wet: 0.4 });
    } else {
      this.voice({ pitch: [68, 92], rough: 19, formants: [[320, 620], [900, 1300]], dur: 0.95, gain: 1.1, attack: 0.25, at, wet: 0.5 });
    }
  }
  confused(at: Spatial): void {
    this.voice({ pitch: [84, 165], rough: 13, formants: [[380, 820], [1000, 1700]], dur: 0.75, gain: 1, attack: 0.15, at, wet: 0.4 });
    // It tries the duck. Curiosity is universal.
    this.squeak(at, 0.6, 1.4);
    this.voice({ pitch: [150, 110], rough: 11, formants: [[500, 400], [1100, 900]], dur: 0.35, gain: 0.7, attack: 0.08, delay: 1.9, at, wet: 0.4 });
  }
  lunge(at: Spatial): void {
    this.voice({ pitch: [130, 340], rough: 38, formants: [[600, 1100], [1800, 2600]], dur: 0.42, gain: 1.2, attack: 0.2, at, wet: 0.3 });
    this.burst({ filter: 'bandpass', from: 600, to: 3400, q: 1, dur: 0.4, gain: 0.6, attack: 0.3, at });
  }
  hit(): void {
    this.tone({ from: 150, to: 36, dur: 0.45, gain: 1, wet: 0.2 });
    this.burst({ filter: 'lowpass', from: 3000, to: 120, dur: 0.3, gain: 0.9, wet: 0.3 });
    for (let i = 0; i < 3; i++) this.burst({ filter: 'bandpass', from: 2200, to: 900, q: 2, dur: 0.1, gain: 0.5, delay: 0.03 + i * 0.045, wet: 0.2 });
    // Ears ringing
    this.tone({ from: 3150, dur: 1.8, gain: 0.05, attack: 0.1, wet: 0 });
  }
  squeak(at: Spatial, gain = 1.3, delay = 0): void {
    const p = vary(0.05);
    const s = { type: 'triangle' as const, at, wet: 0.35 };
    this.tone({ ...s, from: 780 * p, to: 1720 * p, dur: 0.13, gain, attack: 0.02, vibrato: { rate: 38, depth: 60 }, delay });
    this.tone({ ...s, from: 1700 * p, to: 690 * p, dur: 0.24, gain: gain * 0.9, attack: 0.02, vibrato: { rate: 31, depth: 80 }, delay: delay + 0.13 });
    this.burst({ filter: 'bandpass', from: 2400, to: 1500, q: 3, dur: 0.3, gain: gain * 0.4, attack: 0.05, delay, at, wet: 0.2 });
  }
  duckBounce(at: Spatial): void {
    this.tone({ type: 'triangle', from: 620 * vary(0.1), to: 980, dur: 0.07, gain: 0.4, at });
    this.tone({ from: 190, to: 90, dur: 0.08, gain: 0.5, at });
  }
  whoosh(heavy = false): void {
    this.burst({ filter: 'bandpass', from: heavy ? 260 : 500, to: heavy ? 1100 : 1700, q: 1.3, dur: heavy ? 0.3 : 0.24, gain: 0.55, attack: 0.1, wet: 0.1 });
  }
  slurp(): void {
    this.burst({ filter: 'bandpass', from: 420, to: 2600, q: 6, dur: 0.85, gain: 1.3, attack: 0.3, wet: 0.15 });
    for (let i = 0; i < 9; i++) this.tone({ from: (280 + i * 45) * vary(0.15), to: 620 + i * 70, dur: 0.05, gain: 0.22, delay: 0.1 + i * 0.08 * vary(0.2), wet: 0.1 });
    this.burst({ filter: 'bandpass', from: 700, to: 3000, q: 7, dur: 0.6, gain: 1.1, attack: 0.25, delay: 1.2, wet: 0.15 });
  }
  gulp(): void {
    this.tone({ from: 340, to: 95, dur: 0.17, gain: 0.7, wet: 0.05 });
    this.burst({ filter: 'bandpass', from: 700, to: 1500, q: 1, dur: 0.6, gain: 0.14, attack: 0.15, delay: 0.35, wet: 0.1 });
  }
  pickup(kind: 'cell' | 'item' | 'key'): void {
    this.burst({ filter: 'bandpass', from: 1800, to: 3200, q: 1.5, dur: 0.09, gain: 0.25 });
    const notes = { cell: [392, 587, 784], item: [523, 659, 622, 880], key: [440, 554, 659, 880] }[kind];
    notes.forEach((f, i) => {
      this.tone({ type: 'triangle', from: f, dur: 0.4, gain: 0.26, delay: 0.04 + i * 0.075, wet: 0.45 });
      this.tone({ from: f * 2, dur: 0.25, gain: 0.07, delay: 0.04 + i * 0.075, wet: 0.45 });
    });
  }
  denied(): void {
    this.tone({ type: 'triangle', from: 165, to: 150, dur: 0.1, gain: 0.3 });
    this.tone({ type: 'triangle', from: 131, to: 118, dur: 0.16, gain: 0.3, delay: 0.12 });
  }
  click(): void {
    this.burst({ filter: 'bandpass', from: 3400, q: 2, dur: 0.03, gain: 1.2, wet: 0.1 });
    this.burst({ filter: 'bandpass', from: 1900, q: 2, dur: 0.03, gain: 0.5, delay: 0.035, wet: 0.1 });
  }
  paper(): void {
    for (let i = 0; i < 3; i++) this.burst({ filter: 'highpass', from: 2400 * vary(0.2), to: 5000, dur: 0.12, gain: 0.16, attack: 0.04, delay: i * 0.1, wet: 0.1 });
  }
  clank(at: Spatial): void {
    this.clang(at, 1);
    this.tone({ from: 120, to: 55, dur: 0.22, gain: 0.9, at });
    for (let i = 0; i < 5; i++) this.clang(at, 0.16, 0.12 + i * 0.07 * vary(0.3), 3);
  }
  locker(): void {
    this.tone({ type: 'sawtooth', from: 330, to: 520, dur: 0.3, gain: 0.08, attack: 0.1, soft: 1600, vibrato: { rate: 23, depth: 40 } });
    this.clang(undefined, 0.4, 0.28, 0.8);
    this.tone({ from: 110, to: 60, dur: 0.16, gain: 0.5, delay: 0.28 });
  }
  breaker(): void {
    this.clang(undefined, 0.8);
    this.tone({ from: 90, to: 40, dur: 0.6, gain: 0.9 });
    this.tone({ type: 'sawtooth', from: 32, to: 100, dur: 2.4, gain: 0.35, attack: 1.4, soft: 520, delay: 0.15, wet: 0.5 });
    this.tone({ type: 'sawtooth', from: 64, to: 200, dur: 2.4, gain: 0.14, attack: 1.4, soft: 900, delay: 0.15, wet: 0.5 });
  }
  /** Fuse seated, sparks, then banks of tubes striking one after another. */
  lightsOn(): void {
    this.click();
    for (let i = 0; i < 6; i++) this.burst({ filter: 'highpass', from: 3000, to: 7000, dur: 0.05, gain: 0.35, delay: 0.1 + i * 0.05 * vary(0.5) });
    for (let i = 0; i < 5; i++) {
      const delay = 0.5 + i * 0.32;
      this.tone({ from: 120, to: 60, dur: 0.18, gain: 0.7 - i * 0.09, delay, wet: 0.8 });
      this.burst({ filter: 'bandpass', from: 2500, q: 2, dur: 0.05, gain: 0.35 - i * 0.04, delay, wet: 0.8 });
      this.tone({ type: 'sawtooth', from: 100, dur: 0.45, gain: 0.1, attack: 0.02, soft: 1400, delay, wet: 0.6 });
    }
  }
  /** A tube dying near the creature. */
  buzz(at: Spatial): void {
    this.tone({ type: 'sawtooth', from: 100, dur: 0.16, gain: 0.3, soft: 2600, vibrato: { rate: 50, depth: 25 }, at });
    this.burst({ filter: 'highpass', from: 4200, dur: 0.05, gain: 0.25, at });
  }
  consoleTick(): void {
    this.tone({ type: 'triangle', from: 880, dur: 0.12, gain: 0.26, wet: 0.35 });
    this.tone({ type: 'triangle', from: 660, dur: 0.14, gain: 0.26, delay: 0.12, wet: 0.35 });
  }
  signal(): void {
    for (let i = 0; i < 4; i++) {
      this.tone({ type: 'sawtooth', from: 330, to: 640, dur: 0.62, gain: 0.35, delay: i * 0.7, attack: 0.15, soft: 1900, wet: 0.9 });
      this.tone({ type: 'sawtooth', from: 333, to: 646, dur: 0.62, gain: 0.3, delay: i * 0.7, attack: 0.15, soft: 1900, wet: 0.9 });
    }
  }
  exitOpen(): void {
    this.burst({ filter: 'highpass', from: 1100, to: 4200, dur: 1.5, gain: 0.35, attack: 0.08, wet: 0.5 });
    this.clang(undefined, 0.5, 0, 0.6);
    this.tone({ from: 58, to: 82, dur: 1.6, gain: 0.32, attack: 0.3 });
    [523, 659, 784].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.7, gain: 0.26, delay: 0.3 + i * 0.16, wet: 0.6 }));
  }
  warning(): void {
    for (let i = 0; i < 3; i++) this.tone({ type: 'triangle', from: 740, dur: 0.16, gain: 0.32, delay: i * 0.24, wet: 0.6 });
  }

  // --------------------------------------------------------------- weapons

  batHit(at: Spatial): void {
    // The aluminium "tonk"
    this.clang(at, 1.2, 0, 2.3);
    this.tone({ from: 210, to: 70, dur: 0.16, gain: 1.1, at });
    this.yelp(at);
  }
  plungerHit(at: Spatial): void {
    this.tone({ from: 160, to: 520, dur: 0.09, gain: 1.1, at });
    this.tone({ from: 640, to: 130, dur: 0.14, gain: 0.9, delay: 0.08, at });
    this.burst({ filter: 'lowpass', from: 1300, to: 200, dur: 0.12, gain: 1, at });
    // Muffled outrage
    this.voice({ pitch: [150, 190], rough: 9, formants: [[260, 380], [520, 640]], dur: 0.9, gain: 1.2, attack: 0.1, delay: 0.45, at, wet: 0.3 });
    this.voice({ pitch: [190, 140], rough: 12, formants: [[300, 240], [600, 500]], dur: 0.7, gain: 1.1, attack: 0.08, delay: 1.5, at, wet: 0.3 });
  }
  plungerPop(at: Spatial): void {
    this.tone({ from: 240, to: 980, dur: 0.07, gain: 1.2, at });
    this.burst({ filter: 'bandpass', from: 1400, q: 1, dur: 0.04, gain: 0.9, at });
  }
  staple(): void {
    this.burst({ filter: 'lowpass', from: 5200, to: 500, dur: 0.14, gain: 1.7, wet: 0.7 });
    this.tone({ from: 230, to: 65, dur: 0.18, gain: 1.5, wet: 0.4 });
    this.burst({ filter: 'bandpass', from: 3600, q: 3, dur: 0.03, gain: 0.5, delay: 0.09, wet: 0.2 });
  }
  yelp(at: Spatial): void {
    this.voice({ pitch: [330, 150], rough: 24, formants: [[900, 500], [1900, 1100]], dur: 0.5, gain: 1.1, attack: 0.02, delay: 0.04, at, wet: 0.5 });
  }

  // --------------------------------------------------------------- scares

  /** The big one: silence to everything at once. */
  /** The locker scare: a girl's full scream at your ear, breaking into sobs. */
  lockerScream(): void {
    this.hush();
    this.play('scream-girl', { gain: 0.7, wet: 0.1, max: 2.6 });
    this.stinger('scream-raw');
    this.play('girl-ghost', { gain: 0.6, wet: 0.35, delay: 1.3, max: 5, attack: 0.2 });
  }
  stinger(voice?: string): void {
    this.scream(voice);
    for (const [i, f] of [1180, 1251, 1667, 1766, 2490].entries()) {
      this.tone({ type: 'sawtooth', from: f * 0.7, to: f * vary(0.06), dur: 1.1, gain: 0.34, attack: 0.012, soft: 5200, vibrato: { rate: 13 + i * 3, depth: 70 }, wet: 0.5 });
    }
    this.voice({ pitch: [720, 410], rough: 46, formants: [[1250, 900], [2900, 2100]], dur: 0.95, gain: 1.9, attack: 0.008, wet: 0.5 });
    this.voice({ pitch: [260, 120], rough: 31, formants: [[800, 420], [1700, 900]], dur: 0.9, gain: 1.5, attack: 0.01, wet: 0.4 });
    this.burst({ filter: 'bandpass', from: 3400, to: 1200, q: 0.6, dur: 0.6, gain: 1.1, attack: 0.004, wet: 0.5 });
    this.tone({ from: 120, to: 32, dur: 1.2, gain: 1.2, wet: 0.3 });
    // What it leaves behind
    this.tone({ from: 2900, dur: 2.4, gain: 0.035, attack: 0.5, delay: 0.7, wet: 0 });
    for (let i = 0; i < 5; i++) {
      this.tone({ from: 80, to: 46, dur: 0.16, gain: 0.6 - i * 0.09, delay: 1 + i * 0.52, wet: 0 });
      this.tone({ from: 66, to: 40, dur: 0.18, gain: 0.45 - i * 0.07, delay: 1.18 + i * 0.52, wet: 0 });
    }
  }
  /** Breath shaped into almost-words. */
  whisper(at: Spatial): void {
    if (Math.random() < 0.5 && this.play(this.pick('whisper', WHISPERS), { gain: 0.45, at, wet: 0.6, max: 6 })) return;
    let delay = 0;
    for (let i = 0; i < 7; i++) {
      const dur = 0.13 + Math.random() * 0.2;
      this.burst({ filter: 'bandpass', from: 1500 * vary(0.35), to: 2700 * vary(0.35), q: 3.2, dur, gain: 1.5, attack: dur * 0.4, delay, at, wet: 0.45 });
      this.burst({ filter: 'highpass', from: 5200, dur: dur * 0.5, gain: 0.3, attack: 0.02, delay: delay + dur * 0.6, at, wet: 0.4 });
      delay += dur * 0.85 + (i === 3 ? 0.25 : 0.03);
    }
  }
  /** Bare feet, getting closer, stopping just behind you. */
  runUp(pos: Spatial, yaw: number): void {
    let delay = 0;
    for (let i = 0; i < 12; i++) {
      const d = 9 - i * 0.72;
      const at = { x: pos.x + Math.sin(yaw) * d, z: pos.z + Math.cos(yaw) * d };
      this.burst({ filter: 'lowpass', from: 1300, to: 260, dur: 0.07, gain: 1.4, delay, at, wet: 0.4 });
      this.tone({ from: 140, to: 66, dur: 0.08, gain: 1, delay, at, wet: 0.3 });
      delay += 0.2 - i * 0.007;
    }
    const near = { x: pos.x + Math.sin(yaw) * 0.8, z: pos.z + Math.cos(yaw) * 0.8 };
    this.burst({ filter: 'bandpass', from: 700, to: 1500, q: 1.5, dur: 0.8, gain: 1, attack: 0.45, delay: delay + 0.35, at: near, wet: 0.1 });
  }
  scurry(a: Spatial, b: Spatial): void {
    for (let i = 0; i < 7; i++) {
      const at = { x: a.x + ((b.x - a.x) * i) / 6, z: a.z + ((b.z - a.z) * i) / 6 };
      this.burst({ filter: 'lowpass', from: 1500, to: 300, dur: 0.06, gain: 1.6, delay: i * 0.1, at, wet: 0.5 });
      this.tone({ from: 150, to: 70, dur: 0.07, gain: 1, delay: i * 0.1, at, wet: 0.4 });
    }
    this.burst({ filter: 'bandpass', from: 900, to: 2600, q: 1.4, dur: 0.7, gain: 1.2, attack: 0.3, at: b, wet: 0.6 });
  }
  powerDip(): void {
    this.tone({ type: 'sawtooth', from: 180, to: 34, dur: 0.9, gain: 0.5, soft: 900, wet: 0.5 });
    this.tone({ from: 100, to: 40, dur: 0.3, gain: 0.8, wet: 0.5 });
    this.tone({ type: 'sawtooth', from: 40, to: 130, dur: 0.5, gain: 0.3, attack: 0.3, soft: 1200, delay: 1.5, wet: 0.5 });
  }

  // ------------------------------------------------------ caught and caged

  /** Boots dragged over concrete, chains, a slow door. */
  dragged(): void {
    this.tone({ from: 110, to: 28, dur: 0.9, gain: 1, wet: 0.4 });
    for (let i = 0; i < 4; i++) {
      const delay = 0.45 + i * 0.6;
      this.burst({ filter: 'bandpass', from: 420, to: 260, q: 0.8, dur: 0.5, gain: 0.85, attack: 0.18, delay, wet: 0.45 });
      this.tone({ from: 95, to: 40, dur: 0.25, gain: 0.8, delay: delay + 0.32, wet: 0.5 });
    }
    this.voice({ pitch: [62, 78], rough: 13, formants: [[300, 420], [800, 1000]], dur: 1.3, gain: 0.7, attack: 0.4, delay: 0.9, wet: 0.5 });
    this.tone({ type: 'sawtooth', from: 260, to: 430, dur: 0.6, gain: 0.13, attack: 0.2, soft: 1700, vibrato: { rate: 19, depth: 50 }, delay: 2.6, wet: 0.6 });
    this.clang(undefined, 1.1, 3.15, 0.7);
  }
  rattle(): void {
    for (let i = 0; i < 6; i++) this.clang(undefined, 0.42, i * 0.065 * vary(0.3), 1.6);
    this.tone({ from: 130, to: 60, dur: 0.18, gain: 0.7, wet: 0.4 });
  }
  cageOpen(): void {
    this.clang(undefined, 0.8, 0, 1.4);
    this.tone({ type: 'sawtooth', from: 300, to: 520, dur: 0.7, gain: 0.12, attack: 0.15, soft: 1800, vibrato: { rate: 17, depth: 60 }, delay: 0.15, wet: 0.6 });
  }

  // --------------------------------------------------------------- puzzles

  pad(n: number): void {
    const f = [659, 523, 392, 784][n];
    this.tone({ type: 'triangle', from: f, dur: 0.36, gain: 0.42, wet: 0.4 });
    this.tone({ type: 'square', from: f / 2, dur: 0.22, gain: 0.06, soft: 1500, wet: 0.3 });
  }
  tick(): void {
    this.burst({ filter: 'bandpass', from: 2600, q: 2, dur: 0.03, gain: 1.3, wet: 0.1 });
  }
  clunk(): void {
    this.tone({ from: 260, to: 140, dur: 0.07, gain: 0.5, wet: 0.15 });
    this.burst({ filter: 'bandpass', from: 1900, q: 2, dur: 0.04, gain: 0.6, wet: 0.15 });
  }
  wrong(): void {
    this.tone({ type: 'sawtooth', from: 155, to: 140, dur: 0.5, gain: 0.5, soft: 1300, wet: 0.5 });
    this.tone({ type: 'sawtooth', from: 164, to: 149, dur: 0.5, gain: 0.5, soft: 1300, wet: 0.5 });
  }
  step(): void {
    [587, 880].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.25, gain: 0.3, delay: i * 0.09, wet: 0.4 }));
  }
  boxOpen(at: Spatial): void {
    this.clang(at, 0.7, 0, 1.2);
    this.burst({ filter: 'highpass', from: 1500, to: 4800, dur: 0.7, gain: 0.4, attack: 0.05, delay: 0.1, at, wet: 0.4 });
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.5, gain: 0.26, delay: 0.25 + i * 0.08, wet: 0.5 }));
  }
  /** An unsolved box, asking for attention. */
  boxBeep(at: Spatial): void {
    this.tone({ type: 'triangle', from: 1320, dur: 0.09, gain: 0.5, at, wet: 0.4 });
    this.tone({ type: 'triangle', from: 1320, dur: 0.09, gain: 0.5, delay: 0.16, at, wet: 0.4 });
  }
  /** The internet's favourite punchline: one absurdly deep thud. */
  boom(): void {
    this.tone({ from: 95, to: 36, dur: 1.3, gain: 1.3, wet: 0.7 });
    this.tone({ type: 'triangle', from: 190, to: 70, dur: 0.35, gain: 0.7, wet: 0.7 });
    this.burst({ filter: 'lowpass', from: 700, to: 90, dur: 0.4, gain: 0.8, wet: 0.7 });
  }

  end(escaped: boolean): void {
    const notes = escaped ? [392, 494, 587, 784, 988] : [220, 207.7, 164.8, 82.4];
    notes.forEach((f, i) => {
      const delay = i * (escaped ? 0.14 : 0.34);
      this.tone({ type: 'triangle', from: f, dur: escaped ? 0.9 : 1.5, gain: 0.36, delay, wet: 0.7 });
      this.tone({ type: 'sawtooth', from: f / 2, dur: escaped ? 0.7 : 1.5, gain: 0.1, soft: 700, delay, wet: 0.7 });
    });
  }
}
