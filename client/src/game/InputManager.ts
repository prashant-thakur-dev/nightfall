import type { PlayerInput } from '../../../shared/src/types';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight',
  'KeyC', 'KeyE', 'KeyF', 'KeyQ', 'Digit1', 'Digit2',
]);

/** Keyboard, mouse and pointer lock, reduced to PlayerInput. */
export class InputManager {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  onLockChange: (locked: boolean) => void = () => {};
  onLockError: () => void = () => {};

  private readonly keys = new Set<string>();
  private readonly abort = new AbortController();
  private crouch = false;
  private interact = false;
  private use = false;
  private flashlight = false;
  private slot: number | null = null;

  constructor(private readonly element: HTMLElement) {
    const opts = { signal: this.abort.signal };
    window.addEventListener('keydown', this.keyDown, opts);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), opts);
    window.addEventListener('blur', () => this.releaseAll(), opts);
    document.addEventListener('mousemove', this.mouseMove, opts);
    document.addEventListener('mousedown', this.mouseDown, opts);
    document.addEventListener('wheel', () => {
      if (this.locked) this.slot = -1;
    }, { ...opts, passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) this.releaseAll();
      this.onLockChange(this.locked);
    }, opts);
    document.addEventListener('pointerlockerror', () => this.onLockError(), opts);
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  async lock(): Promise<void> {
    if (this.locked) return;
    try {
      await this.element.requestPointerLock();
    } catch {
      // Chrome refuses for about a second after Esc. The UI asks for another click.
      this.onLockError();
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /** Clear edges and stance for a new round. */
  reset(): void {
    this.releaseAll();
    this.crouch = false;
    this.yaw = 0;
    this.pitch = 0;
  }

  private releaseAll(): void {
    this.keys.clear();
    this.interact = this.use = this.flashlight = false;
    this.slot = null;
  }

  private keyDown = (e: KeyboardEvent): void => {
    if (!this.locked || !GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'KeyE') this.interact = true;
    else if (e.code === 'KeyF') this.flashlight = true;
    else if (e.code === 'KeyQ') this.use = true;
    else if (e.code === 'KeyC') this.crouch = !this.crouch;
    else if (e.code === 'Digit1') this.slot = 0;
    else if (e.code === 'Digit2') this.slot = 1;
  };

  private mouseMove = (e: MouseEvent): void => {
    if (!this.locked) return;
    // Some browsers emit a huge delta right after locking.
    const dx = Math.max(-250, Math.min(250, e.movementX));
    const dy = Math.max(-250, Math.min(250, e.movementY));
    this.yaw -= dx * 0.0021 * this.sensitivity;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0021 * this.sensitivity));
  };

  private mouseDown = (e: MouseEvent): void => {
    if (this.locked && e.button === 0) this.use = true;
  };

  /** Snapshot for one simulation step. Edges are consumed. */
  sample(activeSlot: number): PlayerInput {
    const k = this.keys;
    const axis = (pos: string[], neg: string[]) =>
      Number(pos.some((c) => k.has(c))) - Number(neg.some((c) => k.has(c)));
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    const moveY = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const moveX = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
    if (sprint && (moveX || moveY)) this.crouch = false;
    const out: PlayerInput = {
      moveX, moveY, sprint, crouch: this.crouch, yaw: this.yaw, pitch: this.pitch,
      interactPressed: this.interact, interactHeld: k.has('KeyE'), usePressed: this.use,
      flashlightPressed: this.flashlight, selectSlot: this.slot === -1 ? 1 - activeSlot : this.slot,
    };
    this.interact = this.use = this.flashlight = false;
    this.slot = null;
    return out;
  }

  dispose(): void {
    this.unlock();
    this.abort.abort();
  }
}
