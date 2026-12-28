# The rally engine

Everything in `src/sim` is pure and deterministic: no DOM, no Three.js, no `Math.random`. The same seed and the same choices give the same match, on every device. A renderer plays back what the engine decided and never decides anything itself.

## Units and places

- Metres, seconds, radians. `x` runs across the court (-5 to 5), `y` along it (-10 to 10), `z` up. The net is at `y = 0`.
- Team 0 plays from `y < 0` and hits towards `+y`. Players 0 and 1 are team 0 (left, right), 2 and 3 are team 1. `facing(team)` gives the direction, `teamOf(seat)` the team. A match may put you in seat 0 or 1.
- The engine never changes ends. Conditions such as wind are turned around instead, by the official rule: after the first, third and every odd game of a set, and after every six points of a tiebreak (`endsSwapped` in `score.ts`). Points from before `Rules.Ends` counted the games of the whole match, and keep their wind (`endsBefore`).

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

`Rally` always waits for a decision by `r.hitter`. `r.contacts[kind]` holds the ways this player can take the ball (out of the air, after the bounce, off the glass, outside the court, or behind them once they have been passed), each with place, height, time to spare and `trouble`: how hard that ball is for this player. Only entries with `ok` count.

A `Choice` is `{ contact, shot, risk, power, spin, tx, ty, px, py }`: how to take the ball, what to play, how hard, with how much spin, where it should land, and where to stand afterwards. `power` runs from -1 (soft) through 0 (the usual swing) to 1 (full). Without it the three presets in `risk` count, which are points on the same dial (-0.5, 0 and 0.5); the AI and the searches use those. `swingOf(choice)` says what it does to pace, net clearance and spread. For a lob it is height.

**Spin** has a dial per shot, `SPINS` in `shots.ts`: slice, side spin and topspin from 0 to 1, or both ways from -1 (all slice) to 1 (all topspin). `usual` is what the shot has when nobody thinks about it. More than usual widens the spread by `dear` (less saves `cost`), makes the pace of the incoming ball count for more (`soak`), takes some speed (`drain`), and makes the answer harder: `Stroke.heavy`, which ends up in the `trouble` of the next contact. Less than usual does the opposite. The path off the glass needs no rule, because the physics does that: a slice stays low, and a bandeja without slice comes up two metres.

**Risk** is what power and spin cost above the usual swing, and that depends on the hand (`Skills.nerve`, from `CRAFT.nerve`): 2.4 times the numbers of the dial at level 8, about once at level 5, a quarter at level 2, and never less than 0.12. So a full swing of a strong player goes in far more often, and the usual swing stays what it was. `DIALS` says per shot what every place on the dial does, `PUNCH` does it for the volley. A smash, a kick smash and a rulo with everything in them cost a lot, and a lob gets harder to place the higher it goes. Somebody whose arm gets less far (`Skills.stretch`) pays that much less for a hard smash too.

**More power is always a faster ball that arrives sooner**, and `tests/spin.test.ts` guards that. From below the tape it is not the arm but the height over the net that decides how fast a ball can go (`flightTime`), so the clearance (`margin`) may only go down along a dial, never up: with more room at full power the ball got slower. At the soft end a ball never goes higher than the throw that takes the least effort: anything slower would be a lob, and leave the racket faster.

**What a level does** is in `craft.ts` and follows from the average of all attributes (`greenOf`: 1 at level 8, 0 at level 0), because nobody learns to smash a ball back over the net while the rest of their game is still level 8. What somebody is good at counts on top of that, more so the better they are (`greenIn`). Seven things grow with it, all of them dials in `CRAFT`:

- *Power* (`muscle`): the share of a master's pace that a level 8 lacks, per shot. On an easy ball the usual smash goes about 59 km/h at level 8, 71 at 6, 80 at 3 and 90 at 0 (120 with everything), and a drive 54, 59, 68 and 78. The smash is the hardest ball at every level, and below level 6 it gets a lot wilder (`knee`): with everything an 8 has one in four goes wrong. No racket or training gets a 7 much past the smash of an average 7 (`roof`). A full swing also adds less (`stretch`), and a mishit never goes faster than the hardest swing somebody has (`Stroke.most`).
- *Spin* (`spin`): a level 8 gets a sixth of it on the ball, a level 5 half. They know that, so they aim higher over the net (`Stroke.pull`). The dial still works for them, but asking for more costs a lot of accuracy.
- *Tricky shots* (`tricky`): extra spread for what takes years to learn: a víbora, a kick smash, a rulo, a drop shot.
- *Defence* (`ball`): what a ball costs that hurries them, comes hard, or comes off the glass. An 8 misses 28% of the balls off their own glass, a level 3 9% and a level 0 1%.
- *Legs and eyes* (`legs`): a level 8 needs a tenth of a second more to see where a ball goes, and is a tenth slower on top of what their attributes say. After a smash by hand there is a place that nobody of theirs reaches on two balls out of three, after a drive on one in seven.
- *Accuracy* (`precise`, `hands`): near level 0 everything lands in a clearly smaller circle. `precise.master` is there for the very best alone: it makes the circle 42% smaller at level 0, 28% at 1, 16% at 2, 8% at 3, and changes nothing at 6 and weaker. With it a plain drive at level 0 lands within a metre of where it is aimed about nine times out of ten sideways, a bandeja within half a metre.
- *Risk* (`nerve`), see above.

Reading and running are the dearest things in points there are, so `legs` is the first dial to turn when a level is worth too much; it also decides how long a rally is.

**A smash that nobody gets to** follows Jesse's reference: bringing it back over the net is rare and leaving over the side (a por tres) is a lot easier. The glass decides that (`CLIMB` and `glassBounceAt` in `physics.ts`), and it treats two kinds of smash differently:

- *A flat ball dies there.* Up to `hard` (10.6 m/s straight into the glass) it comes off as you would expect, and above that it comes off slower the harder it gets there (`dies`). So a flat smash with everything in it drops close to the glass, where it is hard to dig out. Without that it floated back to the net as a gift, and hitting harder made it a bigger one.
- *A ball with a lot of topspin climbs* (`climberOf`, from 90 rad/s). It comes off slower still (`spun`) but shoots up, at most `most` m/s, and it keeps going sideways: slow, so it has time to get to the side fence and little chance to get back to the net. What keeps a por tres near the court is a cap on that way sideways (`glassAlong`): up to about `along` (1.4 m/s) it keeps its speed, and of more hardly anything is left, just like its spin (`curl`). So the harder it goes across, the more of its climb it loses as well (`glassShare`). That is the kick smash. A smash that comes back over the net always has topspin on it.

Only the ball that somebody hits against their own glass keeps its speed, or there would be no boast. Further than 2.5 m from the net every ball out of the air loses pace with each step (`CRAFT.far`: a volley most, a kick least), because it is hit on the way back. **That is what a deep lob lives on.** Without it a volley or a víbora from 7 m back went past the two who came to the net, a lob from the back won 32% of the points at level 0 where a drive won 45%, and the lob nearly disappeared: 7.5% of all strokes. No lobs means no high balls to smash, so look at the lob (`lobs.ts` and `lobalt.ts` from the outside checks) after every change that makes smashes better.

**How hard they hit it.** A kick smash of a level 0 goes about 108 km/h as it stands ready and 134 with everything in it, a flat smash with everything in it 139. At level 5 those are 80, 91 and 98, at 7 and weaker 57 to 80 (`heavy`, `muscle`, `knee` and `roof` in `CRAFT`). The kick has to be that fast for a good player: at 72 km/h, 11 degrees up, it was 0.86 seconds on its way to its bounce, and whoever stood at the net had it out of the air five times out of six. The spin of a kick costs hardly any pace (`SPINS.kick`), and even with its dial at 0 it is no flat ball.

With the best way to hit an easy high ball this is how often it comes back over the net, and how often it leaves over the side, when nobody touches it:

| Level | 1.5 m from the net | 2.5 m | 3.5 m | 4.5 m | 5.5 m | 6.5 m |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 100, 100 | 100, 100 | 97, 93 | 20, 83 | 9, 80 | 1, 74 |
| 1 | 100, 100 | 100, 97 | 49, 79 | 19, 69 | 10, 59 | 4, 60 |
| 2 | 96, 97 | 80, 90 | 47, 76 | 29, 51 | 11, 44 | 9, 47 |
| 3 | 71, 87 | 57, 81 | 33, 57 | 16, 50 | 16, 40 | 10, 33 |
| 4 | 39, 84 | 27, 64 | 16, 44 | 9, 33 | 4, 23 | 4, 20 |
| 5 | 14, 50 | 11, 37 | 4, 26 | 3, 20 | 1, 14 | 3, 9 |
| 6 | 4, 14 | 4, 9 | 3, 9 | 1, 4 | 1, 4 | 1, 3 |
| 7 | 1, 4 | 1, 3 | 1, 3 | 0, 1 | 0, 1 | 0, 1 |

A ball that comes back is 2.5 to 4 m high two metres behind the net, so whoever jumps there gets to the lower ones, and it never reaches the smasher's own back glass. `tests/craft.test.ts` guards all of this. A kick goes to where it leaves over the side by itself (`overSide` and `spotsFor` in `shots.ts`: closer to the middle the more it goes across), for the bots and as the first target on screen. The AI knows the chance of it (`reply.over`) and how the ball leaves (`reply.exit`).

What it is worth, at level 0 up to 5.5 m from the net and with time to spare, on balls from real rallies (`val.ts`): a por tres to the better side goes on to win 72% and one to either side 62%, a hard flat smash through the middle 52%, and what the bots choose 73%; they choose the por tres in one case out of two. From further back it is worth less with every step. In whole matches nobody gets to about 11 por tres a match at level 0, 10 at level 2 and 3 at level 4, and hardly any at level 6; about 5 a match are reached outside at level 0. Somebody who kicks at every chance at level 0, however far from the net, sees one in seven gone at once and one in five fetched; from 3.5 to 5 m that is 39 and 19 in 100, from further back 5 and 10. Judge a smash on balls from real rallies: on easy ones that somebody made up everything looks faster.

**A ball that has passed somebody** (`Kind.Behind`, dials in `BEHIND` in `contact.ts`) can still be boasted: they run after it and hit it on, into their own back glass and back over the net. It is there after the bounce, before or after the glass, for whoever still has the ball at least `past` (0.6 m) behind them when they get to it: no time to get around it. For a boast they don't have to, so they get `reach` (0.4 m) further than for any other stroke. It is the only shot for such a ball. With another way that is more comfortable than `enough` nobody thinks of it, so time never stops for a boast alone when an easy ball off the glass is on its way. It is played with the back to the net (`BLIND`), and what comes back is a high ball that the other pair can smash. The higher it goes the longer it takes, but above the glass is wire: from far away `onGlass` in `shots.ts` keeps it low enough to come off the glass (`UNDER_WIRE`).

Before `Rules.Rescue` a boast was only on offer less than 1.6 m from the glass, for a ball that could be driven or lobbed as well, and there it was seldom the best idea: the four of them played one in a match. At level 0 nobody got to fourteen balls a match that had passed them, bounced, and came by within 1.85 m of them behind their back. Now that is five. This is what the four of them do per match, and it makes a rally up to 0.7 strokes longer (6.7 to 7.4 at level 0):

| Level | Boasts | Over the net and in | Points won after it |
| --- | --- | --- | --- |
| 0 | 21 | 92% | 27% |
| 2 | 20 | 79% | 24% |
| 4 | 15 | 67% | 20% |
| 7.4 | 10 | 55% | 18% |

**After the back glass there are no overheads** (`GLASS_HIGH` in `shots.ts`), however high the ball is: a bajada, a normal stroke (hard, or a soft chiquita) or a lob. And nobody reaches as high there as at the net: `heightOffGlass` in `contact.ts`, 3 m near the net and 2.45 m at the back.

**Where a por tres comes down.** At levels 0 and 2 half of them bounce within 1.4 m of the side of the court and one in ten more than 2 m from it, at level 4 within 1.9 m and nearly one in two. Over 3 m is rare: never at level 0, one in ten at level 4. The top of the way is about 4.4 m high. Before `Rules.Press` it was 4 m from the court, with some at 7. Count it with `wide.ts` from the levels checks: from the bounce that nobody reaches, not from where it goes over the fence.

**A hard ball costs accuracy, whoever it is** (`hardOf` in `contact.ts`, dials in `CRAFT.hard`). It starts to count from 9 m/s at the racket and in full from 17, for everything that is taken out of the air, for `TURF` of it right off the bounce, and not at all off the glass: that is what the glass is for. A volley against such a ball has twice the circle at levels 5 to 0, and a lob gets `lob` on top of that, so at level 0 that circle goes from 1.3 m on an easy ball to nearly 5 m, and a third of them miss. Off the glass there is time, but a ball that comes up low there (`lowOf`, from 0.7 m down to 0.3) is hard to lift: the lob gets up to twice as wide, a drive or a chiquita does not. Without all this the pair at the net had nothing to gain from hitting hard: at level 0 a hard volley won 42 points in 100, because every ball could be lobbed back over them.

**A full volley is a full volley.** `Stroke.through` is how much of a full swing it is (0 at the usual power, 1 at full), and that part takes no pace off for being hurried (`paceOf`) or jammed (`flightTime`). It goes flatter over the net instead (`flat`) and gets a bit wilder (`wild`). So at level 0 a full volley on a ball of 60 km/h or more leaves at about 75 km/h and goes in two times out of three, where a block leaves at 40 and nearly always goes in. What still takes the pace off is a ball below the net, because it has to go up first: `ShotPreview.slowed` is the share of the pace that is lost to that, and the panel says so (`slowSays`).

**A hard ball at somebody** (`jamOf` in `contact.ts`, dials in `CRAFT.jam`) is hard to block because of where it comes, and not only because of its pace. From 10 m/s at the racket it starts to count, in full from 18. It counts most at the feet, a bit less straight at the body without the time to step aside, and least at a comfortable height beside the body; there only the lack of time counts. Such a block has a circle up to five times as wide (at level 8 not twice, because everything is wide there already), and floats back: `flightTime` moves the ball towards the highest and slowest one there is, so the opponents get an easy next ball. Most of them still land in (94 out of 100 at level 0 on a smash at the feet). A good blocker suffers less, and so does whoever lets the ball go by to the glass. It is the same for my own player, for a volley as well as a half-volley, and `feelOf` gives it words on screen. Right after a block of a hard smash the pair that smashed wins 52 to 63 points in 100 at levels 0 and 2, where it once was 33 to 40, and about half at 7.6. The bots aim at the feet of whoever is at the net too (`FEET` in `policy.ts`), and `jammed` is one of the things their estimate looks at.

**Qualities** (`qualities.ts`) are what makes two players of the same rating different: 19 numbers between -24 and 24, in points of an attribute, for the forehand and the backhand, balls before and after the glass, blocking hard balls (from 9 m/s at the racket, in full from 15: a bad blocker's ring is then almost twice as wide), legs, positional sense, and twelve shots apart. They follow from somebody's id and style, so nothing has to be stored and players in old careers have them too; `SimPlayer.qualities` overrules that. Better at one thing is worse at another, weighed by what each is worth in points at their level (`WORTH` and `worthAt`: quick legs count for four times as much at level 0 as at 5, a serve most at 2), so a rating keeps meaning the same. Measure `WORTH` again after every change to what a stroke costs: with the old numbers two pairs of one level could be 6 points in 100 apart, because a hard ball had become hard to block and blocking still counted for little. Whoever is played by hand has none: they are what their training made of them. Opponents find out during a match (`Memory.known`), and the AI aims at what it has found. No screen shows them.

**Old points keep their rules.** `PointPlan.rules` says which ones a point was played by (`Rules` in `craft.ts`): before the wire could hold a ball, with that, with what a level meant in its first hours (`FIRST` in `craft.ts` keeps those dials), with larger circles for the very best (`SECOND`), with blocks that did not mind where a hard ball came (`THIRD`), with smashes that came back over the net from anywhere (`FOURTH`, and `Physics.climbs` is false), with softer smashes that floated back off the glass and points that ended when the ball left the court (`FIFTH`, `CLIMB_BEFORE`, and `Physics.outside` is false), with hard balls that good players lobbed back at ease, a por tres that flew far from the court and a wire that held a good rulo nearly always (`SIXTH`, and `Physics.close` is false), with people who ran out of the court after half a second and a wire that held a rulo at full power as well (`Physics.doubts` and `Physics.springs`), with people who waited a second after the hit, also when they were steered (`Physics.lured` is false), with balls that were lost once they had passed somebody (`Physics.rescues`), and as it is described here (`dialsOf`). Everything that works out what somebody can do gets the rules of the point. Change something that decides how a stroke goes, and saved points no longer end the way they did: give it a new number there.

**Side spin belongs to the arm** (`Skills.hand`, `Stroke.hand`, `setSpin`). A right-hander goes around the outside of an overhead, so a víbora and a bandeja turn against the clock seen from above, wherever they are aimed: a little to the left through the air, and off the back glass to the right, the side of the racket. A serve is cut from the outside in and turns the other way. For a left-hander everything is mirrored.

**The side fence.** When a ball that has bounced gets to the wire, two things can happen (`wire` in `physics.ts`). Either it springs well off the fence, with a little chance in it, and can be played. Or the wire holds it, and then it drops straight down. The chance of that is `holdOf`, hardly more than 0.4 for the best ball there is (`HOLD`; 0.85 before `Rules.Press`, 0.55 before `Rules.Spring`), and it is made by whoever hit the ball: a lot of spin off the racket (100 to 320 rad/s), firmly into the wire but not too hard (3.5 to 8 m/s, and less again from 7 to 10: `HOLD.springs`), and into it and not along it. `Flight.hold` is the chance, `held` what happened and `wireT` when. Everybody who waits for the ball counts on it coming back, so when it drops, nobody can touch it sooner than their reaction time after that (`findContacts`); the AI knows the chance beforehand (`reply.dropped`). Whoever can take the ball before it gets to the wire does that rather than wait and see (`Contact.gamble`, `WAIT_AND_SEE` in `policy.ts`), and then nothing drops. `Physics.holds` is false for a point from before 26 December (`Rules.Before`), and then the old wire is used, which sent a ball anywhere, with the old prices of power.

**The rulo** is the overhead for that fence: an easy swing with much topspin, short and across the court, which everybody sees coming. `SPINS.rulo.least` is the topspin that it has at 0 on its dial, because without any it is no rulo. From the usual swing to a bit above that, with the usual spin or more, from at least a metre and a half on the other side of the middle, the wire holds four in ten of all tries at level 0 and a third at level 2, and from the side where it is aimed never. It takes spin, so a level 4 gets one in six of them to drop and a level 5 one in ten, more with full topspin, and a level 7 hardly any. The opponents get to more of them than that before the fence. Harder is not better without end: at full power, short and wide, it goes into the wire so fast that it springs off more often. That one wins 54 points in 100 at level 0 on every high ball up to 6 m from the net (77 before `Rules.Press`, 63 before `Rules.Spring`), about as many as a hard flat smash through the middle; what the bots choose on the same balls wins 69. The same rulo on every high ball wins about half of the matches between equals, so it asks for the right moment.

**Out of the court.** A ball that has bounced and leaves over the side fence, or through the gate beside the net (`GATE`: a metre on either side of it, `GATE_HEIGHT` high), is still in play until it bounces again or gets to the end of the free floor (`OUTER_WIDTH`, `OUTER_LENGTH`). Over the back it is over at once, as in the rules. `Flight.leftT` is the moment at which it leaves, and `touchOutside` in `physics.ts` has the rules out there: a ball that comes from outside has to get in over the fence or through a gate, and bounce on the half of the opponents first.

- **Whoever runs after it** goes through their own gate (`Body.out` says that somebody is outside; `around` in `movement.ts` makes the way with one corner in it, and `timeToReach` and `bodyAt` both use that). Outside there is no net, so they may run on past it, beside the half of the opponents: nothing in the official rules forbids that. Without a finger on them they go along with the ball to the glass first (`alongWith`), and turn and run half a second after it got there (`DOUBTS` in `physics.ts`, `Contact.off`), when they see that it goes over the fence. Whoever is steered goes when they like. **The film shows exactly this run** (`approach` and `chase` in `src/match/film.ts`): when the engine waited a second and the picture did not, people stood at the ball in time and let it drop. Whoever cannot make it stops inside at the fence, two metres or more from where it lands. On the other side of the court nobody gets there.
- **They take it at the hip** (`Kind.Outside`), with two shots: straight and low through the gate, or a lob over the fence. `gateAim` finds the place nearest to a target that a straight line through the gate leads to. From past the net (`Contact.past`) or from right against the fence there is no such line (`gateOpen`), and then only the lob is left. `STRANGE` is what it costs to hit a ball out there, and `ON_THE_RUN` the share of their pace that is left. Whoever fetches one gets back into the point, and still loses it two times out of three.
- **A por tres is past them before they can swing.** Off the glass nobody hits a ball that still goes up faster than `SHOOTS_UP`, and `lateFor` is the time somebody comes short for a hard ball out of the air: over their head, at the knees far back, and at arm's length (`LATE`). Before this the bots touched 85 to 97% of the balls that would have left.
- **The computer players know it beforehand** (`reply.ts`): `over` is the chance that a ball leaves and that nobody fetches it. A sloppy swing makes it smaller (`HAZE`, `SLOPPY`), and in `policy.ts` it counts twice, once more from a half up, because a sure por tres is worth more than two doubtful ones. `estimateIn` counts with the fence and the gate.
- Points from before `Rules.Outside` end when the ball leaves the court, as they did (`Physics.outside`).

**The volley** is one stroke with a dial from a drop (-1) through a block (-0.5) to full (1), see `PUNCH`. `block` still exists, and so does a `drop` out of the air, for points that were played before; nobody can choose them any more. A choice without `spin` is one from before there was a dial, and `plainStroke` plays it exactly as it went (with side spin that followed the target instead of the arm), so old matches keep their rallies. **Always give `spin`.**

`px = NaN` leaves the position to the player's own judgement. `r.wish` sends a player somewhere while their partner plays the next ball.

**A change of mind.** `r.turn(seat, at, x, y)` sends a player whose pair has just hit somewhere else, from `at` seconds after that hit. `Body.since` is the moment the numbers of that body belong to, and `bodyAt` takes it into account, so nothing else has to know. Chances for the other pair that have gone by before `at` are closed, because time has passed. `r.line` (net, middle or back) and `r.landX` say where the hitting pair is going; `usualLine` in `src/match/options.ts` turns them into a spot for one seat. The AI does not use this: it decides once, at the hit. On average that is as good as the best of the three lines, a place 1.5 metres to the side costs 6 points of chance.

**Somebody who is steered.** `r.steer(seat, at, x, y, pace)` is the same for a player with a finger on them, and may be asked many times for one ball, also when that ball comes to them. Set `r.steerable` to their seat before the point (-1 is nobody), so the rally remembers the ball in the air (`r.ball`) and the way that was run (`r.trail`). `pace` is the share of their speed they use (`Body.pace`), 1 when it is left out. Three things are different from `turn`. A steered body doesn't glide on when it turns, it only keeps the speed it already has in the new direction: otherwise zigzagging would be the fastest way to run. What the player can still do with the ball is looked up again after every change (`r.chances`), from where they are and with the time they have already been within reach of it (`reachedAt`), so whoever gets there early is as well prepared as somebody who ran there in one go. And when nothing is left, their partner tries from where they are (`rescue`), with `RESCUE` seconds lost. `r.claim(seat, at, from)` is the other way around: the steered player takes the ball of their partner, who makes room. Without `steer` not a bit of the engine changes, so the balance, the puzzles and the AI know nothing about it, and the AI never steers.

`play(choice)` does five things: everybody moves to the moment of contact, the launch gets this player's error, the ball flies until it is dead, the hitting pair recovers, and the other pair decides who takes it and how.

What decides how soon somebody can move is all in `readDelay`, `followDelay` and `recoverDelay`: how readable the shot is, whether they were still running when the ball was hit (`CAUGHT`), and whether they expected it on that side. `readiness` in `rally.ts` decides the last one from two things: where this player usually aims (`r.aims`, shares of left, middle and right, which live on from point to point), and the hole the pair itself leaves at that moment, because everybody sees that one coming. `surpriseOf(r, choice)` in `preview.ts` gives the result for one choice: below 1 they expect it, above 1 it surprises them. Of `me`, only the balls in key points are remembered: nobody should be read for what the AI did with their racket.

Set `r.history = []` before `start` to record every stroke (`StrokeRecord`): bodies with their targets, launch, seed and result. `simulate(new Flight(), physics, team, launch, new Rng(record.seed), serveBox)` gives the exact path again with all bounces, and `bodyAt(body, legs, t, out)` gives every body in between.

**Rackets.** `SimPlayer.racket` changes three things and nothing else: the pace of every shot by its share of `SWING` and the spread of every shot (both in `skillsOf`), and how much a late, low or hard ball costs (at the end of `gauge`). The evening decides how much of it is left (`src/sim/racket.ts`): a wet face grips less, so control counts for less, and wind, wet, cold and fast turf make a big sweet spot count for more. Power needs no rule, because a dead ball takes the smash away by itself; `tonight` describes that for whoever has to choose. The AI, the ellipse on the screen and the analysis use the same numbers. Without a racket not a bit of the engine changes, so a new racket leaves the balance, the puzzles and the policy alone.

**Signatures.** `SimPlayer.signatures` is a list of plain numbers (`Signature` in `types.ts`); the engine knows none of them by name. `flairOf` (`src/sim/signature.ts`) rolls them into one `Flair`, or into `null` without any, and then not a bit of the engine changes. What it touches: every shot's spread, pace, spin, reading and recovery (`skillsOf`), where a miss goes (`dip` in `perturb`), what a kind of ball costs (`gauge`), arms and legs (`legsOf`), the hand during a rally (`strainOf`: how long it is, how big the point, which side the last ball went to), how opponents lean (`readiness`), doubt with the partner (`doubtOf`) and what somebody knows and sees (`context.ts`, `blurFor` in `src/match/read.ts`). `signaturesOn` turns the weather into a steadier hand before the match. The preview, the analysis and the AI go through the same functions, so nothing has to be told twice. A new kind of effect is a field in `Signature`, a field in `Flair` and one line where it matters.

## What the screen may show

- `listOptions(r)` and `legalShots(contact, isReturn)`: the shots that make sense.
- `previewShot(r, choice)`: path, spread ellipse and chance to land in, from the launch, error and flight code of the real stroke, how much of the rest is for the net and for the fence behind the service box, and how often the wire will hold it (`drops`). The path does what is more likely at the fence. `fenceEdge(r, serve)`: from where in the box a serve bounces on into that fence.
- `bodiesAfter(r, choice)` and `arrival(r, bodies, player, x, y)`: who can be where, and when. This is the function that decides who reaches a ball.
- `search(r, options, seed)`: rollouts with common random numbers, for the analysis afterwards. Run it in a worker. `weakSpots(r)` adds, for every shot and swing, the place where their best answer is least comfortable (about 10 ms). Use `asKnownBy(ctx, team)` so nobody is blamed for what they could not know.

## How it is built

| File | What it does |
| --- | --- |
| `court`, `physics` | Dimensions, flight, spin, bounces, and every rule about where the ball may go |
| `movement`, `contact` | How bodies run, and which balls they reach in time |
| `shots` | The shots, and how skill, trouble, risk, nerves and tired legs become error |
| `craft`, `qualities` | What a level does to arms and eyes, by which rules a point is played, and what makes people of the same level different |
| `formation`, `rally` | Where pairs stand, and the point as a series of decisions |
| `context` | Everything that stays the same during a point: players, plans, and what each pair has noticed about the other |
| `reply`, `policy`, `policyWeights` | How the AI foresees the answer and chooses. The weights come from `npm run train` |
| `players`, `levels` | Attributes, talent per style, styles and ways of thinking per level |
| `score`, `markov`, `rating` | Scoring, exact win chance and leverage, the rating formula |
| `match`, `rollout`, `bots`, `preview` | Whole matches, looking ahead, test players, and what the screen shows |

After a change to physics, movement, shots or formation: `npm run train`, then `npm run calibrate`. The full run takes about an hour and writes `docs/BALANCE.md`; `-- --quick` or `-- --only=gap,bots` prints a rough answer in minutes.

## What moves what

| To change | Turn |
| --- | --- |
| What a level is worth | The slope in `attributeLevel` (`players.ts`), and `CRAFT.steady`: the share of `SLOPES` that counts for the level itself. Speed and reading the ball are dear, spread and pace less so, and the price of tricky shots, risk and hard balls is almost free |
| What a level looks like | `CRAFT` in `craft.ts`; look at it with `portrait.ts`, `rings.ts`, `acc.ts` and `gap.ts` from the levels checks |
| What a hard ball costs whoever does not leave it for the glass | `CRAFT.hard` (`lob` on top for the lob), and `CRAFT.low` for a lob from low off the glass. Look at the circles with `ring.ts`, at what hard volleys win with `net.sh`, both from the levels checks, and count the lobs |
| How well a hard ball at somebody is blocked | `CRAFT.jam`; look at who wins the point after the block with `how.ts` from the levels checks |
| How different people of one level are | `CRAFT.quality`, `quick` and `sense` for what a point of a quality does, `MOST` and `TENDS` in `qualities.ts` for how many there are. After that measure `WORTH` again, and then the styles. `luck.ts` says how far apart people of one level are: 2.3 points in 100 for a pair |
| What good choices are worth (the strong bot) | How well the AI foresees the answer (`reply.ts`): compare its forecast with `findContacts` before turning anything else. After that how much it misjudges (`mindOf`) and how much court players cover (`movement.ts`) |
| Rally length | Reaction and running speed against the spread (`SPEED_SIGMA`, `LIFT_SIGMA`, `AIM_SIGMA`); a longer pace range per shot shortens the rallies of strong players |
| What one attribute is worth | `SLOPES` in `shots.ts` |
| What spin is worth | `SPINS` in `shots.ts`: `cost` and `soak` for what it asks, `HEAVY` for what it does to their answer. Best at the usual amount on average, and at the ends of the dial in some positions |
| What a risky shot costs | `DIALS` and `dear` in `shots.ts`, and `CRAFT.nerve` for how much less a better player pays. Then the last rows of "One-trick players" (`-- --only=habits`): one way of playing a ball that wins by itself shows up there, and nowhere else |
| How often a ball that left over the side is fetched | How long after the glass they set off (`DOUBTS` in `physics.ts`: 0.1 second more or less moves 7 of 100 kicks by hand between gone and fetched), how soon they can start (`readDelay`) and the free floor in `court.ts`; `STRANGE` and `ON_THE_RUN` in `shots.ts` for what comes of it. Count with `os.ts` from the outside checks |
| Whether the AI takes a ball out of the air | `IN_THE_AIR` in `policy.ts`, on top of what `npm run train` finds |
| What a racket is worth | `STEP` and `MODELS` in `src/data/rackets.ts`; which shots power helps: `SWING` in `shots.ts` (it pays through volleys and the ball that leaves the court); what the evening does to it: `gripOn` and `strayOn` in `racket.ts`. Then `npm run calibrate:rackets` |
| What a signature is worth | Its `gains` and `costs` in `src/data/signatures.ts` (the report tells them apart, and an effect grows about in proportion), and `STRONG_BY` in `src/data/kit.ts` for how much a strong point matters. Then `npm run calibrate:signatures` |
| How often a smash comes back, or leaves over the side | `CLIMB` in `physics.ts` for all levels: `hard` and `rest` for the way back, `lift` and `spun` for the side, `along` for how far from the court it comes down. `CRAFT.heavy` and `muscle` per level, `CRAFT.far` per distance |
| A pair of the friendlies that is not an even match | `form` of its players in `src/data/cast.ts`, at level 0 and at level 8; `form.py` from the levels checks plays the whole match sheet and says what to add |
| A style that wins too much | Run `tune.py` from the levels checks, which finds them all at once at levels 0 to 7.4. It turns its `talent`: one number for the middle of the ladder and one per level, because a smash is worth more among beginners |

Weigh every change with a few thousand points per number: 1,600 matches still leave 1.3% of noise on a win rate, and the strong bot about 1.5%.
