import { it } from 'vitest';
import { playSeeds } from './play';

it('rounds are winnable and always finish', () => playSeeds(46, 60), 60_000);
