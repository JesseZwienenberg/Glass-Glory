# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | works, with power as a dial; `docs/BALANCE.md` holds the first full report, a last round of tuning follows |
| 2. One complete match | playable from the first ball to the analysis; worst problems of the first test fixed, waits for the second test and the engine's balance |
| 3. Team simulation | logic done (`docs/TEAM.md`), final calibration waits for the engine's balance; the screens follow after step 2 |
| 4. Career | logic of the season and the tournaments done (`docs/CAREER.md`): calendar, league, training, conditions, offers, knock-out weekends, bot; 78 events, six rivals and The Mirror done without screens (`docs/STORY.md`); signatures and the screens follow |
| 5. Polish | sound done (`docs/ARCHITECTURE.md`, "Sound"); rackets to unlock, upgrade and choose per match (power or control) are planned for after the final balance; the rest not started |

## Known to be weak

- The engine's numbers may still move a little: pace, spread, AI weights. The interfaces in `docs/ENGINE.md` hold.
- The analysis calls a choice a mistake from fixed margins (`LOSS` in `src/match/review.ts`). Look at them again when the balance is final.
- The frame rate on a real phone has not been measured. The game steps down by itself below 46 frames per second.
- The tutorial comes with step 5: now there are five short hints at the first decisions.
- Offline play, installing, updates and saving to a file work (`docs/ARCHITECTURE.md`). Three career slots and the interface for real players are ready but have no screen yet: that comes with the career screens. Installing has not been tried on a real phone.
- `docs/BALANCE.md` still has a few misses: the best possible play gains slightly too much against stronger pairs, the lob is the best shot a little too often, and rallies between beginners are one stroke short.
- The pace of a career has to be measured in full when the engine's balance is final: `npm run calibrate:career`, about an hour, writes `docs/BALANCE_CAREER.md`. For now: level 1 after about 7.6 years on the win curve of the spec, 80 careers. An earlier version took 7.3 to 8.0 years in four careers on the early engine.
