# The team

Everything in `src/team` is pure and seeded, like the engine it is built on. All data in `types.ts` is plain JSON: save it as it is. Functions return a new `Squad` and never change the one they get.

## A match day

```ts
const day = createMatchDay({ seed, me, us, them, conditions, knowledge }); // who is absent, their line-up, requests
const problems = problemsWith(day, lineUp);                                // empty when it can be played
const { match, seat } = mySeat(day, lineUp);
const { setup, state } = prepareMatch(day, lineUp, match);                 // new Match(setup, state): we are team 0
const mine = resultOf(day, lineUp, match, myMatch.score);
const { us, them, result } = settleDay(day, lineUp, [mine, ...others]);    // points, ratings, moods, chemistry
```

- `playFixture(a, b, seed, conditions)` plays a tie between two computer teams.
- `passWeek(squad, seed)` cools moods and moves form. Call it once a week.
- `practise(squad, a, b)` is a training with a team-mate, worth half a match of chemistry.

## Before the line-up

- Somebody can be away on any day. With fewer than six of our own left, one person from the second team fills in (`Member.guest`): they are in `day.us`, not in the squad of the career. Use `day.us` and `day.them` for everything about the day, and give `createMatchDay` an `invent` function so guests get a name.
- `opinionsOn(day, lineUp)`: what people think of it, in their own words. `day.requests` holds what they asked for.
- `comfortOf(member, side, partner)`: why somebody plays a bit better or worse here, with the points.
- `coverageOf(pair, 'net' | 'back')`: the court coverage map, from the legs and places the engine uses.
- `notesOn(player, knowledge)`: strengths and weaknesses scouted so far. `learned` adds knowledge.
- `new Estimator(day, lineUp, match)`: call `step()` as long as there is time and read `estimate`: a range, a label and notes on what may decide it. One step is one simulated match, so run it in a worker. It starts from how strong the four look and corrects that with every simulation, so the range is useful after about ten steps and close to its best after forty. `bring(racket)` changes what I play with and keeps the simulations.

## Team-mates' matches

```ts
const b = new BenchMatch(prepareMatch(day, lineUp, match), savedCalls);
for (let m = b.play(); m; m = b.play()) b.answer(await askThePlayer(m)); // one or two live moments
const { headline, reasons, highlights } = b.story();
const rally = replayPoint(b.prepared, highlights[0]);                      // finished, strokes in rally.history
```

`b.calls` is all there is to save: the match is played again from the start when somebody comes back.

## Between competitions

`betweenCompetitions` (who improves, slips, leaves or gets an offer), `answerOffer`, `candidatesFor`, `picksFor` and `welcome`, in that order. Some people come with a trait (`content/traits.ts`): in demand, a headliner, or loud. Whoever loses with somebody loud gets the blame and stays sore (`Member.sore`): they ask for another partner and play a little worse with this one until the two win together. Show it; it is the price of having them. A squad always ends up with six to nine people. Pass your own `Newcomer` to `candidatesFor` to give new people a name.

## Rules that keep it honest

- **No team bonus.** Side, partner, form and mood move the attributes the engine plays with, by a few points (`comfort.ts`). One level is about 4 points. The rating never decides how somebody plays: `fieldedPlayer` gives the engine their true `level`. Chemistry and tactics go to the engine as they are.
- **No answers.** Nothing here ranks line-ups for the player.
- `Member.player` holds the true strength. Read what a match will use with `fieldedPlayer`.
- The rating in `Member.player.rating` follows results only; training changes attributes.

## Files

| File | What it does |
| --- | --- |
| `types` | All data formats |
| `squad` | Making squads and members, chemistry, the passing of a week |
| `comfort` | Preferences, form and mood as attribute points |
| `lineup` | Rules for a line-up, and how a computer captain makes one |
| `day`, `requests` | The match day from start to finish, and what people ask for before it |
| `facts`, `watch` | What happened in each point, matches seen from the bench, the story afterwards |
| `scouting`, `estimate`, `coverage` | What we know, and what that says about a match |
| `opinions`, `recruit` | The team's voice, and people coming and going |
| `content/` | Characters, tactics and everything people say |

`npm run calibrate:team` measures the line-up puzzle on engine matches (`-- --quick` for a first look). Run it after the engine's balance changes.
