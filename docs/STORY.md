# The story

Events, rivals and The Mirror. `src/story` is the logic, `src/content` the texts. Like the career it is pure and seeded: functions take a `Career` and return a new one. Everything it remembers is in `career.story`, as plain JSON, and every field may be missing, so older saves keep working.

## For the screens

Call `followStory(c)` after every step of the career, also after the first. It brings the story up to date: promises that came due, rivals who found a new club, an offer that an event brought. Calling it twice does nothing.

```ts
c = followStory(c);
({ career: c, news } = readNews(c));             // what happened since the last time: a line and what changed. Show it once.

// phase week, before spendWeek
const event = eventOf(c);                        // or null. The same until you answer it
({ career: c, answer } = answerEvent(c, choice)); // a line, what changed, and a reminder if you promised something

// phase matchDay
remindersOf(c);                                  // what you promised for today: show it next to the line-up
greetingOf(c, id);                               // what a rival says before a match against you

// any time
rivalCards(c);                                   // everybody you have met: club, score between you, what they think of you
renameRival(c, 'rival-mirror', name);            // the placeholder name of The Mirror
```

- A choice shows its `hint`, and `odds` in words when it is a gamble. The odds are real: they come from your attributes, your legs or how somebody feels about you.
- An event does not have to be answered. `spendWeek` just goes on, and it may come back later.
- `isRival(id)` tells a rival from the others in a line-up, a draw or a list of candidates. They are ordinary members of ordinary clubs, so everything in `src/team` and `src/career` works on them.
- For a tournament, give `rivalsAround(c)` as `wanted` to `partnersFor` and `enterTournament`.

### The Mirror

When you first reach level 5 people start to talk about somebody who plays like you. Two events lead to a match on Friday night. It can be played in any phase `week`. The career, the events and The Mirror's own training go on until then, so waiting does not make it easier.

```ts
const view = showdownOf(c);                      // null, or opponents, conditions and the partners you can bring
c = planShowdown(c, { partner, side, tactic });
const { setup, state, seat } = showdownMatch(c); // new Match(setup, state). Always the same for the same plan
({ career: c, line, changes, mine } = finishShowdown(c, match.score)); // rating, fatigue, and how the two of you go on
```

While you play, keep the `SessionSave` in `c.story.showdown.live`: from then on the opponents stay as they are. After the match he is a rival like the others.

## Rivals

| | Style | Turns up | Can join you |
| --- | --- | --- | --- |
| Merel | counterpuncher, writes everything down | in your first pool | yes |
| Guus | bomber, sunglasses indoors | from the second competition | yes |
| Truus | lobber, 67, stops when you reach level 5 | from the second competition | no, she gives you something |
| Evert-Jan | from tennis, at war with the glass | from the fourth | yes |
| Bo | seventeen, better every time | from the fifth | yes |
| The Mirror | you | when you reach level 5 | yes |

- One or two of them are in your pool each competition. In between they grow at their own `pace`, and they work on something: after a defeat against you on what went wrong.
- They remember matches (`tallyWith`) and how you treated them (`regardOf`, -1 to 1). Both decide what they say, which events come, and whether they want to join you.
- Bo and Truus get older: `{age}` in a text, and `older` in `RivalSpec` for what somebody says from a certain age on.
- Somebody who asked to join is among the candidates of the next break, with a price like everybody else. If you choose others, they take it personally.

## Adding an event

Put it in the file of its subject in `src/content/events/`. The types in `src/story/types.ts` explain every field, and `src/content/effects.ts` has short names for the effects.

- Two or three choices. Each changes something, and none is simply the best: the tests compare them.
- `needs` says when it fits, `mate`, `other`, `foe` and `rival` who is in it, `rest` how many weeks before it may come back (85 if left out).
- The game has to agree with the text. Use `needs` for it, or `{degrees}`, `{age}` and `{level}` instead of a number.
- A `promise` is checked on this week's match day (a bet with a rival who is not in their line-up is off), `lasting` comes back every week, `later` leads to another event, `good` and `bad` with a `chance` make a gamble.
- Ids and the order of choices are in saves, so never change or reuse them.
- Write around "he" and "she" for team-mates: nobody knows. Rivals have `{they}`, `{them}` and `{their}`.
- Tone: a dry, warm Dutch padel club. Short, human, a bit funny. If it could be in a fantasy game, it is wrong.

## Testing

- `npx vitest run tests/story`: the content is checked for missing names, choices without a price, and dead ends.
- `npm run story`: lives forty careers of eight years without the engine, in under a minute. It shows how often events come and repeat, how much stronger a career gets with a story than without, and when The Mirror is met. `-- --choose=greedy` always takes what looks best on paper.
- `src/story/bot.ts` answers events for the career bot; `npm run calibrate:career` uses it too.

## Dials

| What | Where |
| --- | --- |
| How often something happens | `CHANCE`, `QUIET`, `REST` in `src/story/events.ts` |
| What a lesson teaches you, next to a week of training | `LESSON` in `src/story/words.ts` |
| How fast somebody grows | `pace` and `lead` in `src/content/rivals.ts` |
| How hard The Mirror is | `shape` and `talent` there, and `SECOND_GAP` in `src/story/mirror.ts` |
