/**
 * Real-browser test in installed Chrome. Scenarios run one at a time to keep the machine responsive.
 *   npm run e2e            every scenario
 *   npm run e2e -- round   one scenario
 * Needs `npm run dev`; `prod` also needs `npm run build && npm run preview`, and `demo` needs `npm run demo`.
 */
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const DEV = process.env.DEV_URL ?? 'http://localhost:5173';
const PROD = process.env.PROD_URL ?? 'http://localhost:4173';
os.setPriority(os.constants.priority.PRIORITY_LOW);
mkdirSync('artifacts', { recursive: true });

const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const sim = (page, fn, arg) => page.evaluate(`(${fn})(window.__nightfall.game, ${JSON.stringify(arg) ?? 'undefined'})`);
const shot = (page, name) => page.screenshot({ path: `artifacts/${name}.png` });

async function enter(page, url = DEV) {
  await page.goto(url);
  if (url === DEV) await page.waitForFunction(() => window.__nightfall);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.getByRole('button', { name: 'Enter the facility' }).click();
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
}
/** Count recordings the browser really decodes, from files or embedded data. */
const countVoices = (page) => page.addInitScript(() => {
  window.voices = 0;
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (...a) {
    const b = await decode.apply(this, a);
    window.voices++;
    return b;
  };
});
/** Keep the creature out of tests that are not about it. */
const calm = (page) => sim(page, (g) => { g.sim.monster.update = () => {}; g.sim.monster.pos = { x: 47, z: 3 }; });
/** Put the player somewhere, facing a point. */
const place = (page, from, at) => sim(page, (g, a) => {
  const p = g.sim.player.pos;
  p.x = a.from.x; p.z = a.from.z;
  const d = Math.hypot(a.at.x - p.x, a.at.z - p.z);
  g.input.yaw = Math.atan2(-(a.at.x - p.x), -(a.at.z - p.z));
  g.input.pitch = Math.atan2((a.at.y ?? 1.6) - 1.62, d);
}, { from, at });

/** Move one pickup of a kind to a known place; push anything already there down the corridor. */
const bring = (page, item, to) => sim(page, (g, a) => {
  const p = g.sim.pickups.find((i) => i.item === a.item && !i.taken);
  for (const o of g.sim.pickups) if (o !== p && !o.taken && Math.hypot(o.x - a.to.x, o.z - a.to.z) < 1.2) { o.x = 3; o.z = 13; g.items.get(o.id).position.set(3, o.y, 13); }
  Object.assign(p, a.to, { taken: false, locked: false });
  const m = g.items.get(p.id);
  m.visible = true;
  m.position.set(a.to.x, a.to.y, a.to.z);
}, { item, to });
const CRATE = { x: 29, y: 1.1, z: 31 };

const scenarios = {
  /** Weapons, fuse quest and map with real input. */
  async tools(page) {
    await enter(page);
    await sim(page, (g) => { const m = g.sim.monster; m.realUpdate = m.update.bind(m); });
    await calm(page);
    for (const item of ['map', 'fuse', 'plunger', 'bat', 'stapler']) {
      await bring(page, item, CRATE);
      await place(page, { x: 27.4, z: 31 }, { x: 29, y: 1.25, z: 31 });
      await page.waitForTimeout(200);
      if (item === 'plunger') await shot(page, 'tool-pickup');
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(250);
    }
    const got = await sim(page, (g) => ({ map: g.sim.hasMap, fuse: g.sim.hasFuse, slots: g.sim.inventory.slots.filter(Boolean).map((x) => x.item) }));
    assert(got.map && got.fuse && got.slots.join() === 'plunger,bat,stapler', `pickups: ${JSON.stringify(got)}`);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(300);
    await shot(page, 'tool-map-big');
    await page.keyboard.press('KeyM');

    await place(page, { x: 37, z: 7 }, { x: 47, y: 1.4, z: 9 });
    await page.waitForTimeout(400);
    await shot(page, 'light-1-before');
    await place(page, { x: 46.2, z: 9 }, { x: 47.65, y: 1.4, z: 9 });
    await page.getByText('Fit the fuse').waitFor({ timeout: 3000 });
    await shot(page, 'light-2-fusebox');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(200);
    await place(page, { x: 37, z: 7 }, { x: 47, y: 1.4, z: 9 });
    await page.waitForTimeout(3500);
    assert(await sim(page, (g) => g.sim.lightsOn), 'fuse turns the lights on');
    await shot(page, 'light-3-after');
    await place(page, { x: 29, z: 22.5 }, { x: 18, z: 17 });
    await page.waitForTimeout(300);
    await shot(page, 'light-4-hall-after');

    for (const [i, item] of ['plunger', 'bat', 'stapler'].entries()) {
      await place(page, { x: 14, z: 27 }, { x: 20, z: 27 });
      await sim(page, (g, gap) => {
        const m = g.sim.monster;
        m.pos = { x: 14 + gap, z: 27 }; m.yaw = Math.PI / 2; m.state = 'CHASE'; m.stateTime = 0; m.immune = 0; m.stunned = 0;
      }, item === 'stapler' ? 5 : 2.1);
      await page.keyboard.press(`Digit${i + 1}`);
      await page.waitForTimeout(250);
      await shot(page, `weapon-${item}-1-held`);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(130);
      await shot(page, `weapon-${item}-2-swing`);
      await page.waitForTimeout(500);
      assert(await sim(page, (g) => g.sim.monster.stunned > 0), `${item} stuns`);
      await shot(page, `weapon-${item}-3-stunned`);
      await sim(page, (g) => { g.sim.monster.plungered = false; });
    }
  },

  /** Every locked box, solved with real key presses. */
  async puzzles(page) {
    await enter(page);
    await calm(page);
    await sim(page, (g) => { g.settings.jumpScares = false; });
    const boxes = await sim(page, (g) => g.sim.lockBoxes.map((b) => ({ id: b.id, kind: b.puzzle.kind })));
    const names = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', ok: 'KeyE' };
    for (const { id, kind } of boxes) {
      const view = await sim(page, (g, n) => {
        const b = g.sim.lockBoxes[n];
        const yaw = g.lockBoxes[n].root.rotation.y;
        return { from: { x: b.x + Math.sin(yaw) * 1.45, z: b.z + Math.cos(yaw) * 1.45 }, at: { x: b.x, y: b.y + 0.25, z: b.z } };
      }, id);
      await place(page, view.from, view.at);
      await page.getByText('Crack the locked box').waitFor({ timeout: 3000 });
      await shot(page, `box-${kind}-1`);
      await page.keyboard.press('KeyE');
      await page.locator('.puzzle').waitFor({ timeout: 3000 });
      await page.waitForTimeout(kind === 'memory' ? 1350 : 200);
      await shot(page, `box-${kind}-2`);
      for (let i = 0; i < 400; i++) {
        const key = await sim(page, (g) => (g.sim.puzzle ? g.sim.puzzle.hint() : 'done'));
        if (key === 'done') break;
        if (key) await page.keyboard.press(names[key] ?? `Digit${key}`);
        await page.waitForTimeout(key ? 50 : 100);
      }
      assert(await sim(page, (g, n) => g.sim.lockBoxes[n].puzzle.solved, id), `${kind} can be solved with the keyboard`);
      await page.waitForTimeout(700);
      await shot(page, `box-${kind}-3`);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(150);
    }
    const got = await sim(page, (g) => ({ cells: g.sim.stats.components, fuse: g.sim.hasFuse, phase: g.sim.phase }));
    assert(got.cells === 3 && got.fuse && got.phase === 'BREAKER', `rewards collected: ${JSON.stringify(got)}`);
    const note = await sim(page, (g) => g.sim.notes[0]);
    await place(page, { x: note.x + note.nx * 1.3, z: note.z + note.nz * 1.3 }, note);
    await page.waitForTimeout(300);
    await shot(page, 'note');
    await page.keyboard.press('KeyE');
    for (let i = 0; i < 4; i++) {
      const p = await sim(page, (g, n) => g.sim.posters[n], i);
      await place(page, { x: p.x + p.nx * 1.5, z: p.z + p.nz * 1.5 }, p);
      await page.waitForTimeout(250);
      await shot(page, `meme-${i + 1}`);
    }
  },

  /** Caught: face, darkness, cage, lock, out. */
  async cage(page) {
    await enter(page);
    await sim(page, (g) => {
      g.settings.jumpScares = false;
      g.sim.inventory.add('bat');
      g.sim.player.pos.x = 17; g.sim.player.pos.z = 27;
      g.input.yaw = -Math.PI / 2;
      g.sim.monster.pos = { x: 21, z: 27 }; g.sim.monster.yaw = Math.PI / 2; g.sim.monster.state = 'CHASE';
    });
    await page.waitForFunction(() => window.__nightfall.game.sim.taken !== null, null, { timeout: 8000 });
    const t0 = Date.now();
    await page.waitForTimeout(450);
    await shot(page, 'taken-1-face');
    await page.waitForTimeout(1900);
    await shot(page, 'taken-2-dark');
    await page.waitForFunction(() => window.__nightfall.game.sim.player.cage !== null, null, { timeout: 8000 });
    console.log('   caught to cage', ((Date.now() - t0) / 1000).toFixed(1), 's');
    await page.waitForTimeout(1000);
    await shot(page, 'taken-3-cage');
    await page.waitForTimeout(2600);
    await shot(page, 'taken-4-alone');
    for (let i = 0; i < 600; i++) {
      const key = await sim(page, (g) => (g.sim.puzzle ? g.sim.puzzle.hint() : 'done'));
      if (key === 'done') break;
      if (key) await page.keyboard.press('KeyE');
      await page.waitForTimeout(15);
    }
    const out = await sim(page, (g) => ({ cage: g.sim.player.cage, health: g.sim.player.health, held: g.sim.inventory.held }));
    assert(out.cage === null && out.health === 2 && out.held === null, `out of the cage, one life and the bat lost: ${JSON.stringify(out)}`);
    await page.waitForTimeout(700);
    await shot(page, 'taken-5-out');

  },

  /** Each scare, and what sets off the big one. */
  async scares(page) {
    await enter(page);
    await calm(page);
    await sim(page, (g) => { g.settings.jumpScares = true; g.scares.smallIn = g.scares.jumpIn = 999; });
    for (const [kind, wait] of [['watcher', 350], ['runner', 330], ['lights', 500], ['behind', 300], ['whisper', 300], ['locker', 300]]) {
      await place(page, { x: 8, z: 27 }, { x: 40, z: 27 });
      if (kind === 'locker') await place(page, { x: 24, z: 20 }, { x: 18, z: 17 });
      assert(await sim(page, (g, k) => g.scares.trigger(k, g.scareView()), kind), `${kind} plays`);
      await page.waitForTimeout(wait);
      await shot(page, `scare-${kind}`);
      await sim(page, (g) => g.scares.vanish());
      await page.waitForTimeout(200);
    }
    // The big one fires on its own when the player turns slowly to look sideways.
    await place(page, { x: 24, z: 20 }, { x: 24, z: 10 });
    await page.waitForTimeout(300);
    await sim(page, (g) => { g.scares.log.length = 0; g.scares.look = g.input.yaw; g.scares.smallIn = 999; g.scares.jumpIn = 0; });
    await page.waitForTimeout(700);
    assert(!(await sim(page, (g) => g.scares.log.includes('jump'))), 'no jump scare while looking straight ahead');
    let fired = false;
    for (let i = 0; i < 60 && !fired; i++) {
      await sim(page, (g) => { g.input.yaw += 0.03; });
      await page.waitForTimeout(40);
      fired = await sim(page, (g) => g.scares.log.includes('jump'));
    }
    assert(fired, 'turning to look sideways sets off the jump scare');
    await page.waitForTimeout(150);
    await shot(page, 'scare-jump');
    await page.waitForTimeout(1800);
    assert(!(await sim(page, (g) => g.scares.host.doll.root.visible)) && (await sim(page, (g) => g.sim.player.health)) === 3, 'the scare leaves no trace and does no damage');
  },

  /** She can be inside the locker too, without any warning. */
  async hide(page) {
    await enter(page);
    await calm(page);
    const climbIn = async () => {
      await place(page, { x: 18, z: 18.2 }, { x: 18, y: 1.3, z: 17 });
      await sim(page, (g) => {
        const l = g.sim.player;
        g.settings.captions = true;
        // The nearest locker, through the real rules
        g.sim.enterLocker(0);
        return l.locker;
      });
    };
    const inside = () => sim(page, (g) => ({ locker: g.sim.player.locker, health: g.sim.player.health, compromised: g.sim.player.compromised, face: g.scares.inFace, plan: g.scares.lockerIn, log: [...g.scares.log] }));
    const leave = async () => { await sim(page, (g) => g.sim.leaveLocker()); await page.waitForTimeout(150); };
    await sim(page, (g) => { g.settings.jumpScares = true; g.scares.smallIn = g.scares.jumpIn = 999; g.scares.safeHides = 2; g.scares.log.length = 0; });
    await climbIn();
    await page.waitForTimeout(400);
    let s = await inside();
    assert(s.plan > 1 && s.plan < 9 && !s.face && !s.log.length, `she waits in silence (${JSON.stringify(s)})`);
    await shot(page, 'hide-before');
    // The Stalker right outside does not stop it, and the player does not have to move.
    await sim(page, (g) => { g.sim.monster.pos = { x: g.sim.player.pos.x + 3, z: g.sim.player.pos.z + 2 }; });
    await page.waitForFunction(() => window.__nightfall.game.scares.inFace, null, { timeout: 12000 });
    await page.waitForTimeout(350);
    await shot(page, 'hide-jump');
    await page.waitForTimeout(1500);
    s = await inside();
    assert(!s.face && s.locker !== null && s.health === 3 && !s.compromised && s.log.join() === 'hide', `still hidden and unhurt (${JSON.stringify(s)})`);
    await shot(page, 'hide-after');
    await leave();
    await climbIn();
    await page.waitForTimeout(200);
    assert((await inside()).plan === Infinity, 'never twice in a row');
    await leave();
    // Leaving early cancels it; switched off means off.
    await sim(page, (g) => { g.scares.safeHides = 2; g.scares.sinceLocker = 99; });
    await climbIn();
    await page.waitForTimeout(200);
    assert((await inside()).plan < 10, 'planned again');
    await leave();
    assert((await inside()).plan === Infinity, 'leaving cancels it');
    await sim(page, (g) => { g.settings.jumpScares = false; g.scares.safeHides = 2; g.scares.sinceLocker = 99; });
    await climbIn();
    await sim(page, (g) => { g.scares.lockerIn = 0; });
    await page.waitForTimeout(500);
    assert(!(await inside()).face, 'Settings switch turns it off');
  },

  /** Render every cue offline and measure it: nothing silent, clipped or wildly unbalanced. */
  async sound(page) {
    await page.goto(DEV);
    const rows = await page.evaluate(async () => {
      const { AudioManager } = await import('/src/game/audio/AudioManager.ts');
      const set = { master: 0.8, music: 0.6, effects: 0.9 };
      const at = { x: 0, z: -3 };
      const cues = {
        footstep: (a) => a.footstep(0.5), sprint: (a) => a.footstep(1), monsterStep: (a) => a.monsterStep(at, 0.7), stealthStep: (a) => a.monsterStep(at, 0.4, true), growl: (a) => a.growl(at, false),
        screech: (a) => a.growl(at, true), confused: (a) => a.confused(at), lunge: (a) => a.lunge(at), hit: (a) => a.hit(), squeak: (a) => a.squeak(at),
        slurp: (a) => a.slurp(), pickup: (a) => a.pickup('item'), denied: (a) => a.denied(), click: (a) => a.click(), vending: (a) => a.clank(at), locker: (a) => a.locker(),
        breaker: (a) => a.breaker(), lightsOn: (a) => a.lightsOn(), signal: (a) => a.signal(), exitOpen: (a) => a.exitOpen(), warning: (a) => a.warning(),
        bat: (a) => a.batHit(at), plunger: (a) => a.plungerHit(at), staple: (a) => a.staple(), win: (a) => a.end(true), lose: (a) => a.end(false), stinger: (a) => a.stinger(), lockerScream: (a) => a.lockerScream(), whisper: (a) => a.whisper(at), runUp: (a) => a.runUp({ x: 0, z: 0 }, 0),
        scurry: (a) => a.scurry(at, { x: 4, z: -3 }), powerDip: (a) => a.powerDip(), dragged: (a) => a.dragged(), rattle: (a) => a.rattle(), cageOpen: (a) => a.cageOpen(),
        pad: (a) => a.pad(1), tick: (a) => a.tick(), clunk: (a) => a.clunk(), wrong: (a) => a.wrong(), step: (a) => a.step(), boxOpen: (a) => a.boxOpen(at), boxBeep: (a) => a.boxBeep(at), boom: (a) => a.boom(),
        'song-rosie': (a) => a.play('song-rosie', { gain: 0.5, at, wet: 0.75 }), 'song-ghost': (a) => a.play('song-ghost', { gain: 0.5, at, wet: 0.75 }),
        giggle: (a) => a.play('giggle', { gain: 0.5, at }), laugh: (a) => a.play('laugh', { gain: 0.5, at }), 'girl-ghost': (a) => a.play('girl-ghost', { gain: 0.45, at }), 'whisper-child': (a) => a.play('whisper-child', { gain: 0.45, at }),
        ...Object.fromEntries(['scream-jump', 'scream-woman', 'scream-raw', 'scream-girl'].map((n) => [n, (a) => { a.lastPick = {}; a.pick = () => n; a.stinger(); }])), ambience: null,
      };
      const out = [];
      for (const [name, play] of Object.entries(cues)) {
        const ctx = new OfflineAudioContext(2, 24000 * 3, 24000);
        const a = new AudioManager(set);
        a.attach(ctx, play === null);
        if (/^(song|scream|giggle|laugh|whisper-|girl|locker[S])/.test(name)) await a.loadSamples();
        play?.(a);
        const buf = await ctx.startRendering();
        const d = buf.getChannelData(0);
        let peak = 0;
        let loud = 0;
        for (let i = 0; i < d.length; i += 2400) {
          let sum = 0;
          for (let k = i; k < i + 2400; k++) { peak = Math.max(peak, Math.abs(d[k])); sum += d[k] * d[k]; }
          loud = Math.max(loud, Math.sqrt(sum / 2400));
        }
        out.push({ name, peak, db: 20 * Math.log10(loud || 1e-9) });
      }
      return out;
    });
    console.log(rows.map((x) => `   ${x.name.padEnd(12)} peak ${x.peak.toFixed(2)}  loudest ${x.db.toFixed(0)} dB`).join('\n'));
    for (const x of rows) assert(Number.isFinite(x.peak) && x.peak < 1 && x.db > -45, `sound ${x.name} is silent or clips: ${JSON.stringify(x)}`);
  },


  /** Every control, with real key and mouse events. */
  async controls(page) {
    await page.goto(DEV);
    await page.waitForTimeout(1200);
    await shot(page, '01-title');
    await page.getByRole('button', { name: 'Controls' }).click();
    await shot(page, '02-controls');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel(/Mouse sensitivity/).fill('1.5');
    await shot(page, '03-settings');
    await page.keyboard.press('Escape');
    assert(await page.evaluate(() => JSON.parse(localStorage.getItem('nightfall.settings')).sensitivity === 1.5), 'settings persist');
    assert(await page.getByRole('button', { name: /Co-op/ }).isDisabled(), 'co-op must be disabled');
    await page.getByRole('button', { name: 'Play solo' }).click();
    await shot(page, '04-briefing');
    await page.getByRole('button', { name: 'Enter the facility' }).click();
    await page.waitForFunction(() => document.pointerLockElement !== null);
    await calm(page);
    await page.waitForTimeout(600);
    await shot(page, '05-spawn');

    const pos = () => sim(page, (g) => ({ ...g.sim.player.pos }));
    const a = await pos();
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyW');
    const b = await pos();
    assert(b.z < a.z - 0.7, 'W moves forward');
    for (const [key, axis, sign] of [['KeyS', 'z', 1], ['KeyA', 'x', -1], ['KeyD', 'x', 1]]) {
      const from = await pos();
      await page.keyboard.down(key);
      await page.waitForTimeout(350);
      await page.keyboard.up(key);
      const to = await pos();
      assert((to[axis] - from[axis]) * sign > 0.4, `${key} moves the player`);
    }
    const yaw = await sim(page, (g) => g.sim.player.yaw);
    await page.mouse.move(700, 400);
    await page.mouse.move(820, 400, { steps: 4 });
    await page.waitForTimeout(100);
    assert((await sim(page, (g) => g.sim.player.yaw)) !== yaw, 'mouse turns the view');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(150);
    assert(!(await sim(page, (g) => g.sim.player.flashlight)), 'F turns the flashlight off');
    await page.keyboard.press('KeyF');
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(150);
    assert(await sim(page, (g) => g.sim.player.crouching), 'C sneaks');
    await page.keyboard.press('KeyC');

    // First discovery: the duck on the vestibule crate.
    await bring(page, 'duck', CRATE);
    await place(page, { x: 27.4, z: 31 }, { x: 29, y: 1.2, z: 31 });
    await page.getByText('Take Cursed Rubber Duck').waitFor({ timeout: 3000 });
    await shot(page, '06-duck-prompt');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    await shot(page, '07-duck-held');
    await place(page, { x: 24, z: 32 }, { x: 24, y: 1.6, z: 26 });
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(2600);
    await shot(page, '08-duck-thrown');
    const duck = await sim(page, (g) => ({ squeaks: g.sim.ducks[0]?.squeaks, held: g.sim.inventory.held }));
    assert(duck.squeaks >= 2 && duck.held === null, `duck squeaks and is used up: ${JSON.stringify(duck)}`);

    // Noodles
    await bring(page, 'noodles', { x: 3.3, y: 0.95, z: 23.45 });
    await place(page, { x: 3.3, z: 21.6 }, { x: 3.3, y: 1.1, z: 23.45 });
    await page.getByText('Take Emergency Noodles').waitFor({ timeout: 3000 });
    await page.keyboard.press('KeyE');
    await sim(page, (g) => { g.sim.player.stamina = 20; });
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(1000);
    await shot(page, '09-slurp');
    await page.waitForTimeout(1900);
    assert(await sim(page, (g) => g.sim.stats.noodlesSlurped === 1 && g.sim.player.stamina > 60), 'noodles restore stamina');

    // Vending machine pays out on the third kick
    await place(page, { x: 3, z: 18.6 }, { x: 3, y: 1.3, z: 16.8 });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(350);
    }
    await shot(page, '10-vending');
    assert(await sim(page, (g) => g.sim.inventory.held?.item === 'noodles'), 'vending machine gives noodles');

    // Locker
    await place(page, { x: 17, z: 18.4 }, { x: 17, y: 1.3, z: 16.8 });
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(500);
    await shot(page, '11-locker');
    assert((await sim(page, (g) => g.sim.player.locker)) !== null, 'E hides in a locker');
    await page.keyboard.press('KeyE');

    // Pause freezes the clock; resume continues it.
    await page.evaluate(() => document.exitPointerLock());
    await page.getByRole('heading', { name: 'Paused' }).waitFor();
    const t = await sim(page, (g) => g.sim.time);
    await page.waitForTimeout(700);
    assert((await sim(page, (g) => g.sim.time)) === t, 'pause stops time');
    await shot(page, '12-pause');
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.waitForFunction(() => document.pointerLockElement !== null);
    await page.waitForTimeout(400);
    assert((await sim(page, (g) => g.sim.time)) > t, 'resume restarts time');
  },

  /** Views of each room and of the creature, for a human to look at. */
  async gallery(page) {
    await enter(page);
    await calm(page);
    const views = {
      storage: [{ x: 11, z: 9 }, { x: 4, z: 3 }], lab: [{ x: 29, z: 9 }, { x: 18, z: 3 }],
      power: [{ x: 45, z: 9 }, { x: 34.4, y: 1.3, z: 5 }], break: [{ x: 12, z: 22 }, { x: 3, z: 17 }],
      hall: [{ x: 29, z: 22.5 }, { x: 18, z: 17 }], signal: [{ x: 41, z: 18 }, { x: 47, y: 1.2, z: 21 }],
      corridor: [{ x: 6, z: 13 }, { x: 40, z: 13 }], exit: [{ x: 41, z: 27 }, { x: 43, y: 1.7, z: 29 }],
    };
    for (const [name, [from, at]] of Object.entries(views)) {
      await place(page, from, at);
      await page.waitForTimeout(350);
      await shot(page, `room-${name}`);
    }
    await sim(page, (g) => { g.sim.powered = true; g.sim.phase = 'SIGNAL'; });
    await place(page, ...views.signal);
    await page.waitForTimeout(1500);
    await shot(page, 'room-signal-powered');
    // The Stalker, front and side: standing, walking, running, reaching, stunned.
    const pose = (x, yaw, state, speed, more = {}) => sim(page, (g, a) => {
      Object.assign(g.sim.monster, { pos: { x: a.x, z: 13 }, yaw: a.yaw, state: a.state, speed: a.speed, windup: 0, stunned: 0, plungered: false, ...a.more });
    }, { x, yaw, state, speed, more });
    const front = Math.PI / 2;
    await place(page, { x: 14, z: 13 }, { x: 20, y: 1.45, z: 13 });
    for (const [name, ...p] of [['idle', 17.2, front, 'PATROL', 0], ['walk', 17.4, front - 0.9, 'PATROL', 1.7], ['run', 17.4, front - 0.9, 'CHASE', 4.4],
      ['attack', 16.6, front - 0.3, 'CHASE', 0, { windup: 0.3 }], ['stunned', 17, front, 'CHASE', 0, { stunned: 3, plungered: true }]]) {
      await pose(...p);
      await page.waitForTimeout(1100);
      await shot(page, `stalker-${name}`);
    }
  },

  /** The bot plays whole rounds in the real client; then checks results, restart and leaks. */
  async round(page) {
    await enter(page);
    const seen = [];
    let baseline = null;
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.__nightfall.autopilot(true, 24));
      if (i === 1) {
        await page.waitForTimeout(1500);
        await shot(page, 'round-midgame');
      }
      await page.getByRole('button', { name: 'Go again' }).waitFor({ timeout: 58000 });
      seen.push(await page.locator('h1').innerText());
      if (i < 2) await shot(page, `round-result-${i + 1}`);
      await page.waitForTimeout(1300);
      // Back to normal speed first: at 24x the opening two seconds last 80 ms and can be missed.
      await page.evaluate(() => window.__nightfall.autopilot(false));
      await page.getByRole('button', { name: 'Go again' }).click();
      await page.waitForFunction(() => window.__nightfall.game.sim.time < 2 && document.pointerLockElement !== null);
      const fresh = await sim(page, (g) => ({ c: g.sim.stats.components, h: g.sim.player.health, d: g.sim.ducks.length, p: g.sim.powered || g.sim.lightsOn || g.sim.hasMap || g.sim.hasFuse, slots: g.sim.inventory.slots }));
      assert(fresh.h === 3 && !fresh.p && fresh.c === 0 && fresh.d === 0, `restart is clean: ${JSON.stringify(fresh)}`);
    }
    // Layouts differ in size, so leaks are judged on one seed: draw it whole, reload a dozen others, draw it again.
    const weigh = () => sim(page, (g) => {
      g.load(99);
      g.scene.traverse((o) => { o.frustumCulled = false; o.visible = true; });
      g.renderer.render(g.scene, g.camera);
      return g.memory;
    });
    baseline = await weigh();
    for (let s = 0; s < 12; s++) {
      await sim(page, (g, seed) => { g.load(seed); g.renderer.render(g.scene, g.camera); }, s);
      await page.waitForTimeout(60);
    }
    const mem = await weigh();
    assert(mem.geometries <= baseline.geometries && mem.textures <= baseline.textures, `leak: ${JSON.stringify({ baseline, mem })}`);
    console.log('   outcomes:', seen.join(', '), 'memory', JSON.stringify(baseline));
    assert(seen.includes('You escaped'), 'the bot should escape at least once in 3 rounds');
  },

  /** Loss by capture with the real creature, and frame rate. */
  async caught(page) {
    await enter(page);
    await sim(page, (g) => {
      g.sim.player.health = 1;
      g.sim.player.pos.x = 17; g.sim.player.pos.z = 27;
      g.input.yaw = -Math.PI / 2;
      g.sim.monster.pos = { x: 25, z: 27 }; g.sim.monster.yaw = Math.PI / 2;
      g.sim.monster.pause = 5;
    });
    const fps = await page.evaluate(() => new Promise((done) => {
      let n = 0;
      const t0 = performance.now();
      const tick = () => (++n, performance.now() - t0 > 1500 ? done(Math.round(n / 1.5)) : requestAnimationFrame(tick));
      tick();
    }));
    console.log('   fps', fps, await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const x = gl.getExtension('WEBGL_debug_renderer_info');
      return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown GPU';
    }));
    await page.waitForFunction(() => window.__nightfall.game.sim.outcome === 'caught', null, { timeout: 15000 });
    await page.waitForTimeout(600);
    await shot(page, 'caught-face');
    await page.getByRole('heading', { name: 'It caught you' }).waitFor({ timeout: 5000 });
    await shot(page, 'caught-result');
  },

  /** The double-click demo file, opened from disk with no server. */
  async demo(page) {
    await countVoices(page);
    await enter(page, pathToFileURL('NIGHTFALL-demo.html').href);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW');
    await shot(page, 'demo');
    await page.waitForFunction(() => window.voices === 10, null, { timeout: 15000 });
    assert(await page.getByText('Find 3 power cells').isVisible(), 'HUD is visible');
  },

  /** The production bundle boots, plays and ships no test hooks. */
  async prod(page) {
    await countVoices(page);
    await enter(page, PROD);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyW');
    await shot(page, 'prod');
    await page.waitForFunction(() => window.voices === 10, null, { timeout: 15000 });
    assert((await page.evaluate(() => typeof window.__nightfall)) === 'undefined', 'no test hooks in production');
    assert(await page.getByText('Find 3 power cells').isVisible(), 'HUD is visible');
  },
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(scenarios);
const run = async (name) => {
  const errors = [];
  const browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADED !== '1', args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await scenarios[name](page);
    // GPU driver chatter about readPixels comes from taking screenshots, not from the game.
    const real = errors.filter((e) => !e.includes('GPU stall due to ReadPixels'));
    assert(real.length === 0, `console: ${[...new Set(real)].slice(0, 4).join(' | ')}`);
    return `PASS ${name}`;
  } catch (e) {
    await shot(page, `FAIL-${name}`).catch(() => {});
    return `FAIL ${name}: ${e.message}\n     console: ${[...new Set(errors)].slice(0, 4).join(' | ')}`;
  } finally {
    await browser.close();
  }
};
// One browser at a time, below normal priority, so the machine stays usable.
const results = [];
const queue = [...names];
for (const n of queue) {
  results.push(await run(n));
  console.log(results.at(-1));
}
process.exit(results.every((r) => r.startsWith('PASS')) ? 0 : 1);
