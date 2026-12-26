# Progress

| Step | State |
| --- | --- |
| GitHub Pages workflow and front page | done |
| 1. Rally engine | done and balanced: `docs/ENGINE.md` says how it works, `docs/BALANCE.md` how it measures |
| 2. One complete match | done: from the first ball to the analysis, tested five times by a fresh pair of eyes, the last time on the final balance: no serious problem left |
| Controls | new since 26 December (Jesse): the rally runs while a thumb steers my player, and time only stops when I can hit the ball; power and spin on every shot; a circle for the overhead; no names or percentages in the picture (`docs/DECISIONS.md`, the last lines). **Everything below was balanced and tested for the controls before that**, and follows when Jesse is happy with these |
| Courts | four to choose from, in the settings and on the match sheet: Padelcasa (the default), Plaza Padel, TCH and Floodlight (`docs/ARCHITECTURE.md`, "The courts"); not yet judged by Jesse on a phone |
| 3. Team simulation | logic done and balanced: `docs/TEAM.md` says how it works, `docs/BALANCE_TEAM.md` how it measures; playable on screen: line-up, bench, day report |
| 4. Career | logic of the season and the tournaments done (`docs/CAREER.md`): calendar, league, training, conditions, offers, knock-out weekends, bot; 93 events, six rivals and The Mirror (`docs/STORY.md`). Playable on screen from the first week to the next competition (`docs/ARCHITECTURE.md`, "The career on screen"); waits for a test by somebody else |
| Puzzles | playable (`docs/PUZZLES.md`): one a day, more around your level, your own mistakes; a year of 365 for the final engine; tested, meets the spec |
| Rackets | playable (`docs/CAREER.md`, "Rackets"): ten to earn on three shelves, a workshop, weights, your own name and colour, and one to choose before every match, where the evening and your style decide which one is right; the sound and the shape follow the racket; `docs/BALANCE_RACKETS.md` says what each is worth; tested twice by somebody else |
| Signatures | playable (`docs/CAREER.md`, "Signatures"): 24, three to choose from at every new level, four on court; each leans on one skill, so who you are decides which one is right; `docs/BALANCE_SIGNATURES.md` says what each is worth; tested twice by somebody else, the second time without serious problems |
| 5. Polish | tutorial done (`docs/ARCHITECTURE.md`, "Learning the game"): the first ball comes after four taps; passed its second test, one more check after the final balance; sound done (`docs/ARCHITECTURE.md`, "Sound"); the evening you play in is visible, with wind on screen; the back button, a screen that stays on, a page for reaching level 1, a bench that feels like a match, and big finishes and trick shots with a camera of their own are in. Left: a last test of the whole game by somebody else, the owner's opinion about the sound |

## Known to be weak

- The time of an AI match has only been measured on a computer (about 45 ms on one busy core). The target of 150 ms on a phone is an estimate until somebody measures it on one.
- The frame rate on a real phone has not been measured. The game steps down by itself below 46 frames per second.
- Offline play, installing, updates and saving to a file work (`docs/ARCHITECTURE.md`). The interface for real players is ready but has no screen yet. Installing has not been tried on a real phone.
- `docs/BALANCE.md` has one miss out of 69: the best possible play wins 39% against a pair one level better, where 28 to 38% was the goal. That is within the noise of the measurement.
- The pace of a career is measured in full with rackets and signatures (`docs/BALANCE_CAREER.md`, 16 of 16 targets): the best bot reaches level 1 after a median of 7.5 years. It varies: one of the eight careers took 5.5 years, the slowest 8.7. That is with the best choice at every key point; the quick simulation says about 8.7 years for somebody who plays well but not perfectly.
- **Owed since the new controls** (26 December), to do when they are final: the full balance (`npm run calibrate`, the table of best shots in `tools/calibrate.ts` still counts the parts of the volley apart), career, rackets and signatures (their calibrations), a year of puzzles instead of 60, the measures of the tutorial, the tables under "What the light means" in `docs/ARCHITECTURE.md`, and an analysis that also judges where I went.
