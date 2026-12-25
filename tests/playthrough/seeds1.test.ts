import { it } from 'vitest';
import { playSeeds } from './play';

it('rounds are winnable and always finish', () => playSeeds(16, 30), 60_000);
