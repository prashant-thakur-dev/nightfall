import { it } from 'vitest';
import { playSeeds } from './play';

it('rounds are winnable and always finish', () => playSeeds(1, 15), 60_000);
