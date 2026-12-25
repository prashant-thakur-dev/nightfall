import { useEffect, useRef, type ReactNode } from 'react';
import { PICKUP_INFO } from '../../../shared/src/config';
import { GAGS } from '../../../shared/src/map';
import type { PickupId } from '../../../shared/src/types';
import type { Records, Settings } from '../app/settings';
import type { RoundResult } from '../game/store';

type OpenPanel = (p: 'settings' | 'controls') => void;

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const LOG: { id: string; label: string }[] = [
  ...(Object.keys(PICKUP_INFO) as PickupId[]).map((id) => ({ id, label: `${PICKUP_INFO[id].icon} ${PICKUP_INFO[id].name}` })),
  ...GAGS.map((g) => ({ id: g.id, label: g.name[0].toUpperCase() + g.name.slice(1) })),
];

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <main className="screen panel" role="dialog" aria-label={title}>
      <h1>{title}</h1>
      {children}
      <button ref={close} className="primary" onClick={onClose}>Done</button>
    </main>
  );
}

export function Title({ records, onPlay, onPanel }: { records: Records; onPlay: () => void; onPanel: OpenPanel }) {
  return (
    <main className="screen title">
      <h1>NIGHTFALL<small>The Last Signal</small></h1>
      <p className="lede">Morrowgate Sublevel 7 called for help, then stopped. Go and find out why. Mind the duck.</p>
      <nav>
        <button className="primary" autoFocus onClick={onPlay}>Play solo</button>
        <button disabled title="Multiplayer is not built yet">Co-op <span>not built yet</span></button>
        <button onClick={() => onPanel('controls')}>Controls</button>
        <button onClick={() => onPanel('settings')}>Settings</button>
      </nav>
      <p className="record">
        {records.bestTime !== null ? `Best escape ${time(records.bestTime)}` : 'Nobody has escaped yet'}
        {' · '}{records.discoveries.length} of {LOG.length} oddities found
      </p>
    </main>
  );
}

export function Briefing({ onStart, onBack }: { onStart: () => void; onBack: () => void }) {
  return (
    <main className="screen briefing">
      <h1>Your job</h1>
      <ol>
        <li><b>Find 3 power cells.</b> They are locked in five beeping boxes. Each box is a different puzzle, and two hold something else.</li>
        <li><b>Restore the breaker,</b> then <b>send the signal.</b> Both are loud.</li>
        <li><b>Look around.</b> Yellow notes on the walls hold a code. A map fills in as you explore. Everything moves each round.</li>
        <li><b>Leave through the airlock.</b> You have 12 minutes. The clock appears for the last five.</li>
      </ol>
      <p>Kevin hunts by sight and sound. If he catches you, he drags you to a cage and keeps what you were holding. The third time, he keeps you. Break his line of sight, sneak, hide in a locker, or plunge him.</p>
      <p className="warning">Contains jump scares and sudden loud sounds. You can turn them off in Settings.</p>
      <Keys />
      <div className="row">
        <button className="primary" autoFocus onClick={onStart}>Enter the facility</button>
        <button onClick={onBack}>Back</button>
      </div>
    </main>
  );
}

function Keys() {
  const keys: [string, string][] = [
    ['W A S D', 'Move'], ['Mouse', 'Look'], ['Shift', 'Sprint (loud)'], ['C', 'Sneak (silent)'], ['E', 'Interact, hide'],
    ['F', 'Flashlight'], ['Click or Q', 'Use or attack'], ['1 to 5, wheel', 'Switch item'], ['M', 'Enlarge map'], ['Esc', 'Pause'],
  ];
  return <dl className="keys">{keys.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export function ControlsPanel({ onClose }: { onClose: () => void }) {
  return <Panel title="Controls" onClose={onClose}><Keys /></Panel>;
}

export function SettingsPanel({ value, onChange, onClose }: { value: Settings; onChange: (s: Settings) => void; onClose: () => void }) {
  const slider = (key: 'sensitivity' | 'master' | 'music' | 'effects' | 'brightness', label: string, min: number, max: number) => (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={0.05} value={value[key]} onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })} />
      <output>{Math.round(value[key] * 100)}%</output>
    </label>
  );
  const toggle = (key: 'captions' | 'reducedMotion' | 'lowQuality' | 'jumpScares', label: string, hint: string) => (
    <label className="toggle">
      <input type="checkbox" checked={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.checked })} />
      <span>{label}<small>{hint}</small></span>
    </label>
  );
  return (
    <Panel title="Settings" onClose={onClose}>
      {slider('sensitivity', 'Mouse sensitivity', 0.2, 3)}
      {slider('master', 'Master volume', 0, 1)}
      {slider('music', 'Music and ambience', 0, 1)}
      {slider('effects', 'Effects', 0, 1)}
      {slider('brightness', 'Brightness', 0.6, 2)}
      {toggle('jumpScares', 'Jump scares', 'Sudden faces, figures and loud stings. Kevin stays either way')}
      {toggle('captions', 'Sound captions', 'Describes important sounds and where they came from')}
      {toggle('reducedMotion', 'Reduced motion and flashing', 'No camera shake, head bob or flickering lights')}
      {toggle('lowQuality', 'Performance mode', 'Lower resolution, no shadows')}
      <p className="record">Voices from freesound.org (CC0): RaspberryTickle, mvVoiceActing, AdriMB86, DRFX, thetwiggydancer, Breviceps, nick121087, tomattka, claracarpintero.</p>
    </Panel>
  );
}

export function PauseMenu(p: { refused: boolean; onResume: () => void; onRestart: () => void; onQuit: () => void; onPanel: OpenPanel }) {
  return (
    <main className="screen pause">
      <h1>Paused</h1>
      <p>{p.refused ? 'Your browser has not handed over the mouse yet. Wait a second, then click Resume.' : 'It is paused too. Probably.'}</p>
      <nav>
        <button className="primary" autoFocus onClick={p.onResume}>Resume</button>
        <button onClick={() => p.onPanel('controls')}>Controls</button>
        <button onClick={() => p.onPanel('settings')}>Settings</button>
        <button onClick={p.onRestart}>Restart round</button>
        <button onClick={p.onQuit}>Quit to title</button>
      </nav>
    </main>
  );
}

function review({ outcome, stats }: RoundResult): string {
  if (outcome === 'timeout') return 'Lockdown complete. You are now classified as fixtures and fittings.';
  if (outcome === 'caught') {
    if (stats.ducksThrown === 0 && stats.discoveries.includes('duck')) return 'You died holding an unthrown duck. HR has questions.';
    if (stats.noodlesSlurped > 0) return 'Cause of death: lunch.';
    return 'Your badge has been deactivated. So have you.';
  }
  if (stats.puzzles === 5) return 'Five puzzles, one haunted basement. Big brain. Promotion denied.';
  if (stats.weaponHits >= 3) return 'Kevin has filed a formal complaint about you. HR is on his side.';
  if (stats.hits === 0 && stats.chases === 0) return 'It never knew you were there. Unsettlingly professional.';
  if (stats.ducksThrown >= 2) return 'You solved every problem with a duck. We are promoting the duck.';
  if (stats.noodlesSlurped > 0) return 'Escaped, and well fed. Expense claim denied.';
  if (stats.hits === 2) return 'Caged twice, left anyway. Task failed successfully.';
  return 'Signal sent. Please fill in Form 27-B, all 340 pages.';
}

export function ResultScreen({ result, records, onAgain, onQuit }: {
  result: RoundResult & { newBest: boolean }; records: Records; onAgain: () => void; onQuit: () => void;
}) {
  const { outcome, stats } = result;
  const heading = { escaped: 'You escaped', caught: 'It caught you', timeout: 'Lockdown' }[outcome];
  const rows: [string, string | number][] = [
    ['Time', time(result.time)], ['Power cells', `${stats.components} of 3`], ['Puzzles solved', `${stats.puzzles} of 5`], ['Times hunted', stats.chases],
    ['Times caught', stats.hits], ['Ducks deployed', stats.ducksThrown], ['Noodles slurped', stats.noodlesSlurped],
    ['Hits landed on it', stats.weaponHits], ['Lights fixed', stats.lightsFixed ? 'Yes' : 'No'],
  ];
  return (
    <main className={`screen result ${outcome}`}>
      <h1>{heading}</h1>
      <p className="review">{review(result)}</p>
      <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {outcome === 'escaped' && <p className="record">{result.newBest ? 'New best escape' : `Best escape ${time(records.bestTime ?? result.time)}`}</p>}
      <h2>Discovery log</h2>
      <ul className="log">
        {LOG.map(({ id, label }) => {
          const known = records.discoveries.includes(id);
          return <li key={id} className={stats.discoveries.includes(id) ? 'fresh' : known ? 'known' : ''}>{known ? label : '???'}</li>;
        })}
      </ul>
      <div className="row">
        <button className="primary" autoFocus onClick={onAgain}>Go again</button>
        <button onClick={onQuit}>Title</button>
      </div>
    </main>
  );
}
