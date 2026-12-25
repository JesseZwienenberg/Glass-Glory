# Glass & Glory: rules for every session

Read `docs/SPEC.md` first, then `docs/PROGRESS.md`. Log open choices in `docs/DECISIONS.md`, one line of reasoning each.

- Run `npm run check` (types, tests, build) before every pull request. `main` must always be playable.
- `src/sim` is the engine: pure, seeded, no DOM. Read `docs/ENGINE.md` before using or changing it. After changing physics, movement, shots or formation: `npm run train`, then `npm run calibrate -- --quick`.
- `src/career` is the career, explained in `docs/CAREER.md`. After changing training, offers or fatigue: `npm run calibrate:career -- --quick`.
- Everything in the game is in English.
- Pages: `index.html` is the front page. Every `styles/**/index.html` is built as its own standalone page.
- **Real players:** never put real names, ratings or passwords in this repository. That includes tests, examples and commit messages.
