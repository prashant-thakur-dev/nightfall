import * as THREE from 'three';
import { CAPTURE, NOODLES, PICKUP_INFO, PLAYER } from '../../../shared/src/config';
import { hasLineOfSight } from '../../../shared/src/collision';
import {
  CAGES, EXIT_POS, LOCKERS, ROOM_NAMES, WALL_HEIGHT, cellCenter, cellOf, roomAt,
} from '../../../shared/src/map';
import { RoundSim } from '../../../shared/src/round';
import { createRng, shuffled } from '../../../shared/src/rng';
import { Lock, type BoxPuzzle } from '../../../shared/src/puzzles';
import type { ItemId, PlayerInput, SimEvent, Vec2, WeaponId } from '../../../shared/src/types';
import type { Settings } from '../app/settings';
import { AudioManager } from './audio/AudioManager';
import { InputManager } from './InputManager';
import { Minimap } from './minimap';
import { Scares, type ScareView } from './scares';
import type { HudStore, RoundResult, Threat, Toast } from './store';
import { buildWorld, type WorldView } from './world/buildWorld';
import { createDoll, createLockbox, type BoxModel } from './world/horror';
import { createFlashlight, createItem, createPowerCell, type MonsterModel } from './world/models';
import { createStalker } from './world/stalker';
import { MEME_COUNT, haloTexture, memeTexture, noteTexture } from './world/textures';

const STEP = 1 / 60;
/** Base light level. Dark enough to need the torch, light enough to find a doorway. */
const HEMI = { dark: 0.68, powered: 0.95, fixed: 2 };
type Mode = 'attract' | 'waiting' | 'playing' | 'paused' | 'ending';

export interface GameCallbacks {
  onPaused(reason: 'released' | 'refused'): void;
  onRunning(): void;
  onEnd(result: RoundResult): void;
}
/** DOM nodes the engine moves every frame without involving React. */
export interface Overlay {
  marker: HTMLElement;
  markerLabel: HTMLElement;
  danger: HTMLElement;
  map: HTMLCanvasElement;
  needle: HTMLElement;
  zone: HTMLElement;
}
const DARK_LINES = [
  'skill issue', 'Kevin has added you to a group: “Cage”', 'You have been invited to a meeting you cannot leave.', 'Loading screen tip: do not get caught.',
  'bruh.', 'He was not, in fact, just a coat rack.', 'Your free trial of freedom has ended.',
];
const WRONG_LINES = ['Bruh.', 'Task failed successfully.', 'Emotional damage.', 'Confidently incorrect.', 'Kevin heard that. Kevin is disappointed.'];
const SOLVED_LINES = ['Big brain.', 'Achievement unlocked: literacy.', 'Stonks.', 'They said the degree was useless.', 'Speedrunners hate this one trick.'];
const HELD_SCALE: Record<ItemId, number> = { duck: 0.42, noodles: 0.55, plunger: 0.62, bat: 0.62, stapler: 0.75 };
const isWeapon = (i: ItemId): i is WeaponId => i === 'plunger' || i === 'bat' || i === 'stapler';

type InputSource = (sim: RoundSim) => PlayerInput;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, dt: number, rate: number) => lerp(from, to, 1 - Math.exp(-rate * dt));

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Light) o.dispose();
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** Owns the renderer, the frame loop and presentation. Rules live in RoundSim. */
export class Game {
  readonly audio: AudioManager;
  sim!: RoundSim;
  overlay: Overlay | null = null;
  /** Test hooks: replace human input, or run the clock faster. */
  inputSource: InputSource | null = null;
  timeScale = 1;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly input: InputManager;
  private readonly observer: ResizeObserver;
  private readonly onVisibility = () => {
    if (document.hidden && this.mode === 'playing') this.pause();
  };
  private camera = new THREE.PerspectiveCamera(74, 1, 0.04, 60);
  private scene = new THREE.Scene();
  private world!: WorldView;
  private monster!: MonsterModel;
  private spot!: THREE.SpotLight;
  private hemi!: THREE.HemisphereLight;
  private flashlight!: THREE.Group;
  private hand!: THREE.Group;
  private heldModels!: Record<ItemId, THREE.Group>;
  private cells = new Map<number, THREE.Group>();
  private items = new Map<number, THREE.Group>();
  private ducks = new Map<number, THREE.Group>();

  private mode: Mode = 'attract';
  private raf = 0;
  private last = 0;
  private accumulator = 0;
  private clock = 0;
  private hudIn = 0;
  private endIn = 0;
  private prev = { x: 0, z: 0, mx: 0, mz: 0 };
  private eye = PLAYER.eye;
  private bob = 0;
  private bobAmount = 0;
  private shake = 0;
  private throwAnim = 0;
  private swingAnim = 0;
  private swinging: WeaponId | null = null;
  private minimap!: Minimap;
  private bigMap = false;
  private scares!: Scares;
  private lockBoxes: BoxModel[] = [];
  private boxOpen: number[] = [];
  private beepIn = 3;
  /** Seconds left with every light out. */
  private dimFor = 0;
  /** Cage door last forced open. */
  private openCage = -1;
  private confiscated: ItemId | null = null;
  private lineAt = Math.floor(Math.random() * 100);
  private lightsAt = 0;
  /** Last frame's view of the plunger, so its removal can be heard. */
  private plungerWorn = false;
  private buzzIn = 0;
  private vendingShake = 0;
  private doorOpen = 0;
  private toasts: (Toast & { until: number })[] = [];
  private captions: { id: number; text: string; until: number }[] = [];
  private nextId = 1;
  private lastStepCaption = -10;
  private readonly lookAt = new THREE.Vector3();
  private readonly projected = new THREE.Vector3();

  constructor(
    private readonly container: HTMLElement,
    private settings: Settings,
    private readonly store: HudStore,
    private readonly callbacks: GameCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.audio = new AudioManager(settings);
    this.input = new InputManager(this.renderer.domElement);
    this.input.onLockChange = (locked) => this.lockChanged(locked);
    this.input.onLockError = () => {
      if (this.mode === 'waiting' || this.mode === 'paused') {
        this.mode = 'paused';
        this.callbacks.onPaused('refused');
      }
    };
    this.input.onMapKey = () => {
      if (this.sim.hasMap) this.bigMap = !this.bigMap;
      else this.toast('warn', 'You have not found a map yet', undefined, 2);
    };
    this.audio.occluded = (at) => !hasLineOfSight(this.sim.player.pos, at, this.sim.boxes);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);

    this.load(7);
    this.applySettings(settings);
    this.raf = requestAnimationFrame(this.frame);
  }

  // --------------------------------------------------------------- lifecycle

  private load(seed: number): void {
    disposeTree(this.scene);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030506);
    this.scene.fog = new THREE.FogExp2(0x05090c, 0.05);
    this.sim = new RoundSim(seed);
    this.minimap = new Minimap(this.sim);
    this.bigMap = false;
    this.world = buildWorld(this.sim.closedShutter);
    this.scene.add(this.world.group);

    this.hemi = new THREE.HemisphereLight(0xa6c4ce, 0x36291f, HEMI.dark);
    this.scene.add(this.hemi);
    this.spot = new THREE.SpotLight(0xfff0d2, 0, 25, 0.57, 0.75, 1.22);
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = 0.3;
    this.spot.shadow.bias = -0.002;
    this.spot.castShadow = !this.settings.lowQuality;
    this.scene.add(this.spot, this.spot.target);

    this.monster = createStalker();
    this.scene.add(this.monster.root);

    const halo = haloTexture();
    const glow = (color: number, size: number) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: halo, color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.scale.setScalar(size);
      return s;
    };
    this.cells.clear();
    this.items.clear();
    this.ducks.clear();
    this.dressRound();
    for (const c of this.sim.components) {
      const g = createPowerCell();
      g.position.set(c.x, c.y, c.z);
      g.add(glow(0x39e6ff, 1.7));
      g.visible = !c.locked;
      this.cells.set(c.id, g);
      this.scene.add(g);
    }
    for (const p of this.sim.pickups) {
      const g = createItem(p.item);
      g.position.set(p.x, p.y, p.z);
      g.add(glow(p.item === 'fuse' || p.item === 'map' ? 0x7dff9a : p.item === 'duck' || p.item === 'noodles' ? 0xffc04a : 0xff7a5a, 0.8));
      g.visible = !p.locked;
      this.items.set(p.id, g);
      this.scene.add(g);
    }

    this.camera.clear();
    this.flashlight = createFlashlight();
    this.flashlight.scale.setScalar(0.8);
    this.hand = new THREE.Group();
    this.heldModels = {} as Record<ItemId, THREE.Group>;
    for (const id of Object.keys(HELD_SCALE) as ItemId[]) {
      const model = createItem(id);
      model.scale.setScalar(HELD_SCALE[id]);
      this.heldModels[id] = model;
      this.hand.add(model);
    }
    this.heldModels.duck.rotation.y = -0.5;
    // The torch beam starts beside the hands: damp them so they are not blown out.
    for (const part of [this.hand, this.flashlight]) {
      part.traverse((o) => {
        o.castShadow = false;
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshLambertMaterial) || o.material.userData.held) return;
        const m = o.material;
        m.userData.held = true;
        if (part === this.hand) m.emissive.copy(m.color).multiplyScalar(0.3);
        m.color.multiplyScalar(0.3);
      });
    }
    this.camera.add(this.flashlight, this.hand);
    this.scene.add(this.camera);

    this.accumulator = 0;
    this.eye = PLAYER.eye;
    this.shake = this.throwAnim = this.swingAnim = this.lightsAt = this.vendingShake = this.doorOpen = this.bobAmount = this.dimFor = 0;
    this.openCage = -1;
    this.beepIn = 3;
    this.toasts = [];
    this.captions = [];
    this.lastStepCaption = -10;
    this.remember();
  }

  /** Locked boxes, code notes, posters and the doll. */
  private dressRound(): void {
    const { sim } = this;
    this.lockBoxes = sim.lockBoxes.map((b) => {
      const box = createLockbox(b.puzzle.kind as BoxPuzzle);
      box.root.position.set(b.x, b.y, b.z);
      // The panel faces the nearest open floor.
      const cell = cellOf(b);
      const free = ([[1, 0], [0, 1], [0, -1], [-1, 0]] as const).filter(([dr, dc]) => sim.monsterNav.isOpen(cell.r + dr, cell.c + dc))
        .map(([dr, dc]) => cellCenter(cell.r + dr, cell.c + dc)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
      if (free) box.root.rotation.y = Math.round(Math.atan2(free.x - b.x, free.z - b.z) / (Math.PI / 2)) * (Math.PI / 2);
      this.scene.add(box.root);
      return box;
    });
    this.boxOpen = sim.lockBoxes.map(() => 0);
    const hang = (s: { x: number; y: number; z: number; nx: number; nz: number }, w: number, h: number, map: THREE.Texture, glow: number, tilt: number) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, emissive: glow, color: 0x6e6e6e }));
      o.position.set(s.x + s.nx * 0.01, s.y, s.z + s.nz * 0.01);
      o.rotation.set(0, Math.atan2(s.nx, s.nz), tilt);
      this.scene.add(o);
    };
    for (const n of sim.notes) hang(n, 0.36, 0.36, noteTexture(n.symbol, n.digit), 0x4a4010, 0.07);
    const memes = shuffled(Array.from({ length: MEME_COUNT }, (_, i) => i), createRng(sim.seed));
    sim.posters.forEach((s, i) => hang(s, 0.8, 1, memeTexture(memes[i]), 0x14120f, (i % 3 - 1) * 0.03));

    const doll = createDoll();
    this.scene.add(doll.root);
    this.scares = new Scares({
      audio: this.audio, doll,
      caption: (text, at) => this.caption(text, at),
      dim: (s) => { this.dimFor = Math.max(this.dimFor, s); },
      shake: (n) => { if (!this.settings.reducedMotion) this.shake = Math.max(this.shake, n); },
      calm: () => this.settings.reducedMotion,
      enabled: () => this.settings.jumpScares,
    });
  }

  /** What the scare director may know. Also used by the browser test. */
  scareView(): ScareView {
    const { sim } = this;
    const m = sim.monster;
    const locker = sim.player.locker === null ? null : LOCKERS[sim.player.locker];
    const near = Math.hypot(m.pos.x - sim.player.pos.x, m.pos.z - sim.player.pos.z) < 7;
    return {
      pos: locker ? { x: locker.x, z: locker.z + 0.06 } : sim.player.pos, yaw: this.input.yaw, eye: locker ? 1.6 : this.eye,
      // If the Stalker watched you climb in, that is scare enough.
      hiding: this.mode === 'playing' && locker !== null && !sim.player.compromised && sim.taken === null,
      boxes: sim.boxes, busy: sim.busy,
      quiet: this.mode !== 'playing' || near || m.state === 'CHASE' || sim.taken !== null || sim.player.cage !== null
        || sim.player.locker !== null || sim.phase === 'UNLOCKING' || sim.phase === 'ESCAPE',
    };
  }

  private line(from: readonly string[]): string {
    return from[this.lineAt++ % from.length];
  }

  /** Build a fresh round and ask for the mouse. Call from a user gesture. */
  start(seed: number): void {
    this.load(seed);
    this.input.reset();
    this.store.reset();
    this.audio.unlock();
    this.mode = 'waiting';
    this.publish();
    void this.input.lock();
  }

  resume(): void {
    this.audio.unlock();
    void this.input.lock();
  }

  pause(): void {
    if (this.input.locked) this.input.unlock();
    else this.lockChanged(false);
  }

  /** Back to the title backdrop. */
  abandon(): void {
    this.mode = 'attract';
    this.input.unlock();
    this.audio.suspend();
    this.load(7);
  }

  private lockChanged(locked: boolean): void {
    if (locked && (this.mode === 'waiting' || this.mode === 'paused')) {
      this.mode = 'playing';
      this.audio.resume();
      this.callbacks.onRunning();
    } else if (!locked && this.mode === 'playing') {
      this.mode = 'paused';
      this.audio.suspend();
      this.callbacks.onPaused('released');
    }
    this.store.set({ captured: locked });
  }

  applySettings(s: Settings): void {
    this.settings = s;
    this.input.sensitivity = s.sensitivity;
    this.audio.apply(s);
    this.spot.castShadow = !s.lowQuality;
    this.renderer.toneMappingExposure = 1.2 * s.brightness;
    this.resize();
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.settings.lowQuality ? 0.75 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.observer.disconnect();
    this.input.dispose();
    this.audio.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Resource counts, used to prove restarts do not leak. */
  get memory(): { geometries: number; textures: number } {
    return { ...this.renderer.info.memory };
  }

  // --------------------------------------------------------------- frame loop

  private remember(): void {
    const { player, monster } = this.sim;
    this.prev = { x: player.pos.x, z: player.pos.z, mx: monster.pos.x, mz: monster.pos.z };
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    // The title backdrop does not need full speed; leave the machine alone.
    if (this.mode === 'attract' && now - this.last < 30) return;
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    if (this.mode === 'paused') return;
    this.clock += dt;

    if (this.mode === 'playing') {
      this.scares.update(dt, this.scareView());
      this.accumulator += dt * this.timeScale;
      while (this.accumulator >= STEP && !this.sim.outcome) {
        this.accumulator -= STEP;
        this.remember();
        const input = this.inputSource?.(this.sim) ?? this.input.sample(this.sim.inventory, this.sim.puzzle !== null);
        if (this.inputSource) {
          this.input.yaw = input.yaw;
          this.input.pitch = input.pitch;
        }
        this.sim.step(STEP, input);
        for (const e of this.sim.drainEvents()) this.react(e);
      }
    } else if (this.mode === 'ending') {
      this.endIn -= dt;
      if (this.endIn <= 0) this.finish();
    }

    this.present(dt);
    this.renderer.render(this.scene, this.camera);
    this.hudIn = this.sim.puzzle || this.scares.inFace ? 0 : this.hudIn - dt;
    if (this.hudIn <= 0 && this.mode !== 'attract') {
      this.hudIn = 0.1;
      this.publish();
    }
  };

  private finish(): void {
    const { outcome, time, stats } = this.sim;
    this.mode = 'attract';
    this.input.unlock();
    this.audio.suspend();
    if (outcome) this.callbacks.onEnd({ outcome, time, stats: { ...stats, discoveries: [...stats.discoveries] } });
  }

  // ------------------------------------------------------------ event feedback

  private toast(kind: Toast['kind'], title: string, text?: string, seconds = 4): void {
    this.toasts = this.toasts.filter((t) => t.title !== title);
    this.toasts.push({ id: this.nextId++, kind, title, text, until: this.clock + seconds });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  private caption(text: string, at?: Vec2, seconds = 2.4): void {
    const where = at ? ` (${this.direction(at)})` : '';
    this.captions = this.captions.filter((c) => !c.text.startsWith(text));
    this.captions.push({ id: this.nextId++, text: text + where, until: this.clock + seconds });
    if (this.captions.length > 3) this.captions.shift();
  }

  private bearing(at: Vec2): number {
    const { pos } = this.sim.player;
    return Math.atan2(at.x - pos.x, -(at.z - pos.z)) + this.input.yaw;
  }

  private direction(at: Vec2): string {
    const a = ((this.bearing(at) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return ['ahead', 'right', 'behind', 'left'][Math.round(a / (Math.PI / 2)) % 4];
  }

  private react(e: SimEvent): void {
    const { sim, audio } = this;
    const m = sim.monster.pos;
    switch (e.type) {
      case 'footstep':
        if (e.who === 'player') {
          audio.footstep(e.loud);
        } else {
          // Bare feet: close to silent on patrol. The lights, the dread and your heartbeat give it away.
          const stealthy = sim.monster.state === 'PATROL' || sim.monster.state === 'COOLDOWN';
          audio.monsterStep(e, e.loud, stealthy);
          const d = Math.hypot(e.x - sim.player.pos.x, e.z - sim.player.pos.z);
          if (d < 7 && !stealthy && !this.settings.reducedMotion) this.shake = Math.max(this.shake, (1 - d / 7) * 0.35);
          if (d < 14 && this.clock - this.lastStepCaption > 3) {
            this.lastStepCaption = this.clock;
            this.caption(stealthy ? 'Soft, bare footsteps' : 'Footsteps, fast and heavy', e);
          }
        }
        break;
      case 'component':
        this.removeFrom(this.cells, sim.components.find((c) => c.x === e.x && c.z === e.z)?.id);
        audio.pickup('cell');
        this.toast('info', `Power cell ${e.count} of 3`, e.count === 3 ? 'Take them to the breaker in the Electrical Room.' : undefined);
        break;
      case 'item-pickup': {
        const p = sim.pickups.filter((i) => i.taken && this.items.has(i.id));
        for (const i of p) this.removeFrom(this.items, i.id);
        const key = e.item === 'fuse' || e.item === 'map';
        audio.pickup(key ? 'key' : 'item');
        if (e.item === 'duck') audio.squeak(sim.player.pos, 0.35, 0.3);
        const def = PICKUP_INFO[e.item];
        this.toast('item', `${def.icon} ${def.name}`, e.first ? key ? def.description : `${def.description} Left click to use.` : 'Another one. Of course.', e.first ? 6.5 : 2.5);
        break;
      }
      case 'denied':
        audio.denied();
        this.toast('warn', e.message, undefined, 2.2);
        break;
      case 'duck-throw':
        audio.whoosh();
        this.throwAnim = 1;
        break;
      case 'duck-bounce':
        audio.duckBounce(e);
        break;
      case 'duck-squeak': {
        audio.squeak(e);
        this.caption('SQUEAK', e);
        const duck = this.ducks.get(sim.ducks.find((d) => d.x === e.x && d.z === e.z)?.id ?? -1);
        if (duck) duck.userData.squash = 1;
        break;
      }
      case 'slurp-start':
        audio.slurp();
        this.caption('You slurp, far too loudly');
        break;
      case 'slurp-done':
        audio.gulp();
        this.toast('item', `Stamina +${e.restored}`, 'You feel briefly employable.', 3);
        break;
      case 'slurp-cancel':
        audio.denied();
        this.toast('warn', 'Slurp interrupted', {
          chase: 'It is not here for the noodles.', hit: 'Worst lunch break ever.',
          sprint: 'You cannot run with noodles.', manual: 'Noodles saved for later.',
        }[e.reason], 3);
        break;
      case 'attack': {
        this.swinging = e.item;
        this.swingAnim = 1;
        if (e.item === 'stapler') {
          audio.staple();
          this.shake = this.settings.reducedMotion ? 0 : 0.35;
        } else audio.whoosh(true);
        if (e.result === 'miss') break;
        if (e.item === 'bat') audio.batHit(m);
        else if (e.item === 'plunger') audio.plungerHit(m);
        else audio.yelp(m);
        if (e.item !== 'stapler' && !this.settings.reducedMotion) this.shake = 0.5;
        if (e.result === 'flinch') this.toast('warn', 'It shrugged that off', 'It is ready for you now. Run!', 2.5);
        else if (e.item === 'plunger') this.toast('joke', 'Plunged.', 'It needs some time alone with this.', 3.5);
        else this.toast('info', 'Stunned! Go, go, go', undefined, 2);
        this.caption(e.item === 'plunger' ? 'THWOP. Muffled outrage' : e.item === 'bat' ? 'TONK' : 'An offended yelp', m);
        break;
      }
      case 'weapon-spent':
        this.toast('warn', `${PICKUP_INFO[e.item].name} used up`, e.item === 'bat' ? 'Morale is now at an all-time low.' : undefined, 3);
        break;
      case 'lights-on':
        audio.lightsOn();
        this.lightsAt = this.clock;
        this.toast('info', 'Lights restored', 'You can see everything. So can it.', 5);
        this.caption('Fuse sparks. Lights clunk on, room by room');
        break;
      case 'flashlight':
        audio.click();
        break;
      case 'inspect':
        if (e.gag !== 'vending') audio.paper();
        this.toast('joke', e.first ? 'Discovery logged' : e.gag === 'vending' ? 'SNAK·O·TRON' : 'Still true', e.text, 6.5);
        break;
      case 'vending-kick':
        audio.clank(e);
        this.vendingShake = 1;
        this.caption('CLANG', e);
        break;
      case 'breaker-on':
        audio.breaker();
        this.shake = this.settings.reducedMotion ? 0 : 0.6;
        this.toast('info', 'Power restored', 'Now send the signal from Signal Control.', 5);
        this.caption('Generators roar to life. Everything heard that');
        break;
      case 'console-tick':
        audio.consoleTick();
        break;
      case 'console-done':
        audio.signal();
        this.toast('warn', 'Signal sent', 'The airlock opens in 8 seconds. It knows where you are.', 6);
        this.caption('The signal echoes through the facility');
        break;
      case 'exit-open':
        audio.exitOpen();
        this.toast('info', 'Airlock open. Run!', 'South-east, off the South Corridor.', 6);
        this.caption('Airlock hisses open', EXIT_POS);
        break;
      case 'hide':
        audio.locker();
        if (e.entered) {
          this.input.yaw = Math.PI;
          this.input.pitch = 0;
          if (e.compromised) this.toast('warn', 'It saw you get in', undefined, 3);
        }
        break;
      case 'monster-state':
        if (e.to === 'CHASE') {
          audio.growl(m, true);
          this.caption('A SCREECH: it has seen you', m, 3);
        } else if (e.to === 'INVESTIGATE') {
          audio.growl(m, false);
          this.caption('A curious growl', m);
        } else if (e.to === 'COOLDOWN' && sim.monster.plungered) {
          this.caption('It stumbles off, tugging at the plunger', m, 3);
        } else if (e.from === 'COOLDOWN' && e.to === 'PATROL' && this.plungerWorn) {
          audio.plungerPop(m);
          this.caption('A distant POP', m);
        } else if (e.from === 'CHASE' && e.to === 'COOLDOWN' && sim.player.invulnerable === 0) {
          this.caption('Wheezing. It is backing off', m);
        } else if (e.from === 'CHASE' && e.to === 'SEARCH') {
          this.caption('It lost sight of you. It is searching', m);
        }
        break;
      case 'monster-confused':
        audio.confused(m);
        this.caption('A confused grunt. Then a tiny squeak', m, 3.5);
        break;
      case 'monster-lunge':
        audio.lunge(m);
        break;
      case 'hit':
        audio.hit();
        audio.lunge(m);
        this.shake = this.settings.reducedMotion ? 0 : 1;
        break;
      case 'taken':
        this.confiscated = e.confiscated;
        this.lineAt++;
        audio.growl(m, true);
        audio.dragged();
        if (this.settings.jumpScares) audio.scream();
        this.caption('You are dragged across the floor', undefined, 3.5);
        break;
      case 'caged': {
        const cage = CAGES[e.cage];
        this.openCage = -1;
        this.input.yaw = Math.atan2(-(cage.out.x - cage.x), -(cage.out.z - cage.z));
        this.input.pitch = 0.12;
        this.remember();
        audio.growl(sim.monster.pos, false);
        if (this.settings.jumpScares) audio.sing({ x: cage.x - (cage.out.x - cage.x) * 1.5, z: cage.z - (cage.out.z - cage.z) * 1.5 }, 10);
        this.caption('Slow breathing. It is watching you wake', sim.monster.pos, 3);
        this.toast('warn', sim.player.health === 1 ? 'Last chance' : 'Kevin locked you up', sim.player.health === 1 ? 'If he catches you again, he keeps you.' : 'He leaves when he gets bored. Pick the lock.', 6);
        break;
      }
      case 'freed':
        this.openCage = e.cage;
        this.remember();
        audio.cageOpen();
        this.toast('info', 'Cage open', 'Quietly, now.', 3);
        break;
      case 'puzzle-open':
        audio.click();
        break;
      case 'puzzle-close':
        if (e.reason === 'chase') this.toast('warn', 'It is coming! Leave the box', undefined, 2.5);
        break;
      case 'puzzle-press':
        if (e.result === 'move') audio.tick();
        else if (e.result === 'act' && e.kind !== 'memory') audio.clunk();
        else if (e.result === 'good') audio.step();
        else if (e.result === 'bad') {
          if (e.kind === 'lock') audio.rattle();
          else {
            audio.wrong();
            audio.boom();
            this.toast('joke', this.line(WRONG_LINES), undefined, 2.2);
          }
          this.caption(e.kind === 'lock' ? 'The bars rattle, loudly' : 'A loud, judgemental buzz');
        }
        break;
      case 'puzzle-pad':
        audio.pad(e.pad);
        break;
      case 'box-open': {
        const b = sim.lockBoxes[e.box];
        audio.boxOpen(b);
        for (const c of sim.components) if (!c.taken && !c.locked) this.cells.get(c.id)!.visible = true;
        for (const p of sim.pickups) if (!p.taken && !p.locked) this.items.get(p.id)!.visible = true;
        const inside = e.reward === 'cell' ? 'A power cell!' : `${PICKUP_INFO[e.reward].icon} ${PICKUP_INFO[e.reward].name}`;
        this.toast('item', this.line(SOLVED_LINES), `Inside: ${inside}`, 4.5);
        this.scares.tempt(0.45);
        break;
      }
      case 'note':
        audio.paper();
        this.toast('item', `Code note: ${e.symbol} is ${e.digit}`, 'It opens the box with the code lock.', 4);
        break;
      case 'room':
        if (e.first) this.scares.tempt(0.3);
        break;
      case 'time-warning':
        audio.warning();
        this.toast('warn', e.seconds >= 60 ? `${e.seconds / 60} minute${e.seconds > 60 ? 's' : ''} until lockdown` : `${e.seconds} seconds until lockdown`);
        break;
      case 'end':
        audio.end(e.outcome === 'escaped');
        if (e.outcome === 'caught') audio.stinger();
        this.mode = 'ending';
        this.endIn = e.outcome === 'caught' ? 1.8 : 1.1;
        break;
    }
  }

  private removeFrom(map: Map<number, THREE.Group>, id: number | undefined): void {
    const g = id === undefined ? undefined : map.get(id);
    if (!g) return;
    map.delete(id!);
    // Hidden, not disposed: the halo texture is shared. Freed with the scene.
    g.visible = false;
  }

  // ------------------------------------------------------------- presentation

  private present(dt: number): void {
    const { sim } = this;
    const calm = this.settings.reducedMotion;
    const a = this.mode === 'playing' ? this.accumulator / STEP : 1;
    const attract = this.mode === 'attract';
    const p = sim.player;
    const px = lerp(this.prev.x, p.pos.x, a);
    const pz = lerp(this.prev.z, p.pos.z, a);
    const mx = lerp(this.prev.mx, sim.monster.pos.x, a);
    const mz = lerp(this.prev.mz, sim.monster.pos.z, a);
    const cam = this.camera;

    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (attract) {
      // Title backdrop: something is standing at the end of the junction.
      const t = this.clock * (calm ? 0 : 0.12);
      cam.position.set(24.2 + Math.sin(t) * 0.35, 1.45, 23.4);
      cam.rotation.set(0.03, 0.36 + Math.sin(t * 0.8) * 0.03, 0, 'YXZ');
      this.monster.root.position.set(24.7, 0, 17.6);
      this.monster.root.rotation.y = Math.PI + 0.1;
      this.monster.animate(dt, { speed: 0, chasing: false, confused: false, windup: false, awareness: 0, stunned: false, plungered: false, grabbing: false });
    } else {
      this.eye = ease(this.eye, p.crouching && p.locker === null ? PLAYER.eyeCrouched : PLAYER.eye, dt, 11);
      const speed = Math.hypot(p.pos.x - this.prev.x, p.pos.z - this.prev.z) / STEP;
      this.bobAmount = ease(this.bobAmount, calm || this.mode !== 'playing' ? 0 : Math.min(1, speed / PLAYER.sprint), dt, 8);
      this.bob += speed * dt * 1.75;
      const kick = this.shake * this.shake * 0.045;
      cam.position.set(px, this.eye + Math.sin(this.bob * 2) * 0.035 * this.bobAmount + Math.sin(this.clock * 61) * kick, pz);
      cam.rotation.set(this.input.pitch + Math.sin(this.clock * 53) * kick, this.input.yaw + Math.cos(this.clock * 47) * kick, 0, 'YXZ');
      if (p.locker !== null) cam.position.set(LOCKERS[p.locker].x, 1.6, LOCKERS[p.locker].z + 0.06);

      const grabbed = sim.outcome === 'caught' || sim.taken !== null;
      this.monster.root.position.set(mx, 0, mz);
      this.monster.root.rotation.y = sim.monster.yaw;
      this.monster.animate(this.mode === 'playing' ? dt * this.timeScale : dt, {
        speed: this.mode === 'playing' ? sim.monster.speed : 0,
        chasing: sim.monster.state === 'CHASE' || grabbed,
        confused: sim.monster.confused > 0 || sim.monster.staring > 0,
        windup: sim.monster.windup > 0 || grabbed,
        awareness: sim.monster.staring > 0 ? 1 : sim.monster.awareness,
        stunned: sim.monster.stunned > 0.4,
        plungered: sim.monster.plungered,
        grabbing: grabbed,
      });
      this.plungerWorn = sim.monster.plungered;
      if (grabbed) {
        // Last thing you see: where its face should be, and the name badge.
        const dx = px - mx;
        const dz = pz - mz;
        const d = Math.max(0.01, Math.hypot(dx, dz));
        const reach = 1.35 - Math.min(0.3, sim.taken === null ? 0 : (CAPTURE.face + CAPTURE.dark - sim.taken) * 0.6);
        this.monster.root.position.set(px - (dx / d) * reach, 0, pz - (dz / d) * reach);
        this.monster.root.rotation.y = Math.atan2(-dx, -dz);
        cam.lookAt(this.monster.head(this.lookAt));
      }
    }

    this.presentLights(dt, mx, mz, attract);
    this.presentHands(dt, attract);

    let i = 0;
    for (const g of [...this.cells.values(), ...this.items.values()]) {
      g.rotation.y += dt * 0.9;
      const halo = g.children[g.children.length - 1] as THREE.Sprite;
      halo.material.opacity = 0.42 + Math.sin(this.clock * 2.6 + i++) * 0.16;
    }
    for (const d of sim.ducks) {
      let g = this.ducks.get(d.id);
      if (!g) {
        g = createItem('duck');
        this.ducks.set(d.id, g);
        this.scene.add(g);
      }
      g.position.set(d.x, d.y - 0.1, d.z);
      if (!d.landed) g.rotation.set(g.rotation.x + dt * 9, g.rotation.y + dt * 5, 0);
      else g.rotation.x = g.rotation.z = 0;
      const squash = (g.userData.squash = Math.max(0, ((g.userData.squash as number | undefined) ?? 0) - dt * 3));
      const s = 1.25;
      g.scale.set(s * (1 + squash * 0.3), s * (1 - squash * 0.45), s * (1 + squash * 0.3));
    }

    this.lockBoxes.forEach((b, n) => {
      this.boxOpen[n] = ease(this.boxOpen[n], sim.lockBoxes[n].puzzle.solved ? 1 : 0, dt, 5);
      b.set(this.boxOpen[n] < 0.01 ? 0 : this.boxOpen[n], (this.clock + n * 0.4) % 1.4 < 0.7);
    });
    this.world.cageDoors.forEach((door, n) => { door.rotation.y = ease(door.rotation.y, n === this.openCage ? -1.9 : 0, dt, 4); });
    this.beepIn -= dt;
    if (this.mode === 'playing' && this.beepIn <= 0 && !sim.busy) {
      this.beepIn = 3.2;
      const near = sim.lockBoxes.filter((b) => !b.puzzle.solved).map((b) => ({ b, d: Math.hypot(b.x - px, b.z - pz) })).sort((q, r) => q.d - r.d)[0];
      if (near && near.d < 11) {
        this.audio.boxBeep(near.b);
        this.caption('A box beeps', near.b, 1.6);
      }
    }

    this.vendingShake = Math.max(0, this.vendingShake - dt * 2.5);
    this.world.vending.rotation.z = Math.sin(this.clock * 45) * 0.035 * this.vendingShake;
    this.doorOpen = ease(this.doorOpen, sim.exitOpen ? 1 : 0, dt, 2.2);
    this.world.exitDoor.position.y = WALL_HEIGHT / 2 + this.doorOpen * (WALL_HEIGHT - 0.35);
    this.world.exitLamp.color.setHex(sim.exitOpen ? 0x3dff6a : sim.phase === 'UNLOCKING' && this.clock % 0.6 < 0.3 ? 0xffb020 : 0xff3018);
    this.world.breakerLamp.color.setHex(sim.powered ? 0x3dff6a : sim.phase === 'BREAKER' ? 0xffb020 : 0xff3a20);
    this.world.fuse.visible = sim.lightsOn;
    this.world.fuseLamp.color.setHex(sim.lightsOn ? 0x3dff6a : sim.hasFuse ? 0xffb020 : 0xff3a20);
    this.world.consoleScreen.color.setHex(sim.powered ? 0xffffff : 0x223333);

    if (!attract) {
      this.presentOverlay(mx, mz);
      const d = Math.hypot(mx - px, mz - pz);
      this.audio.update(dt, { x: px, z: pz, yaw: this.input.yaw }, {
        chase: this.mode === 'playing' && sim.monster.state === 'CHASE',
        near: Math.max(0, 1 - d / 13),
        powered: sim.powered,
        lights: sim.lightsOn,
        breath: this.mode === 'playing' ? 1 - p.stamina / PLAYER.stamina : 0,
      });
    }
  }

  private presentLights(dt: number, mx: number, mz: number, attract: boolean): void {
    const { powered, lightsOn } = this.sim;
    const calm = this.settings.reducedMotion;
    this.hemi.intensity = ease(this.hemi.intensity, this.dimFor > 0 ? 0.05 : attract ? 0.6 : lightsOn ? HEMI.fixed : powered ? HEMI.powered : HEMI.dark, dt, this.dimFor > 0 ? 30 : 3);
    // A trick of the lights must never cost a chase.
    this.dimFor = this.sim.monster.state === 'CHASE' ? 0 : this.dimFor - dt;
    this.buzzIn -= dt;
    this.world.fixtures.forEach((f, i) => {
      // Tubes strike one bank after another once the fuse is in.
      const struck = lightsOn && this.clock - this.lightsAt > 0.5 + (i % 5) * 0.32;
      let level = f.emergency ? (struck ? 0.35 : 1) : struck ? 1.45 : powered ? 0.5 : 0.24;
      if (attract) level = f.light.position.x > 20 && f.light.position.x < 26 ? 0.8 : 0.16;
      const t = this.clock + f.seed;
      if (!calm) {
        const sinceStrike = this.clock - this.lightsAt - 0.5 - (i % 5) * 0.32;
        if (f.emergency) level *= 0.75 + 0.25 * Math.sin(t * 2.2);
        else if (struck && sinceStrike < 0.6) level *= Math.sin(sinceStrike * 60) > 0 ? 1 : 0.2;
        // Tired tubes stutter now and then; far less once they have a good fuse.
        else if (Math.sin(t * 0.7) > (struck ? 0.995 : 0.88)) level *= Math.sin(t * 37) + Math.sin(t * 23) > 0 ? 1.15 : 0.2;
      }
      // Lights fail around the creature: a visual warning that works with the sound off.
      const d = Math.hypot(f.light.position.x - mx, f.light.position.z - mz);
      if (d < 8 && !attract) {
        const dark = calm || Math.sin(t * 29) * Math.sin(t * 17.3) <= -0.1;
        level *= calm ? 0.5 : dark ? 0.15 : 0.9;
        if (dark && !calm && this.buzzIn <= 0 && this.mode === 'playing') {
          this.buzzIn = 0.5 + Math.random();
          this.audio.buzz(f.light.position);
        }
      }
      if (this.dimFor > 0) level = 0;
      f.light.intensity = f.base * level;
      f.bulb.color.setHex(f.emergency ? 0xff4a22 : 0xd8f4f0).multiplyScalar(0.12 + Math.min(1, level) * 0.88);
    });
  }

  private presentHands(dt: number, attract: boolean): void {
    const { player: p, inventory, monster } = this.sim;
    const cam = this.camera;
    const visible = !attract && p.locker === null && this.sim.outcome !== 'caught' && this.sim.taken === null && p.cage === null && !this.scares.inFace;
    const sway = Math.sin(this.bob) * 0.012 * this.bobAmount;
    this.flashlight.visible = visible;
    this.flashlight.position.set(0.2 + sway, -0.19 + Math.abs(sway) * 0.7, -0.36);
    const lens = this.flashlight.getObjectByName('lens');
    if (lens) lens.visible = p.flashlight;

    let level = attract ? 0 : p.flashlight && this.dimFor <= 0 ? 48 : 0;
    const d = Math.hypot(monster.pos.x - p.pos.x, monster.pos.z - p.pos.z);
    if (level && d < 6 && !this.settings.reducedMotion && Math.sin(this.clock * 31) * Math.sin(this.clock * 13) > 0.6) level *= 0.4;
    // Point blank, full power would bleach its face to a blank.
    if (this.sim.taken !== null || this.sim.outcome === 'caught') level *= 0.1;
    this.spot.intensity = level;
    this.spot.position.copy(cam.position);
    this.spot.position.y -= 0.12;
    cam.getWorldDirection(this.lookAt).multiplyScalar(6).add(cam.position);
    this.spot.target.position.lerp(this.lookAt, 1 - Math.exp(-18 * dt));

    this.throwAnim = Math.max(0, this.throwAnim - dt * 3.4);
    const held = inventory.held;
    this.swingAnim = Math.max(0, this.swingAnim - dt * 2.9);
    // A weapon that has just broken stays in the hand until its swing ends.
    const shown = this.swingAnim > 0 && this.swinging ? this.swinging : held?.item;
    for (const id of Object.keys(this.heldModels) as ItemId[]) {
      this.heldModels[id].visible = id === shown && (id !== 'duck' || this.throwAnim < 0.4);
    }
    const weapon = shown && isWeapon(shown) ? shown : null;
    this.hand.visible = visible;
    const slurp = p.slurp === null ? 0 : Math.min(1, (NOODLES.duration - p.slurp) * 4);
    const toss = Math.sin(this.throwAnim * Math.PI);
    this.hand.position.set(
      lerp(-0.21, -0.02, slurp) + sway,
      lerp(-0.2, -0.3, slurp) + Math.sin(this.clock * 26) * 0.005 * slurp + toss * 0.1,
      lerp(-0.4, -0.38, slurp) - toss * 0.18,
    );
    this.hand.rotation.set(slurp * 0.45, 0, 0);
    if (!weapon) return;
    const s = 1 - this.swingAnim;
    const active = this.swingAnim > 0;
    if (weapon === 'stapler') {
      this.hand.position.z += active ? this.swingAnim ** 3 * 0.09 : 0;
      this.hand.rotation.x = active ? this.swingAnim ** 3 * 0.35 : 0;
    } else if (weapon === 'bat') {
      // Wind up over the shoulder, then through and back.
      const arc = active ? (s < 0.18 ? -s / 0.18 * 0.5 : s < 0.45 ? -0.5 + ((s - 0.18) / 0.27) * 2.1 : 1.6 * (1 - (s - 0.45) / 0.55)) : 0;
      this.hand.rotation.set(-0.45 - arc * 0.75, 0, -0.25 - arc * 0.95);
      this.hand.position.y -= 0.06;
    } else {
      // The plunger is held cup-first and jabbed.
      const jab = active ? Math.sin(Math.min(1, s * 1.7) * Math.PI) : 0;
      this.hand.rotation.set(1.25 + jab * 0.3, 0, -0.3 * (1 - jab));
      this.hand.position.z -= 0.24 + jab * 0.3;
      this.hand.position.x += jab * 0.14;
      this.hand.position.y += 0.02 + jab * 0.08;
    }
  }

  private presentOverlay(mx: number, mz: number): void {
    const o = this.overlay;
    if (!o) return;
    const { sim } = this;
    // Rooms are signposted, so only the final run gets a marker.
    const target = sim.phase === 'ESCAPE' ? { ...cellCenter(15, 21), y: 1.6 } : sim.phase === 'UNLOCKING' ? EXIT_POS : null;
    if (target && this.mode === 'playing') {
      const v = this.projected.set(target.x, target.y + 0.5, target.z).project(this.camera);
      const behind = v.z > 1;
      const x = Math.max(-0.9, Math.min(0.9, behind ? (v.x > 0 ? -0.9 : 0.9) : v.x));
      const y = Math.max(-0.6, Math.min(0.72, behind ? 0 : v.y));
      const metres = Math.hypot(target.x - sim.player.pos.x, target.z - sim.player.pos.z);
      o.marker.style.opacity = metres < 2.5 ? '0' : '1';
      o.marker.style.transform = `translate(${((x + 1) / 2) * this.container.clientWidth}px, ${((1 - y) / 2) * this.container.clientHeight}px)`;
      o.markerLabel.textContent = `${Math.round(metres)} m`;
    } else {
      o.marker.style.opacity = '0';
    }
    if (sim.hasMap) this.minimap.draw(o.map, this.input.yaw);
    if (sim.puzzle instanceof Lock) {
      const { needle, zone, width } = sim.puzzle;
      o.needle.style.left = `${needle * 100}%`;
      o.zone.style.left = `${zone * 100}%`;
      o.zone.style.width = `${width * 100}%`;
    }
    // Direction is rounded to 45 degrees: a warning, not a radar.
    const d = Math.hypot(mx - sim.player.pos.x, mz - sim.player.pos.z);
    const strength = sim.monster.state === 'CHASE' ? 1 : Math.max(0, 1 - d / 13) * 0.75;
    o.danger.style.opacity = this.mode === 'playing' ? strength.toFixed(2) : '0';
    const step = Math.PI / 4;
    o.danger.style.transform = `rotate(${Math.round(this.bearing({ x: mx, z: mz }) / step) * 45}deg)`;
  }

  // --------------------------------------------------------------------- HUD

  private objective(): { title: string; hint: string } {
    const { sim } = this;
    switch (sim.phase) {
      case 'COLLECT': {
        const open = sim.lockBoxes.filter((b) => b.puzzle.solved).length;
        return { title: 'Find 3 power cells', hint: `Listen for beeping boxes. ${open} of 5 cracked` };
      }
      case 'BREAKER':
        return { title: 'Restore the breaker', hint: 'Electrical Room, off the North Corridor' };
      case 'SIGNAL':
        return { title: 'Send the signal', hint: 'Signal Control. It will be loud' };
      case 'UNLOCKING':
        return { title: `Airlock opens in ${Math.ceil(Math.max(0, sim.exitIn))}`, hint: 'Get away from the console' };
      case 'ESCAPE':
        return { title: 'Escape through the airlock', hint: 'South Corridor, east end' };
    }
  }

  private threat(): Threat {
    const m = this.sim.monster;
    if (m.stunned > 0) return 'stunned';
    if (m.state === 'CHASE') return 'hunted';
    if (m.state === 'INVESTIGATE') return 'alert';
    if (m.state === 'SEARCH') return 'searching';
    return Math.hypot(m.pos.x - this.sim.player.pos.x, m.pos.z - this.sim.player.pos.z) < 10 ? 'near' : 'calm';
  }

  private publish(): void {
    const { sim } = this;
    const p = sim.player;
    this.toasts = this.toasts.filter((t) => t.until > this.clock);
    this.captions = this.captions.filter((c) => c.until > this.clock);
    this.store.set({
      ...this.objective(),
      side: sim.lightsOn ? '' : sim.hasFuse ? 'Side job: fit the fuse in the Electrical Room' : 'Side job: one box holds a fuse for the lights',
      puzzle: sim.puzzle?.view() ?? null,
      codes: sim.phase === 'COLLECT' ? sim.notes.filter((n) => n.read).map((n) => `${n.symbol} ${n.digit}`).join('   ') : '',
      dark: sim.taken !== null && sim.taken <= CAPTURE.dark ? { line: DARK_LINES[this.lineAt % DARK_LINES.length], lost: this.confiscated ? `Kevin took your ${PICKUP_INFO[this.confiscated].name}.` : '' } : null,
      hasMap: sim.hasMap,
      bigMap: this.bigMap,
      components: sim.stats.components,
      seconds: Math.ceil(sim.timeLeft),
      health: p.health,
      stamina: Math.round(p.stamina),
      exhausted: p.exhausted,
      slots: sim.inventory.slots.map((s) => (s ? { ...s } : null)),
      activeSlot: sim.inventory.active,
      prompt: sim.focus && !this.scares.inFace ? { text: sim.focus.text, ready: sim.focus.ready, progress: sim.focus.progress } : null,
      slurp: p.slurp === null ? null : 1 - p.slurp / NOODLES.duration,
      room: ROOM_NAMES[roomAt(p.pos)],
      crouching: p.crouching,
      flashlight: p.flashlight,
      hidden: p.locker !== null,
      slats: p.locker !== null && !this.scares.inFace,
      compromised: p.compromised,
      threat: this.threat(),
      awareness: Math.round(sim.monster.awareness * 10) / 10,
      toasts: this.toasts.map(({ id, kind, title, text }) => ({ id, kind, title, text })),
      captions: this.settings.captions ? this.captions.map(({ id, text }) => ({ id, text })) : [],
    });
  }
}
