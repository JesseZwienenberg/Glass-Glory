# The rally engine

Everything in `src/sim` is pure and deterministic: no DOM, no Three.js, no `Math.random`. The same seed and the same choices give the same match, on every device. A renderer plays back what the engine decided and never decides anything itself.

## Units and places

- Metres, seconds, radians. `x` runs across the court (-5 to 5), `y` along it (-10 to 10), `z` up. The net is at `y = 0`.
- Team 0 plays from `y < 0` and hits towards `+y`. Players 0 and 1 are team 0 (left, right), 2 and 3 are team 1. `facing(team)` gives the direction, `teamOf(seat)` the team. A match may put you in seat 0 or 1.
- The engine never changes ends. Conditions such as wind are turned around instead.

## Playing a match

```ts
const m = new Match({ seed, pairs: [ours, theirs], conditions, me: mySeat });
while (!m.over) {
  const plan = m.plan();            // is this a key point, how much is at stake, and why
  if (!plan.key) { m.autoPoint(plan); continue; }
  const r = m.startPoint(plan);
  while (!r.over) {
    const choice = r.hitter === mySeat ? askThePlayer(r) : decide(r, newChoice());
    r.play(choice);
  }
  m.finishPoint();
}
```

- `m.score`, `m.winChance` (team 0, exact from the score), `m.save()` between points, `new Match(setup, state)` to pick it up again.
- To leave in the middle of a rally, keep `m.save()` from before the point and the list of choices since. Replaying them gives the same rally.
- Key points follow the formula in the spec, with two additions: `KEY_POINT_RESERVE` of the 15 are kept for the super tiebreak, and a point in which `me` never hit the ball is given back.
- `autoMatch(setup)` plays a whole match with the AI.

## One rally

`Rally` always waits for a decision by `r.hitter`. `r.contacts[kind]` holds the ways this player can take the ball (out of the air, after the bounce, off the glass), each with place, height, time to spare and `trouble`: how hard that ball is for this player. Only entries with `ok` count.

A `Choice` is `{ contact, shot, risk, power, tx, ty, px, py }`: how to take the ball, what to play, how hard, where it should land, and where to stand afterwards. `power` runs from -1 (soft) through 0 (the usual swing) to 1 (full). Without it the three presets in `risk` count, which are points on the same dial (-0.5, 0 and 0.5); the AI and the searches use those. `swingOf(choice)` says what it does to pace, net clearance and spread. For a lob it is height. `px = NaN` leaves the position to the player's own judgement. `r.wish` sends a player somewhere while their partner plays the next ball.

`play(choice)` does five things: everybody moves to the moment of contact, the launch gets this player's error, the ball flies until it is dead, the hitting pair recovers, and the other pair decides who takes it and how.

What decides how soon somebody can move is all in `readDelay`, `followDelay` and `recoverDelay`: how readable the shot is, whether they were still running when the ball was hit (`CAUGHT`), and whether they expected it on that side. `r.aims` holds what the opponents remember of each player's last balls (shares of left, middle and right), and `surpriseOf` turns that into time. It lives on from point to point.

Set `r.history = []` before `start` to record every stroke (`StrokeRecord`): bodies with their targets, launch, seed and result. `simulate(new Flight(), physics, team, launch, new Rng(record.seed), serveBox)` gives the exact path again with all bounces, and `bodyAt(body, legs, t, out)` gives every body in between.

## What the screen may show

- `listOptions(r)` and `legalShots(contact, isReturn)`: the shots that make sense.
- `previewShot(r, choice)`: path, spread ellipse and chance to land in, from the launch, error and flight code of the real stroke.
- `bodiesAfter(r, choice)` and `arrival(r, bodies, player, x, y)`: who can be where, and when. This is the function that decides who reaches a ball.
- `search(r, options, seed)`: rollouts with common random numbers, for the analysis afterwards. Run it in a worker. Use `asKnownBy(ctx, team)` so nobody is blamed for what they could not know.

## How it is built

| File | What it does |
| --- | --- |
| `court`, `physics` | Dimensions, flight, spin, bounces, and every rule about where the ball may go |
| `movement`, `contact` | How bodies run, and which balls they reach in time |
| `shots` | The shots, and how skill, trouble, risk, nerves and tired legs become error |
| `formation`, `rally` | Where pairs stand, and the point as a series of decisions |
| `context` | Everything that stays the same during a point: players, plans, and what each pair has noticed about the other |
| `reply`, `policy`, `policyWeights` | How the AI foresees the answer and chooses. The weights come from `npm run train` |
| `players`, `levels` | Attributes, talent per style, styles and ways of thinking per level |
| `score`, `markov`, `rating` | Scoring, exact win chance and leverage, the rating formula |
| `match`, `rollout`, `bots`, `preview` | Whole matches, looking ahead, test players, and what the screen shows |

After a change to physics, movement, shots or formation: `npm run train`, then `npm run calibrate`. The full run takes about 40 minutes and writes `docs/BALANCE.md`; `-- --quick` or `-- --only=gap,bots` prints a rough answer in minutes.
