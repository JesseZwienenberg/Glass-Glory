# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | in progress: rules, physics, AI, matches and tools work; the balance is still being tuned |
| 2. One complete match | playable from the first ball to the analysis; waits for the engine's balance and a test by a fresh thread |
| 3. Team simulation | logic done (`docs/TEAM.md`), final calibration waits for the engine's balance; the screens follow after step 2 |
| 4. Career | in progress: the data formats are settled (`docs/CAREER.md`), the season itself follows; the screens come after step 2 |
| 5. Polish | not started |

## Known to be weak

- The engine's numbers still move: pace, spread, AI weights. The interfaces in `docs/ENGINE.md` hold.
- The analysis calls a choice a mistake from fixed margins (`LOSS` in `src/match/review.ts`). Look at them again when the balance is final.
- The frame rate on a real phone has not been measured. The game steps down by itself below 46 frames per second.
- Offline play and installing on the home screen come with step 5. So does the tutorial: now there are three short hints at the first decisions.
- Where you stand after a shot matters less than it should. This is being worked on now.
- `docs/BALANCE.md` does not exist yet; it follows when the tuning is done.
