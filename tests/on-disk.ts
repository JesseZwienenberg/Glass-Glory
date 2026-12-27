/** The bodies of the players, for tests: there is no page to load them with. */
import { readFileSync } from 'node:fs';
import { useBodies } from '../src/view/bodies.ts';

await useBodies(new Blob([readFileSync(new URL('../src/view/bodies/bodies.bin', import.meta.url))]));
