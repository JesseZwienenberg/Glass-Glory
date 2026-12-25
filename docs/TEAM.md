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

## Rules that keep it honest

- **No team bonus.** Side, partner, form and mood move the attributes the engine plays with, by a few points (`comfort.ts`). One level is about 6 points. Chemistry and tactics go to the engine as they are.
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
| `content/` | Characters, tactics and everything people say |
