import { describe, expect, it } from 'vitest';
import { BOX_PUZZLES, Captcha, Keypad, Lock, Memory, createPuzzle, type Puzzle } from '../shared/src/puzzles';
import { createRng } from '../shared/src/rng';

const DT = 1 / 60;
/** Press only what the puzzle says a perfect player would. */
function solve(p: Puzzle): number {
  let presses = 0;
  p.open();
  for (let i = 0; i < 60 * 60 && !p.solved; i++) {
    p.update(DT);
    const key = i % 6 === 0 || p.kind === 'lock' ? p.hint() : null;
    if (!key) continue;
    presses++;
    expect(p.press(key), `${p.kind} ${key}`).not.toBe('bad');
  }
  return presses;
}

describe('puzzles', () => {
  it.each(BOX_PUZZLES)('%s: 200 random instances start unsolved and can be solved', (kind) => {
    for (let seed = 0; seed < 200; seed++) {
      const p = createPuzzle(kind, createRng(seed));
      const presses = solve(p);
      expect(p.solved, `${kind} seed ${seed}`).toBe(true);
      expect(presses).toBeGreaterThan(0);
    }
  });
  it('the cage lock opens after three good stops and a miss costs one', () => {
    const p = new Lock(createRng(3));
    while (!p.inZone) p.update(DT);
    expect(p.press('ok')).toBe('good');
    while (p.inZone) p.update(DT);
    expect(p.press('ok')).toBe('bad');
    expect(p.hits).toBe(0);
    solve(p);
    expect(p.solved).toBe(true);
  });
  it('a wrong code clears the entry, and deleting works', () => {
    const p = new Keypad(createRng(1));
    const bad = String((p.code[0] + 1) % 10) as '0';
    p.press(bad);
    p.press('left');
    p.press(bad);
    p.press(bad);
    expect(p.press(bad)).toBe('bad');
    expect(p.view().step[0]).toBe(0);
  });
  it('memory ignores keys during the demonstration and replays after a mistake', () => {
    const p = new Memory(createRng(5));
    p.open();
    expect(p.press('up')).toBe('none');
    while (!p.hint()) p.update(DT);
    const wrong = (['up', 'left', 'down', 'right'] as const).find((k) => k !== p.hint())!;
    expect(p.press(wrong)).toBe('bad');
    expect(p.hint()).toBeNull();
  });
  it('captcha rejects an empty answer', () => {
    const p = new Captcha(createRng(5));
    for (let i = 0; i < 3; i++) p.press('down');
    expect(p.press('ok')).toBe('bad');
  });
});
