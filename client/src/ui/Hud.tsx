import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { ITEMS } from '../../../shared/src/config';
import type { Game } from '../game/Game';
import type { HudStore, Threat } from '../game/store';
import { PuzzlePanel } from './PuzzlePanel';

const THREAT: Record<Threat, string> = {
  calm: 'Quiet', near: 'Something is close', alert: 'It is investigating', searching: 'It is searching', hunted: 'RUN', stunned: 'Stunned. Get away',
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Hud({ store, game }: { store: HudStore; game: RefObject<Game | null> }) {
  const h = useSyncExternalStore(store.subscribe, store.get);
  const marker = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const danger = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const needle = useRef<HTMLElement>(null);
  const zone = useRef<HTMLElement>(null);

  useEffect(() => {
    const g = game.current;
    if (!g) return;
    g.overlay = { marker: marker.current!, markerLabel: label.current!, danger: danger.current!, map: map.current!, needle: needle.current!, zone: zone.current! };
    return () => {
      g.overlay = null;
    };
  }, [game]);

  return (
    <div className={`hud threat-${h.threat}`}>
      {h.hidden && <div className="slats" />}
      <div className="hurt" key={h.health} data-health={h.health} />
      <div ref={danger} className="danger"><i /></div>
      <div ref={marker} className="marker"><b /><span ref={label} /></div>
      {!h.hidden && <div className={h.prompt ? 'crosshair hot' : 'crosshair'} />}

      <section className="objective" aria-live="polite">
        <h2>{h.title}</h2>
        <p>{h.hint}</p>
        {h.side && <p className="side">{h.side}</p>}
        {h.codes && <p className="codes">Code notes: {h.codes}</p>}
        <div className="cells" aria-label={`${h.components} of 3 power cells`}>
          {[0, 1, 2].map((i) => <i key={i} className={i < h.components ? 'on' : ''} />)}
        </div>
      </section>

      <section className="clock">
        {h.seconds <= 300 && <strong className={h.seconds <= 60 ? 'late' : ''}>{clock(h.seconds)}</strong>}
        <span>{h.room}</span>
      </section>

      <canvas ref={map} className={`minimap${h.hasMap ? ' found' : ''}${h.bigMap ? ' big' : ''}`} aria-label="Facility map" />

      <section className="threat">
        <span className="eye" style={{ '--aware': h.awareness } as React.CSSProperties} />
        {THREAT[h.threat]}
      </section>

      <section className="vitals">
        <div className="health" aria-label={`Health ${h.health} of 3`}>
          {[0, 1, 2].map((i) => <i key={i} className={i < h.health ? 'on' : ''} />)}
        </div>
        <div className={h.exhausted ? 'stamina spent' : 'stamina'} aria-label={`Stamina ${h.stamina}%`}>
          <i style={{ width: `${h.stamina}%` }} />
        </div>
        <p>{h.exhausted ? 'Out of breath' : h.hidden ? (h.compromised ? 'It knows' : 'Hidden') : h.crouching ? 'Sneaking' : 'Stamina'}{!h.flashlight && !h.hidden && ' · Light off'}</p>
      </section>

      <section className="slots">
        {h.slots.map((s, i) => (
          <div key={i} className={i === h.activeSlot ? 'slot active' : 'slot'}>
            <kbd>{i + 1}</kbd>
            {s ? <><b>{ITEMS[s.item].icon}</b><em>×{s.count}</em></> : <b className="empty">–</b>}
          </div>
        ))}
        <p>{h.slots[h.activeSlot] ? `${ITEMS[h.slots[h.activeSlot]!.item].name} · click to use` : 'Empty hand'}</p>
      </section>

      {h.slurp !== null ? (
        <div className="prompt"><span>Slurping… sprint to cancel</span><div className="bar"><i style={{ width: `${h.slurp * 100}%` }} /></div></div>
      ) : h.prompt && (
        <div className={h.prompt.ready ? 'prompt' : 'prompt blocked'}>
          <span>{h.prompt.ready && <kbd>E</kbd>}{h.prompt.text}</span>
          {h.prompt.progress !== null && <div className="bar"><i style={{ width: `${h.prompt.progress * 100}%` }} /></div>}
        </div>
      )}

      {h.puzzle && h.puzzle.kind !== 'lock' && <PuzzlePanel view={h.puzzle} codes={h.codes} />}
      <div className={h.puzzle?.kind === 'lock' ? 'cage-lock on' : 'cage-lock'}>
        <h2>You are in a cage</h2>
        <p>Press <kbd>E</kbd> when the needle is in the green. Misses rattle the bars.</p>
        <div className="track"><b ref={zone} /><i ref={needle} /></div>
        <div className="pins">{[0, 1, 2].map((i) => <span key={i} className={h.puzzle && i < h.puzzle.step[0] ? 'on' : ''} />)}</div>
      </div>
      <div className={h.dark ? 'dark on' : 'dark'}>{h.dark && <p>{h.dark.line}{h.dark.lost && <small>{h.dark.lost}</small>}</p>}</div>

      <div className="toasts" role="status">
        {h.toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}><strong>{t.title}</strong>{t.text && <p>{t.text}</p>}</div>
        ))}
      </div>
      <div className="captions">{h.captions.map((c) => <p key={c.id}>[{c.text}]</p>)}</div>
    </div>
  );
}
