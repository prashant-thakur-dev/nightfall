export interface Settings {
  sensitivity: number;
  master: number;
  music: number;
  effects: number;
  brightness: number;
  captions: boolean;
  reducedMotion: boolean;
  lowQuality: boolean;
  jumpScares: boolean;
}

export interface Records {
  bestTime: number | null;
  discoveries: string[];
}

const SETTINGS_KEY = 'nightfall.settings';
const RECORDS_KEY = 'nightfall.records';

const defaults = (): Settings => ({
  sensitivity: 1,
  master: 0.8,
  music: 0.6,
  effects: 0.9,
  brightness: 1,
  captions: true,
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  lowQuality: false,
  jumpScares: true,
});

function read(key: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: the game still works, it just forgets.
  }
}

const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

export function loadSettings(): Settings {
  const s = read(SETTINGS_KEY);
  const d = defaults();
  return {
    sensitivity: num(s.sensitivity, 0.2, 3, d.sensitivity),
    master: num(s.master, 0, 1, d.master),
    music: num(s.music, 0, 1, d.music),
    effects: num(s.effects, 0, 1, d.effects),
    brightness: num(s.brightness, 0.6, 2, d.brightness),
    captions: bool(s.captions, d.captions),
    reducedMotion: bool(s.reducedMotion, d.reducedMotion),
    lowQuality: bool(s.lowQuality, d.lowQuality),
    jumpScares: bool(s.jumpScares, d.jumpScares),
  };
}
export const saveSettings = (s: Settings): void => write(SETTINGS_KEY, s);

export function loadRecords(): Records {
  const r = read(RECORDS_KEY);
  return {
    bestTime: typeof r.bestTime === 'number' && r.bestTime > 0 ? r.bestTime : null,
    discoveries: Array.isArray(r.discoveries) ? r.discoveries.filter((d): d is string => typeof d === 'string') : [],
  };
}
export const saveRecords = (r: Records): void => write(RECORDS_KEY, r);
