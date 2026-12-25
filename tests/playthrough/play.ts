import { expect } from 'vitest';
import { Bot } from '../../shared/src/bot';
import { RoundSim } from '../../shared/src/round';

/** Full rounds through real player input. The bot is timid and naive, so some losses are expected. */
export function playSeeds(from: number, to: number): void {
  const dt = 1 / 30;
  const tally: Record<string, number> = { escaped: 0, caught: 0, timeout: 0 };
  let time = 0;
  let chases = 0;
  for (let seed = from; seed <= to; seed++) {
    const sim = new RoundSim(seed);
    const bot = new Bot(sim);
    while (!sim.outcome) sim.step(dt, bot.next(dt));
    tally[sim.outcome]++;
    chases += sim.stats.chases;
    if (sim.outcome === 'escaped') time += sim.time;
  }
  const rounds = to - from + 1;
  console.log(`BOT ${JSON.stringify(tally)} mean escape ${(time / tally.escaped).toFixed(0)}s chases/round ${(chases / rounds).toFixed(1)}`);
  expect(tally.escaped).toBeGreaterThanOrEqual(rounds * 0.4);
  expect(chases).toBeGreaterThan(rounds * 0.5);
}
