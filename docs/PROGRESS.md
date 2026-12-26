# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | done and balanced: `docs/ENGINE.md` says how it works, `docs/BALANCE.md` how it measures |
| 2. One complete match | playable from the first ball to the analysis; worst problems of the first test fixed, waits for the second test and the engine's balance |
| 3. Team simulation | logic done (`docs/TEAM.md`), final calibration waits for the engine's balance; playable on screen: line-up, bench, day report |
| 4. Career | logic of the season and the tournaments done (`docs/CAREER.md`): calendar, league, training, conditions, offers, knock-out weekends, bot; 93 events, six rivals and The Mirror (`docs/STORY.md`). Playable on screen from the first week to the next competition (`docs/ARCHITECTURE.md`, "The career on screen"); waits for a test by somebody else. Signatures follow |
| Puzzles | playable (`docs/PUZZLES.md`): one a day, more around your level, your own mistakes; a first set of 60, the full year follows with the engine's final balance; waits for a test by somebody else |
| Rackets | playable (`docs/CAREER.md`, "Rackets"): ten to earn on three shelves, a workshop, weights, your own name and colour, and one to choose before every match; the sound and the shape follow the racket; `docs/BALANCE_RACKETS.md` says what each is worth; waits for a test by somebody else |
| 5. Polish | tutorial done (`docs/ARCHITECTURE.md`, "Learning the game"): the first ball comes after four taps; passed its second test, one more check after the final balance; sound done (`docs/ARCHITECTURE.md`, "Sound"); the rest not started |

## Known to be weak

- The time of an AI match has only been measured on a computer (about 45 ms on one busy core). The target of 150 ms on a phone is an estimate until somebody measures it on one.
- The analysis calls a choice a mistake from fixed margins (`LOSS` in `src/match/review.ts`). Look at them again when the balance is final.
- The frame rate on a real phone has not been measured. The game steps down by itself below 46 frames per second.
- Signatures are not mentioned on any screen until they exist.
- Offline play, installing, updates and saving to a file work (`docs/ARCHITECTURE.md`). The interface for real players is ready but has no screen yet. Installing has not been tried on a real phone.
- `docs/BALANCE.md` has one miss out of 69: the best possible play wins 39% against a pair one level better, where 28 to 38% was the goal. That is within the noise of the measurement.
- The pace of a career has to be measured in full when the engine's balance is final: `npm run calibrate:career`, about an hour, writes `docs/BALANCE_CAREER.md`. For now: level 1 after about 7.6 years on the win curve of the spec, 80 careers. An earlier version took 7.3 to 8.0 years in four careers on the early engine.
