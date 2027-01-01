# The career

Everything in `src/career` is pure and seeded, like the engine and the team. The whole career is one `Career` object (`types.ts`) of plain JSON. Functions return a new `Career` and never change the one they get.

## The year

Four competitions a year. Each one goes `week`, `matchDay` five times, then `week`, `tournament`, `break`. `career.phase` says what the game is waiting for, `career.calendar` when it is. `calendar.count` only goes up, so use it to measure how long ago something was.

```ts
let c = newCareer(seed, { name, side, traits, points });

// week: at most one event, one plan
conditionsOf(c); opponentOf(c); specialOf(c);                 // what is coming, for the screen
({ career: c, report } = spendWeek(c, plan));                 // gains, proof, fatigue

// matchDay: src/team does the work, the career keeps the progress
const day = matchDayOf(c);                                    // always the same for the same career
c = confirmLineUp(c, lineUp);
c = bookResult(c, resultOf(day, lineUp, match, score));       // three times
({ career: c, report } = finishMatchDay(c, others));          // others = playOtherTies(c), in a worker

// tournament, see "The tournament" below
c = enterTournament(c, partnerId);
c = closeTournament(c);                                       // when the weekend is over

// break
c = acceptOffer(c, clubId);                                   // move, or stay and do the rest:
({ career: c } = answerMate(c, id, ask));                     // for everybody in c.break.asking
c = letGo(c, id);                                             // if you want to, when canLetGo(c)
c = chooseCandidates(c, ids);                                 // picksFor(mySquad(c)) says how many
c = startCompetition(c);
```

A function that is called at the wrong moment throws. In `day`, `live` is the `SessionSave` of the player's own match (`docs/ARCHITECTURE.md`) and `calls` what was shouted from the bench; the screens write them. Save after every call.

`bookOwnMatch(c, match)` books any other own match outside the league, such as a special one.

## The tournament

A knock-out with eight pairs. `tournamentOf(c)` gives its name, its courts and the conditions, from the start of the week before it.

```ts
const options = partnersFor(c, wanted);                       // team-mates and people from other clubs, for and against
c = enterTournament(c, options[0].member.player.id, wanted);  // makes the draw: drawOf(c)

while (fixtureOf(c)) {                                        // opponents, legs, how they got here
  if (fixtureOf(c).breather) ({ career: c, line } = breathe(c, 'rest')); // or 'watch', 'talk'
  const { day, lineUp, match, seat } = cupMatchOf(c, { side, tactic });
  const { setup, state } = prepareMatch(day, lineUp, match);  // from src/team/day.ts, then play it
  ({ career: c, report } = bookRound(c, end, seat, others));  // end = match.save(), others = playOthers(c), in a worker
}
c = playOut(c);                                               // the rest of the draw, in a worker; championsOf(drawOf(c))
c = closeTournament(c);
```

- `cupMatchOf` gives a match day with a single match, so `Estimator`, `coverageOf` and everything else in `src/team` works on it.
- While you play, keep the `SessionSave` in `career.tournament.live`. `bookRound` clears it.
- `wanted` is a list of player ids that belong in the draw, such as rivals. They have to be members of a club in `career.clubs`.
- Whoever does not want to play calls `closeTournament` right away. `withdraw(c)` stops before the next match, and `playForMe(c, plan)` lets the AI play it, or finish the one that is `live`: give its answer to `bookRound`.

## Rackets

```ts
vouchersOf(c);                                                // earned with matches, cups and promotion, minus what was spent
shopOf(c);                                                    // what is not in the bag yet: price, why it is locked, affordable
c = buy(c, 'brick');                                          // takes it in hand as well
c = improve(c, 'brick', 'power');                             // a job in the workshop, for good; workshopFor(c, r) says what it costs
c = take(c, 'brick'); c = weigh(c, 'brick', 'head');          // free, before any match
c = personalise(c, 'brick', { name, paint });
```

- **What a racket does** are three shares in `SimPlayer.racket`: more pace on a full swing (`power`), less spread (`control`), less trouble with late and low balls (`sweet`). The engine does the rest (`docs/ENGINE.md`). Nobody else on court has one: what they play with is already in what they can do. The Mirror gets yours.
- **The racket in hand is part of the player** (`meIn(c).player.racket`), put there by `rearmed` after every change to the bag. So line-up, estimates, match, analysis and bots all count with it, and a match that is running keeps the racket it began with. `goCareer` calls `rearmed` too, so new numbers in `src/data/rackets.ts` reach old careers.
- **Steps**: the shop and the screens count in steps, `STEP` says what one is for the engine, and a step of each is worth about as much. The loaner is zero on everything and is no racket at all for the engine.
- **Which racket is right** depends on the evening (`tonight` in `src/sim/racket.ts`: heat pays for power, a dry hall for control, wind, cold and rain for a big sweet spot) and on who you are (`POWER_FOR` in `src/data/rackets.ts`: a bomber gets more than twice as much out of power as a wall). `levelsIn` puts the two together; the bots choose with it, `racketNote` and `powerNote` say it in words, and the picker shows the steps that are left tonight (`stepsOn`). For every style at least two kinds are the best on one evening in five or more, and no racket is worse than the loaner on average: `tests/career/rackets.test.ts` guards that. `npm run calibrate:rackets` measures if it is all true on court and writes `docs/BALANCE_RACKETS.md`.
- **The estimate moves with the racket by what `levelsIn` says** (`Estimator.bring`): the matches in our head are played without one. Two rackets differ by less than the luck in forty matches, so playing them again for each would point at the wrong one.
- **Vouchers are worked out from `matches` and `seasons`**, so a career from before the rackets has earned them too. Only what was spent or given (`Effect` of kind `vouchers`) is stored, in `career.bag`.
- **Shelves** open at a level (`bestLevel`), so a bad month never closes one. Prices and levels are in `SHELVES`. The prize for winning a tournament waits for level 6 (`PRIZE_LEVEL`).
- **A new racket** is a line in `MODELS`. Never change or reuse an id.

## Where things are

- The player's own character is an ordinary `Member` with id `ME` in the squad of `career.club`. Use `clubOf`, `mySquad`, `meIn` to read, `withSquad` and `withMe` to change.
- **Rating** is `meIn(c).player.rating` and only follows from results. **Strength** is in `player.attributes` and only follows from training and playing.
- Names of clubs, divisions and people: `squad.name`, `divisionName(n)` ("8B" to "1A"), `player.name`.

## Building on it

- **Something happens to the player or the team** (events, sponsors, rivals): make a list of `Effect`s and call `applyEffects(career, effects)`. It keeps everything within bounds and forgives people who have left. If an effect is missing, add a kind to `Effect` rather than changing the career by hand.
- **Memory of a story**: `career.story`. `src/story` owns what is in it: call `followStory` after every step, see `docs/STORY.md`.
- **Another source of people**: every function that needs new people takes a `Newcomer` as its last argument. `inventPerson` is the default. Screens pass `peopleFor(career)` from `src/players/people.ts`, so another source can take over later.
- **Saving**: `keepCareer(slot, career)` from `src/save/careers.ts` after every call.
- **New fields** are fine if they are optional or have a default. Existing fields keep their meaning.

## Signatures

```ts
offerOf(c);                        // the three for a new level, or null: { level, signs }
c = learn(c, 'corner');            // one of them, for good; on court at once if there is room
c = wear(c, 'corner', false);      // free, before any match; four at most
signFeel(sign, me);                // what it brings and costs in your own hands, in two numbers from the engine
```

- **Twenty-four** (`src/data/signatures.ts`), three for each of eight ways to play. Each has `gains`, `costs`, a line of text and an icon. To add one: write it there and run `npm run calibrate:signatures`.
- **Each leans on one attribute** (`leansOn`). `fitOf` in `src/data/kit.ts` compares that with the rest of your game and with what a career makes of most people (`MOST`: nearly every training is good for the legs, few people work on touch). A strong point makes the upside up to 1.7 times as strong, a weak spot leaves 0.3 of it, and the price stays the same. So who you are decides which one is right, and training changes it. Somebody who is known for a shot has most of what a signature about the same shot does already, and plays it all the time: for a Dropshot King Vanishing Act was worth 3 to 5 points in 100, and for anybody else half a point. So `TWINS` leaves 0.4 of it for them (0.25 of Low Blow for a Chiquita Artist, half of Over the Fence for a Smasher), and the card says so. `signatureFrom` does the sum; the engine gets plain numbers. After a change in what trainings teach, look at `MOST` again.
- **The four on court are part of the player** (`meIn(c).player.signatures`), put there by `signed`. On screen every step of the career calls it (`step` in `src/app/career.ts`), so they follow your training, and new numbers in the file reach every career. Without a screen `learn`, `wear` and the bots do.
- **The three cards** come from three different ways to play, and are worth about the same to you: the first is drawn from the twelve that suit you best, the other two from what lies closest to it. So there is no best card to look for, only a way to play. What you already chose counts a little for its own way. Once dealt they stay on the table (`signatures.offer`), so waiting or loading does not bring others. What you left comes back only now and then.
- **What they are worth** is measured, not written by hand: `src/data/signatureWorth.ts` comes out of `npm run calibrate:signatures` (a regression over 56,000 matches, about 15 minutes), with the report in `docs/BALANCE_SIGNATURES.md`. It plays with people out of simulated careers, and gives every upside and every price a random strength, so it knows what each of them does on its own. The bots, the cards and the estimate for the line-up use it (`signLevels`). Added up it is on the low side: a full set from a career adds up to about 1.5 points and brings 2.3 in real matches, probably because some signatures help each other.
- **Nobody else has any**: what is special about other people is already in what they can do. The Mirror gets yours.

## How it works

- **Everybody has traits** (`docs/ENGINE.md`, "Traits"). I choose up to six of mine when I make my player, only from those that change my shots and my legs, and keep them. The rivals of the story have theirs in `src/content/rivals.ts`, and everybody else gets them from their id. What an opponent is known for is a secret until you have seen enough of them (`KNOWS_STYLE` in `src/team/scouting.ts`): until then the estimates count with somebody who isn't known for anything. `style` still says which kind of player somebody is, for the plans that captains like, the kind of racket and the bots.
- **All numbers about skills are shown from 0 to 100** (`shown` in `src/data/stats.ts`), also what a training adds. Inside they are attribute points, where a beginner has about 41 and the best 73.
- **Careers from before there were traits** get them when they are opened (`src/career/older.ts`, version 2 of the save). Everybody stays exactly as good as they were, and a match that was being played goes on with the people it began with.

- **Training** gives a bit less than one point on one attribute, and four points on all of them are a level. It gives more for what you keep working on (`habits`), with the right trainer, good form and a bond with the club. It gives less for what already stands out, when your whole level is above that of your team, and close to the top. A plan is therefore about as good as patching your weakest skill, and makes you a different player (a defender gains a little, a pure attacker pays about 0.1 level in four years). A stronger team is a better school.
- **The top** is hard to reach and hard to keep: skills above 66 fade a little every week. What a trait gives on top of that stays (`gifted`), and whoever needs more points for the same level learns faster and fades later (`talentIn`), so whatever you are known for, you climb equally fast. The rating stops at 0.0; everything from 1.5 down is level 1. `TRAINING` in `training.ts` holds the dials.
- **Proof** after a training is a number from the engine's own functions, before and after: metres reached, or the width of the spread. Draw the two on the court.
- **Fatigue** mostly stays until you rest. Above 0.2 you learn less, and what is left on match day becomes tired legs in the engine. About one week of rest in three or four gives the most.
- **Rating** changes come with a `RatingStory` that explains them, also when a win earns nothing.
- **Clubs** have a spirit, a trainer and a home court. The spirit decides who plays there, never a bonus. The home team's court and the season decide the conditions, which are known from the start of the week.
- **Offers** look at the rating, recent results and the side a team lacks. They never see the attributes, so you can be underrated. However far you are above your team, somebody at your own level is watching. `lacks` means fewer than three people for your side.
- **The draw** has one pair from the best four of every team in the pool, one of your own team-mates, and one from a team you know, a division higher if possible. The best two pairs can only meet in the final.
- **Scoring** follows the settings (`Career.format`, kept up to date by `src/app/career.ts`) from the next match on. A match day keeps what it had when the line-up was confirmed (`DayProgress.format`), because a team-mate's match is played back from the start each time, and a match of my own that is going on has its own in the save. Everybody else in the league and the cup plays by the same scoring.
- **Legs** carry over from match to match, for everybody: `WEEKEND.carry` of the tiredness the engine measured at the end. A pair that needed three sets starts the next match tired.
- **Partners**: a team-mate brings chemistry home, a stranger starts at zero. In about seven weekends out of ten somebody from outside is stronger than all your free team-mates, or than those on the side you need (`WEEKEND.star`). With people from other teams, chemistry follows from the matches you played together (`career.matches`), and when they join your team, or you theirs, it starts from there (`src/career/together.ts`). A team-mate who counted on you minds when you choose somebody else.
- **Between two rounds** a rest helps more the more tired you are, a talk the less you know your partner (for this weekend only), and a look tells you and the AI what they can do.
- **What people say** about a tournament takes turns (`turn`), so a line comes back only when the others have been used.
- **Scouting** before the tournament shows the best four of every team in the pool, so the draw should mostly come from there.
- **Candidates** come to every squad, also after a move. `letGo(c, id)` makes room, at a price in mood; `canLetGo(c)` says whether it is possible.
- **Staying** builds `bond`: better training and happier team-mates. A promoted team also attracts better people.
- **Computer teams** play their own ties with the engine and change people too. The transfer market keeps them near the level of their division.
- **A new level** is added to `signatures.toChoose`, see below.

`npm run calibrate:career` plays whole careers with bots (`-- --quick` for a first look). Run it after changing training, offers, fatigue, rackets or the engine's balance.

## Files

| File | What it does |
| --- | --- |
| `types` | All data formats |
| `create` | A new career, and the points to spend at the start |
| `clubs`, `people` | Making and finding clubs, inventing people |
| `league` | Divisions, the pool, the table, promotion |
| `effects` | Changes from outside |
| `rackets`, `feel` | The bag, the shop and the workshop; what a racket does in your own hands |
| `signatures`, `signFeel` | Three cards for a new level, four on court; what a signature does in your own hands |
| `training` | A week: training, rest, scouting, practice, the tempting offer |
| `conditions` | Weather and court, and what they mean in words |
| `day` | Match days, own matches outside the league |
| `tournament` | The knock-out weekend: partners, the draw, legs, the rest of the field |
| `rating` | The rating change in words |
| `market` | The break: promotion, leavers, offers, candidates, the next pool |
| `bot` | Plays careers without a screen |
| `content/` | Tournaments, clubs, kinds of teams, names, sessions, offers and what is said |
