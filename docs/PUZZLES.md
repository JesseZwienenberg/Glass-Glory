# Puzzles

"Find the best shot": one ball, one idea that is clearly better than every other. Three kinds: the puzzle of the day, more of the same to practise with, and moments from my own matches that went wrong.

## Where the answers come from

`npm run puzzles` makes the set (`src/puzzles/set.ts`). It takes about two hours for a year of days on four cores, or longer in parts with `--hits`.

1. `pointOf(seed)` (`src/puzzles/position.ts`) invents four players, a score and a point, and lets the engine play it. A puzzle is only a seed and the number of the stroke before which time stands still.
2. `study` (`src/puzzles/study.ts`) tries every shot, from soft to full power, at the usual targets and at the place where they are least at ease, and plays them on with the same luck. The two best shots are then tried all over the court, the three best ideas are improved step by step, and the last five play once more with new luck: what wins that is the answer. It keeps a moment only when:
   - the best idea wins at least `CLEAR` (10 points of chance) more than every other idea, measured with new play-outs after the choice was made. Another idea is another kind of shot, another way to take the ball, or another spot;
   - the choice that the screen starts with is wrong by as much, so pressing Play never solves a puzzle;
   - dragging that same shot onto the green light is not enough either (`lightIsEnough`), with a steady or an unsteady thumb;
   - it forgives: a step to the side or a little more power is still right.
3. An invented crowd of 32 gives it a difficulty: right counts fully, close for half, and the right shot or the right spot for a little. They play the shot that comes to mind, aimed roughly at the light on the floor. What most of them get wrong becomes the tempting ball in the explanation.
4. The tool picks a mix, so no shot is the answer too often and the explanations differ (`why`), and puts the days in an order by lot, with two days between puzzles with the same shot: anything neater becomes a rhythm that gives the shot away. Balls from the bounce or the glass are looked for on purpose (`FROM_THE_BACK`): there two or three balls are usually about as good, so a clear answer is rare.

**After a change to the engine nothing has to be done.** Jesse, 29 December: no new puzzles until the gameplay is finished. So the set says which rules it was made with (`MADE_BY` in `set.ts`), and `pointOf` plays its points by those, like every saved point (`Rules` in `src/sim/craft.ts`). The answers stay right, and the player sees the same 60 puzzles as before. What the match does differently since then is not in them.

This holds as long as a change to the engine gets its own number in `Rules`. Two things have none: what makes the players (`talent` and the draw in `src/sim/players.ts`) and the estimates behind `decide` that every rule shares (`policyWeights.ts`). Every puzzle holds a fingerprint of its position, and `tests/puzzles/set.test.ts` fails when that no longer matches. The game itself never shows such a puzzle (`placeOf` in `src/app/puzzles.ts`). Then keep the old numbers for the old rules, as `OVERHEADS_BEFORE` and `TALENT_BEFORE` do, or make a new set.

**When the gameplay is finished**: `npm run puzzles` makes a year of days with the rules of that day and writes `MADE_BY` itself. `npm run puzzles -- --check` tells how many answers still hold, `-- --count=60` makes a small set in about half an hour, and `-- --hits=file` can be stopped and goes on later.

## On the phone

- `src/app/puzzles.ts` leads. A puzzle uses the decision screen of the match: `Play` with a `Quiz`. After my answer the engine plays the point to its end.
- `src/puzzles/worker.ts` weighs my answer against the stored one: 600 play-outs each, always the same ones. `markOf` turns the difference into Solved, Close or Not this one. The idea counts, not the exact target: see `roomFor`. An answer that is better than the stored one is right as well.
- After a wrong answer the right one stays hidden until I ask for it.
- The sentence under the verdict names the biggest reason, not the first one that is true: `flawOf` in `src/match/explain.ts`, which the analysis of a match uses too.
- An answer is booked as soon as it is weighed, also when the puzzle is closed while the point still goes on.
- A mistake from a career match says what the weather was.
- `src/app/book.ts` keeps the book under the key `puzzles`, and it goes along in the backup file. `src/puzzles/book.ts` has the rules: which puzzle comes next, the rating, the mistakes.
- The rating works like in chess and starts at 1000. Only the first answer to a puzzle counts. Puzzles that are puzzle of the day within 45 days are not used for practice.
- `study()` in `src/app/state.ts` hands every Mistake and Blunder to `remember`, from friendlies and from the career. At most three per match and thirty in all. A mistake that I put right disappears, however many tries that takes, unless I asked for the answer first. The others go to the back of the line. They don't count for the rating: nobody knows how hard they are. A mistake that no longer fits the engine is dropped.
