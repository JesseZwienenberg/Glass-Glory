# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | in progress: rules, physics, AI, matches and tools work; the balance is still being tuned |
| 2. One complete match | not started |
| 3. Team simulation | logic done (`docs/TEAM.md`), final calibration waits for the engine's balance; the screens follow after step 2 |
| 4. Career | logic of the season done (`docs/CAREER.md`): calendar, league, training, conditions, offers, bot; events, tournaments, signatures and the screens follow |
| 5. Polish | not started |

## Known to be weak

- The engine's numbers still move: pace, spread, AI weights. The interfaces in `docs/ENGINE.md` hold.
- Where you stand after a shot matters less than it should. This is being worked on now.
- `docs/BALANCE.md` does not exist yet; it follows when the tuning is done.
- The pace of a career (`docs/CAREER.md`) is tuned on the early engine. Run `npm run calibrate:career` again when the engine's balance is final.
