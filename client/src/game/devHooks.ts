import { Bot } from '../../../shared/src/bot';
import { RoundSim } from '../../../shared/src/round';
import type { Game } from './Game';

/** Development builds only (see App.tsx). Lets the browser test finish real rounds. */
export function install(game: Game): void {
  let bot: Bot | null = null;
  let owner: RoundSim | null = null;
  Object.assign(window, {
    __nightfall: {
      game,
      autopilot(on: boolean, timeScale = 1) {
        game.timeScale = timeScale;
        game.inputSource = on
          ? (sim) => {
            if (owner !== sim || !bot) {
              owner = sim;
              bot = new Bot(sim);
            }
            return bot.next(1 / 60);
          }
          : null;
      },
    },
  });
}
