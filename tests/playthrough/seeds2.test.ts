import { it } from 'vitest';
import { playSeeds } from './play';

it('rounds are winnable and always finish', () => playSeeds(31, 45), 60_000);
