# Glass & Glory

A strategic padel RPG for the phone. The full specification is in [docs/SPEC.md](docs/SPEC.md), the current state in [docs/PROGRESS.md](docs/PROGRESS.md).

Play or follow the build: https://jessezwienenberg.github.io/Glass-Glory/

## Run it

Needs Node 22.18 or newer.

```
npm install
npm run dev        # local server, also reachable from a phone on the same network
npm test           # unit tests
npm run check      # type check, tests and production build
npm run train      # refits what the AI expects from each shot, after a change to the engine
npm run puzzles    # makes the puzzles again, after a change to the engine (about two hours for a full year)
npm run story      # plays careers and counts how often every event turns up
npm run listen -- <folder>   # writes every sound to a file and measures it
```

The balance is measured by playing thousands of matches and comparing them with targets. Every report is in `docs/BALANCE*.md`; add `-- --quick` for a first look.

```
npm run calibrate             # the engine
npm run calibrate:team        # line-ups and match days
npm run calibrate:career      # the climb to level 1 (a full run takes about 80 minutes)
npm run calibrate:rackets
npm run calibrate:signatures
```

## Play it on a phone

Open the address above in Chrome on Android and choose "Put the game on your home screen" on the front page, or "Add to home screen" in the menu of the browser. On an iPhone: Safari, Share, Add to Home Screen. After the first visit it works without a connection, and new versions come by themselves. Careers are only on that phone; the settings on the front page save them to a file.

## Where things are

- `src/sim`: the rally engine, without any graphics. Start with [docs/ENGINE.md](docs/ENGINE.md).
- `src/match`, `src/view`, `src/ui`, `src/app`, `src/audio`: the match you play. Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- `src/save`, `src/offline`: the three careers, saves as a file, playing without a connection ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- `src/story`, `src/content`: events, rivals and The Mirror ([docs/STORY.md](docs/STORY.md)).
- `src/puzzles`: find the best shot ([docs/PUZZLES.md](docs/PUZZLES.md)).
- `src/data`: shots, styles, rackets, signatures and what people look like.
- `src/players`: where people come from, and how real ones can be added later ([docs/REAL_PLAYERS.md](docs/REAL_PLAYERS.md)).
- `src/team`, `src/career`: the squad and the years around it ([docs/TEAM.md](docs/TEAM.md), [docs/CAREER.md](docs/CAREER.md)).
- `tools`: calibration and training, run directly by Node.
- `tests`: unit tests for all of the above.
- `docs`: specification, progress, decisions.

## Deploy

Every merge into `main` runs `.github/workflows/pages.yml`: type check, build and the tests. A test only runs when something it uses has changed since it last passed (`tools/test-plan.ts`), on as many machines as that takes. The career, the puzzles, the story and the team are parked: their tests only run when their own files change. Every night everything runs. GitHub Pages only gets the new version when all of that has passed. For this to work, the repository setting Pages > Source must be "GitHub Actions".
