# The career

Everything in `src/career` is pure and seeded, like the engine and the team. The whole career is one `Career` object (`types.ts`) of plain JSON. Functions return a new `Career` and never change the one they get.

## The year

Four competitions a year. Each one goes `week`, `matchDay` five times, then `week`, `tournament`, `break`. `career.phase` says what the game is waiting for, `career.calendar` when it is. `calendar.count` only goes up, so use it to measure how long ago something was.

## Where things are

- The player's own character is an ordinary `Member` with id `ME` in the squad of `career.club`. Use `clubOf`, `mySquad`, `meIn` to read, `withSquad` and `withMe` to change.
- **Rating** is `meIn(c).player.rating` and only follows from results. **Strength** is in `player.attributes` and only follows from training and playing.
- Names of clubs, divisions and people: `squad.name`, `divisionName(n)` ("8B" to "1A"), `player.name`.

## Building on it

- **Something happens to the player or the team** (events, sponsors, rivals): make a list of `Effect`s and call `applyEffects(career, effects)`. It keeps everything within bounds and forgives people who have left. If an effect is missing, add a kind to `Effect` rather than changing the career by hand.
- **Memory of a story**: `career.story`. `src/story` owns what is in it.
- **Another source of people**: every function that needs new people takes a `Newcomer` as its last argument. `inventPerson` is the default.
- **New fields** are fine if they are optional or have a default. Existing fields keep their meaning.

## Files

| File | What it does |
| --- | --- |
| `types` | All data formats |
| `create` | A new career, and the points to spend at the start |
| `clubs`, `people` | Making and finding clubs, inventing people |
| `league` | Divisions, the pool, the table, promotion |
| `effects` | Changes from outside |
| `content/` | Clubs, kinds of teams, names |
