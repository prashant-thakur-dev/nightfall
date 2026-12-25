import type { PuzzleView, Tile } from '../../../shared/src/puzzles';

const Pipe = ({ m }: { m: number }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    {m & 1 ? <path d="M20 20V0" /> : null}
    {m & 2 ? <path d="M20 20H40" /> : null}
    {m & 4 ? <path d="M20 20V40" /> : null}
    {m & 8 ? <path d="M20 20H0" /> : null}
  </svg>
);
const KEYS: Record<PuzzleView['kind'], string> = {
  circuit: 'W A S D move · E flip · Q leave', pipes: 'W A S D move · E turn · Q leave', keypad: '0–9 type · A delete · Q leave',
  memory: 'W A S D repeat · Q leave', captcha: 'W A S D move · E pick · Q leave', lock: '',
};

/** Draws whichever puzzle is open. All input goes through the keyboard, so the mouse can still look around. */
export function PuzzlePanel({ view, codes }: { view: PuzzleView; codes: string }) {
  const cls = (t: Tile, i: number) =>
    ['tile', t.on && 'on', i === view.cursor && 'cursor', t.pad !== undefined && `pad${t.pad}`, t.text === 'VERIFY' && 'verify',
      t.pad === undefined && t.pipe === undefined && t.text === undefined && view.kind === 'memory' && 'gap',
      view.kind === 'pipes' && t.pipe === undefined && 'socket'].filter(Boolean).join(' ');
  return (
    <div className={`puzzle ${view.kind}`} role="group" aria-label={view.title}>
      <h2>{view.title}</h2>
      <p>{view.help}</p>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${view.cols}, auto)` }}>
        {view.tiles.map((t, i) => <div key={i} className={cls(t, i)}>{t.pipe !== undefined ? <Pipe m={t.pipe} /> : t.text}</div>)}
      </div>
      {view.kind === 'keypad' && <p className="codes">{codes || 'No notes found yet. They are yellow, and on walls.'}</p>}
      {(view.kind === 'memory' || view.kind === 'captcha') && <p className="codes">Round {Math.min(view.step[0] + 1, view.step[1])} of {view.step[1]}</p>}
      <p className="keysline">{KEYS[view.kind]}</p>
    </div>
  );
}
