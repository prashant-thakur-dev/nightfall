import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from '../game/Game';
import { HudStore, type RoundResult } from '../game/store';
import { Hud } from '../ui/Hud';
import { Briefing, ControlsPanel, PauseMenu, ResultScreen, SettingsPanel, Title } from '../ui/Screens';
import { loadRecords, loadSettings, saveRecords, saveSettings, type Settings } from './settings';

type Screen = 'title' | 'briefing' | 'playing' | 'result';
type Panel = 'settings' | 'controls' | null;

const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [store] = useState(() => new HudStore());
  const [screen, setScreen] = useState<Screen>('title');
  const [panel, setPanel] = useState<Panel>(null);
  const [paused, setPaused] = useState<'released' | 'refused' | null>(null);
  const [settings, setSettings] = useState(loadSettings);
  const [records, setRecords] = useState(loadRecords);
  const [result, setResult] = useState<(RoundResult & { newBest: boolean }) | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const initialSettings = useRef(settings);

  useEffect(() => {
    let instance: Game;
    try {
      instance = new Game(host.current!, initialSettings.current, store, {
        onPaused: setPaused,
        onRunning: () => {
          setPaused(null);
          setPanel(null);
        },
        onEnd: (r) => {
          const old = loadRecords();
          const newBest = r.outcome === 'escaped' && (old.bestTime === null || r.time < old.bestTime);
          const next = {
            bestTime: newBest ? r.time : old.bestTime,
            discoveries: [...new Set([...old.discoveries, ...r.stats.discoveries])],
          };
          saveRecords(next);
          setRecords(next);
          setResult({ ...r, newBest });
          setPaused(null);
          setScreen('result');
        },
      });
    } catch (e) {
      console.error(e);
      setFailure('This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.');
      return;
    }
    game.current = instance;
    if (import.meta.env.DEV) {
      void import('../game/devHooks').then((m) => {
        // StrictMode mounts twice in development: only hook the instance that survived.
        if (game.current === instance) m.install(instance);
      });
    }
    return () => {
      game.current = null;
      instance.dispose();
    };
  }, [store]);

  const play = useCallback(() => {
    setPaused(null);
    setResult(null);
    setScreen('playing');
    game.current?.start(newSeed());
  }, []);

  const quit = useCallback(() => {
    game.current?.abandon();
    setPaused(null);
    setPanel(null);
    setScreen('title');
  }, []);

  const change = useCallback((s: Settings) => {
    setSettings(s);
    saveSettings(s);
    game.current?.applySettings(s);
  }, []);

  if (failure) {
    return (
      <main className="screen fatal">
        <h1>No signal</h1>
        <p>{failure}</p>
      </main>
    );
  }

  return (
    <>
      <div ref={host} className="viewport" />
      <div className={settings.reducedMotion ? 'vignette' : 'vignette grain'} />
      {screen === 'playing' && <Hud store={store} game={game} />}
      {panel === null && (
        <>
          {screen === 'title' && (
            <Title records={records} onPlay={() => setScreen('briefing')} onPanel={setPanel} />
          )}
          {screen === 'briefing' && <Briefing onStart={play} onBack={() => setScreen('title')} />}
          {screen === 'playing' && paused && (
            <PauseMenu refused={paused === 'refused'} onResume={() => game.current?.resume()} onRestart={play} onQuit={quit} onPanel={setPanel} />
          )}
          {screen === 'result' && result && (
            <ResultScreen result={result} records={records} onAgain={play} onQuit={quit} />
          )}
        </>
      )}
      {panel === 'settings' && <SettingsPanel value={settings} onChange={change} onClose={() => setPanel(null)} />}
      {panel === 'controls' && <ControlsPanel onClose={() => setPanel(null)} />}
    </>
  );
}
