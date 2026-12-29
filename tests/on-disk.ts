/** The bodies of the players and how they move, for tests: there is no page to load them with. */
import { readFileSync } from 'node:fs';
import { useBodies } from '../src/view/bodies.ts';
import { useMoves } from '../src/view/moves.ts';

await useBodies(new Blob([readFileSync(new URL('../src/view/bodies/bodies.bin', import.meta.url))]));
await useMoves(new Blob([readFileSync(new URL('../src/view/bodies/moves.bin', import.meta.url))]));
