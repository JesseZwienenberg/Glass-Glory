# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | in progress: rules, physics, AI, matches and tools work; the balance is still being tuned |
| 2. One complete match | playable from the first ball to the analysis; worst problems of the first test fixed, waits for the second test and the engine's balance |
| 3. Team simulation | logic done (`docs/TEAM.md`), final calibration waits for the engine's balance; the screens follow after step 2 |
| 4. Career | logic of the season done (`docs/CAREER.md`): calendar, league, training, conditions, offers, bot; events, tournaments, signatures and the screens follow |
| 5. Polish | sound done (`docs/ARCHITECTURE.md`, "Sound"), waits for ears on a real phone; the rest not started |

## Known to be weak

- The engine's numbers still move: pace, spread, AI weights. The interfaces in `docs/ENGINE.md` hold.
- The analysis calls a choice a mistake from fixed margins (`LOSS` in `src/match/review.ts`). Look at them again when the balance is final.
- The frame rate on a real phone has not been measured. The game steps down by itself below 46 frames per second.
- Offline play and installing on the home screen come with step 5. So does the tutorial: now there are five short hints at the first decisions.
- Where you stand after a shot matters less than it should. This is being worked on now.
- `docs/BALANCE.md` does not exist yet; it follows when the tuning is done.
- The pace of a career is measured on the early engine: four careers of a strong player reached level 1 in 7.3 to 8.0 years (median 7.4), with 0.91 level of strength and 28 own matches per year. Run `npm run calibrate:career` again when the engine's balance is final; it takes about an hour and writes `docs/BALANCE_CAREER.md`.
