# Glass & Glory: rules for every session

Read `docs/SPEC.md` first, then `docs/PROGRESS.md`. Log open choices in `docs/DECISIONS.md`, one line of reasoning each.

- Before every pull request: `npm run typecheck` and the tests of what you changed. GitHub runs every other test that your change can affect, and builds the page (`tools/test-plan.ts`); `npm run check` does all of it here, in over half an hour. `main` must always be playable.
- The career, the puzzles, the story and the team are parked (Jesse, 1 January: not the focus now): a change of the gameplay doesn't run their tests, only the night does.
- `src/sim` is the engine: pure, seeded, no DOM. Read `docs/ENGINE.md` before using or changing it. After changing physics, movement, shots or formation: `npm run train` and `npm run train:overheads`, then `npm run calibrate -- --quick`.
- `src/career` is the career, explained in `docs/CAREER.md`. After changing training, offers or fatigue: `npm run calibrate:career -- --quick`.
- The rackets are in `src/data/rackets.ts` and `src/career/rackets.ts`, explained in `docs/CAREER.md`. After changing what they do: `npm run calibrate:rackets -- --quick`.
- The signatures are in `src/data/signatures.ts` and `src/career/signatures.ts`, explained in `docs/CAREER.md`. After changing what they do: `npm run calibrate:signatures` (it also writes what bots and estimates count with).
- `src/story` and `src/content` are the events, the rivals and The Mirror, explained in `docs/STORY.md`. After changing them: `npm run story`.
- `src/puzzles` is "find the best shot", explained in `docs/PUZZLES.md`. Don't make new ones until the gameplay is finished (Jesse, 29 December): the set is played by the rules it was made with, so a change to the engine leaves it alone.
- The places to play are in `src/view/venues`, explained in `docs/ARCHITECTURE.md` under "The courts". They are only looks.
- Everything in the game is in English.
- One page: `index.html` starts `src/main.tsx`. Read `docs/ARCHITECTURE.md` before touching the screens, the 3D court, saves or the analysis: it says which file owns what.
- **Real players:** never put real names, ratings or passwords in this repository. That includes tests, examples and commit messages. The only exception are the forty professionals of `src/data/professionals.ts`, whom Jesse asked for by name. Their faces may be made from photos (Jesse, 1 January), as long as the licence of the photo allows it on a public page: photographer and licence go into `public/LICENSES.txt`.
