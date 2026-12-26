# Architecture

How the match you play is put together. The engine has its own page (`docs/ENGINE.md`), and so have the team and the career.

## Layers

Each layer only knows the ones above it.

| Folder | Job | May not |
| --- | --- | --- |
| `src/sim` | The engine | know about anything else |
| `src/match` | One match as a series of decisions, what can be read from the court, the analysis, the words | touch the DOM or Three.js |
| `src/data` | Names of shots, styles and tactics; the opponents and what people look like | contain logic |
| `src/view` | The court, the players, the camera, the layers on the court | know the rules or the score |
| `src/audio` | All sound, made with Web Audio | know why something sounds |
| `src/app` | Which screen is open, leading a match, saving, settings, workers, new versions | draw |
| `src/save` | The three careers, and saves as a file | know how a career works |
| `src/puzzles` | Find the best shot: the set, the rating, the answers (`docs/PUZZLES.md`) | know about screens |
| `src/players` | Where people come from (`docs/REAL_PLAYERS.md`) | decide who is needed |
| `src/offline` | The offline copy, a script of its own | import anything |
| `src/ui` | The interface, in Preact; the career in `src/ui/career` | calculate anything about padel |
| `src/team`, `src/career`, `src/story` with `src/content` | See their own pages (`docs/TEAM.md`, `docs/CAREER.md`, `docs/STORY.md`) | |

## One match, step by step

1. `begin(file)` in `src/app/state.ts` starts or resumes a match. **This is the way in for every other part of the game.** A `MatchFile` is a title, an optional `look` for me, a `SessionSave` and the finished judgements. `newSave(setup, me)` makes the save from any `MatchSetup`; names and faces follow from the players in it. A match that belongs to something else takes a `Host` as second argument: it says where the match is kept, where leaving goes, and what the button under the analysis does. A match without a host is a friendly and lives under `match`.
2. `Session` (`src/match/session.ts`) plays the engine. `skip()` runs to the next key point and returns the points in between. `begin()` starts the key point. From there the session goes along with a clock: `due` is the film time at which something happens next, and `tick(t)` says that the clock has come there; it answers true when time has to stand still. `moment()` says what is going on: the rally runs (`run`), I can hit the ball (`shot`), or the point is over (`done`). At a `shot`, answer with `play(choice)`, `letGo(when)` or `leave()`; while it runs, `steer(t, x, y, pace)` sends me somewhere, at a share of my speed; close with `finish()`. `run()` goes on to my next ball without anybody steering, for tests and tools.
3. Every stroke is added to a `Film` (`src/match/film.ts`): exact flights, contacts and runs against a clock. `ballAt(film, t)` and `place(film, seat, t)` give any moment of it.
4. `Play` (`src/app/play.ts`) leads: it hands films to the director, goes along with its clock (`clock`, a `Live`), and keeps the signals the interface draws. Phases: `montage`, `stakes`, `live`, `tell`, `shot`, `ending`.
5. `Director` (`src/view/director.ts`) runs the clock and the picture. It reports through `director.on` (`freeze`, `over`, `end`, `hit`, `trick`, `next`, `mark`, `step`, `drag`, `steer`) and never decides anything about the match.
6. **The rally runs, and time only stands still when I can hit the ball.** That is once per ball, `LEAD` seconds before the first moment that is worth it (`worthWaiting` in `src/match/options.ts`): a way to take it that I would hardly reach is skipped when a later one is a lot better. There I choose which shot, where, how hard and with how much spin, or I let the ball go by, and time stops once more at the bounce or the glass. With the two joysticks the shots come first, as a list (`Decision.picked` in `play.ts`), and where, how hard and how much spin after that. The shot that is ready is `startChoice` in `src/match/read.ts`: the comfortable ball, the plain shot through the middle, and when they would put that one away the first usual target or shot that they can't. About 32 stops in a match.
7. **Running** is `Helm` (`src/match/helm.ts`): it turns what a finger does into places to run to, as few as possible, because each of them is kept with the match. There are two kinds of controls (`settings.controls`, `twoSticks` in `play.ts`).
   **Two joysticks** (`sticks`, the usual one): the left half of the screen runs, the right half looks around, and each stick comes to where the thumb lands. How far I push says how fast I go, in three steps (`paceOfPush` in `director.ts`). While nobody touches the left one I walk at `WALK` of my speed to where I would go by myself (`stroll` and `Session.way`), asked once for every ball and every time the stick is let go. For my own ball `way` tries out what I could still do with it at that pace (`meet`), and goes faster when a walk is too slow. The numbers in `r.contacts` can't tell that by themselves: they say what I can do if I run for it from now on.
   **Push anywhere** (`touch`): push anywhere on the court and I run that way for as long as I push, hold still and I stand still, tap and I run to that place. Whoever lets go stands still until the next hit, unless the ball is theirs: then they go and get it. Without a finger I run where a sensible player goes: to my own ball, and to the usual line (`usualLine`) after ours. A match in which nobody touches the court is the match the engine would have played.
8. **The film runs a little ahead of the clock.** What the others are going to play is made at the hit before it (`foresee`), so the film can show them running for it. While I run, their stroke is taken back and played again with me somewhere else (`shootAgain`): the ball stays the same, what everybody does afterwards may change. `SURE` seconds before they hit they look once more and may choose something else (`reconsider`), if I was steered; after that I can fool them. Whether that ball has won the point can still depend on me, so nobody hears about it before it has been hit (`keepQuiet`). They never switch to a moment that is earlier than the one they were running for, because then they would have to jump. **Whatever changes in the film, what was on screen a moment ago stays as it was** (`tests/session.test.ts` guards that): for what is left the `Troupe` compares the two at that moment, and lets a body slide to where it is now.
9. **My ball and my partner's.** When I run away from my ball my partner tries to get it (`rescue` in the engine). When I run to theirs and could hit it well (`tempt`), time stands still for that too, with a button to leave it to them. For somebody new that starts together with the other choices (`simple`).
   A ball that nobody gets, because it goes out or is too good, belongs to somebody as well (`chase` in `film.ts`): whoever gets there first runs for it as for any other ball, the other one covers, and the point is over at the moment that everybody can see it (`film.over.at`). Me too, unless I steer myself (`Session.chaser`, `Session.place`). Until that moment nothing on screen may look different from an ordinary ball.
10. **Where to stand for an overhead**: `under` (`src/match/overhead.ts`) gives the place where a lob comes down through 2.6 metres. Anywhere within a metre of it an overhead is possible on 98 balls in 100, and two and a half metres away on fewer than half. It is only shown for a ball that comes to me.
11. After a key point `lab` (`src/app/lab.ts`) sends its decisions to workers, so the analysis is mostly ready when the match ends. It judges the ball and the shot, and not yet where I went.

**Between the points I play** a match only shows what is worth watching. `Session.skip` plays the points, `worthOf` (`src/match/worth.ts`) judges the film of each: the length of the rally, balls that somebody only just brings back (`isSave`: hardly any comfort, or a run of almost five metres), a trick, and how it ends. It never looks at how hard anything was hit, because beginners have rallies and saves too. A point that somebody gives away counts for less, so it takes a long rally with a save or more to get on screen. `montageOf` shows the best one from `WATCH` on, from the stroke where the best of it starts and with the cinematic cameras, and its line says what to look for, not how it ends. When none is good enough nothing is shown: the points are booked and the next key point starts with a small line about what went on (`meanwhile`). Who wins these points has nothing to do with any of this. Measured in 48 matches at four levels: 8 or 9 scenes of about ten seconds in a match, and three or four times straight on. After a change of the engine, count again: about a fifth of the points should be worth it.

## Data formats

All plain JSON. `NaN` (the engine's "go where you normally go") is stored as `null`: use `packChoice` and `unpackChoice`.

- `SessionSave`: the setup, my seat, the match state before the current point, the open point, all key points, the win chance after every point, the tally.
- `PointLog`: one key point as the state before it plus a list of steps. A step has the choice, and what I did while that ball flew: `lead` is where I went by myself when that is not where the engine would send me, `steer` every place I was steered to as `[seconds after the hit, x, y, pace]` (without a pace it was at full speed), and `claim` that I took the ball of my partner, after how many of those, and where they were then. Points from before I could be steered have `moves` or a `wish`, or a place in the choice itself, and still replay. A match that is opened halfway starts with the last ball being hit once more, so what I did during it is dropped. `rewind(setup, me, log, i)` rebuilds the rally before step `i`. It throws when the engine has changed too much; callers must catch that.
- `Judgement`: my choice and the best one, each with its value and what followed, the loss, its uncertainty, the label.

Saved in IndexedDB by `src/app/store.ts` as `{ version, at, data }` under a key (`match`, `settings`, `career-1` to `career-3`). **To change a saved format, add a step in `src/app/migrate.ts`.** A new optional field needs no step. A `SessionSave` is in `match` and in every place of a career in `LIVES` (`src/save/file.ts`), so changing it takes a step for both.

**The game can be open twice**, for example installed and in a tab. Every write looks first, in the same step, whether the entry is still the one this window last read or wrote. If not, `put` writes nothing and answers `elsewhere`: open it again and tell the player. `get` and `openCareer` make an entry yours, `getEntry` and `viewSlots` do not. `putEntry` writes over anything, so only after the player said so. When the game comes back into view, `lookAgain` in `state.ts` checks before the next decision; `lookAtCareer` in `career.ts` does the same for a career, and goes to the front page.

## The career on screen

`src/app/career.ts` leads a career: it holds the open one, and has one function for every button. The screens in `src/ui/career` only read the career and call those functions.

- **Every step goes through `step()`**: the story follows (`followStory`), the news is collected (`readNews`), and the career is saved. `note()` and `keep()` are for what is not a step: a draft, a running match, a shout.
- **`career.desk`** (`src/career/desk.ts`) is what the screens still have to show or finish: the page to read (`page`), the news of the week, the line-up being made, the study of the running match, how far you are in the break. It is saved, so the game opens where it was put away. The logic never looks at it. A new field is optional and needs no migration.
- **`Career.tsx` picks the screen** from `desk.page`, then from the phase: `Week` and the tabs in `tabs.tsx`, `LineUp`, `Day` with `Bench`, `Cup`, `Break`. `Special.tsx` is the match against The Mirror, `Read.tsx` has all pages to read, `people.tsx` the slips about somebody, `parts.tsx` and `words.ts` what they share.
- **Your own match** starts in `walkOn`: it is kept in the place that `LIVES` names, and the result is booked with "Go on" under the analysis.
- **The last own match** stays in `desk.mine` with its analysis; `lookBack` opens it again and books nothing.
- **First names** come from `shortIn` or `callNames`, with everybody who is on that screen, so two people with one name stay apart.
- **A quick second tap** on a button that has just appeared is ignored (`src/app/taps.ts`). A script that taps has to wait half a second between two screens.
- **A team-mate's match** is a `BenchMatch` (`src/team/watch.ts`) with only its shouts saved. `highlightsFrom` finds the points worth seeing, `filmOf` (`src/app/highlights.ts`) turns one into a `Film`, and `stakesFor` says what it is about. In `Bench.tsx` a scene of the kind `run` lies between two of them (`upTo`): the score and the run of play go by, so nothing jumps. The signal `bench` in `src/app/career.ts` tells the sound that there is a match to watch, what it is doing, and whether to cheer. The story afterwards has the same graph as your own analysis (`Chances` in `Graph.tsx`).
- **Reaching level 1** has a page of its own (`{ kind: 'top' }` on the desk). `turnPage` puts it after the report of the match that did it, and `src/career/summit.ts` looks back on the career. The choice of a signature comes after it, and the career goes on.
- **Engine work that takes a while** (other courts, estimates for the line-up) runs in a worker through `src/app/backstage.ts`.
- **Rackets** (`Rackets.tsx`): `RacketPick` is the choice above a match, in `LineUp`, `Cup` and `Special`; it is not there as long as you only have the loaner. The bag, the shop and the workshop are one page that can lie on top of any phase (`shopping` in `src/app/career.ts`), from the tab "You" or from that choice. `ShopNews` is the notice in the week, once for everything you can have and have not looked at (`desk.offers`). A racket has the shape of its kind and its own colours, in the shop and on court: both use `headOutline` (`src/view/racket.ts`), and `bodyIn` puts it in my hand.
- **Signatures** (`Signatures.tsx`): `Choose` opens by itself when a new level has been reached and can be put off (`desk.later`); then `SignNews` waits in the week, in the break, above every match and on the tab "You", and it says which one you just took. `SignPick` is the choice above a match, next to the racket. During a decision `signsAtWork` (`src/match/signs.ts`) plays the same ball with and without each signature, with the legs that belong to it, and names only those that change something (a price that is the same on every ball only next to what it buys); `Decision.signs` puts them under the shots.

Rules for the look: orange is us and the one main button of a screen, blue is them, yellow is something to decide, green and ball yellow are good. Nothing below 13 pixels, nothing to tap below 44.

## The phone around the game

- **The back button** (`src/app/back.ts`): everything that can be left puts its way out on a pile with `useBack(go, layer)` (`src/ui/back.ts`), and the history of the browser gets as many steps as the pile is high. Back leaves the topmost thing; on the front page it closes the game. `Top` and `Slip` do this by themselves, and `UP` in `src/main.tsx` says it for each screen, so **a new screen needs a line in `UP`** and something new on top of a screen needs `useBack`. In a match back opens the menu, because a match is not left by accident. Chrome skips steps that were added without a touch in between, so pressing back many times in a row can close the game. Nothing gets lost by that.
- **The screen stays on** (`src/app/awake.ts`) while a match is on court, until nobody has touched the phone for four minutes.

## Learning the game

- **The trial evening** (`src/career/trial.ts`) is the first match of somebody who has no career and has not learned to play yet (`schooled` in `settings.ts`): one super tiebreak against Cor and Hennie, my serve first. `career.trial` is there until it is played or skipped, `Trial.tsx` shows it, and nothing is booked. From the settings on the front page it can be played again as a friendly (`playTrial` in `state.ts`).
- **Lessons** (`src/match/lessons.ts`) wait for a ball that shows what they are about. There are no prepared positions, so a change to the engine cannot break them. At most one lesson per decision, the first in the list that fits and is not in `settings.seen`. It counts as seen once the decision is made, so closing the game doesn't lose it. A tap on a shot replaces it with what that shot is for. They are told in every match, not just in the trial. Add one by adding an entry; keep the ids.
- **A guided match** (`MatchFile.guided`) starts with an almost empty screen. `play.shows(extra)` says whether a part is there yet: it comes with the lesson of the same name. Until `power` has been told, time only stops for the easiest way to take a ball (`Session.simple`), so there is nothing to let go by. Until the lesson about balls that are too easy for them, a dangerous ball stays selected: it needs one to point at. A first friendly is guided as well.
- **Something new while the ball is in the air** (`STOPS` in `lessons.ts`) stops time once to tell about it, with "Go on": how to run (`sticks` or `steer`, for the controls that are on), at the first ball that goes to them after the lesson about aiming, and where to stand for an overhead (`under`), at the first lob that has a place for it. Everybody gets those two, also who knows the rest, and whoever changes the controls gets the other one as well. A lesson about something that only shows once a shot has been picked waits for that (`BEFORE` and `held` in `play.ts`), and is not marked as seen when it never showed.
- **Whoever played before there were lessons** gets them all marked as seen (`loadSettings`).
- **The "?"** opens `src/content/help.ts` for that screen. For a match it has four short pages (`PARTS`), and leaves out what is not on screen yet (`needs`) and what belongs to the other controls (`only`). Anything new on the court or in the panel needs an entry there. The hint that shows by itself the first time stands there as well.
- **The first career** (`desk.first`) gets Scout in week 2 and Together in week 3 (`inReach` in `Week.tsx`).
- After a change to the engine: `tests/lessons.test.ts` plays eighty trials, and says whether the lessons still come up and the match can still be won.

## Careers and files

- `src/save/careers.ts` holds three careers. `viewSlots()` says what each slot shows: `empty`, `ready` with a card, or `newer` or `damaged`, which must never be overwritten without asking. `openCareer(slot)`, `keepCareer(slot, career)` after every step (look at the answer, see above), `removeCareer(slot)`, also before another career goes into a slot that is in use. A running match that can no longer be opened starts again, and the rest of the career stays: the slot then says `restarted`.
- A file is any selection of the entries on the phone as JSON (`src/save/file.ts`). `unpack` opens every save in it before it says yes, and an old file goes through the same migrations as an old save. `careerToFile(slot)` makes a file with one career; `careersIn(saves)` gives the careers in a file, for any slot.
- The settings on the front page save and load everything at once (`src/save/backup.ts`). Settings stay out of the file: they belong to the phone.
- `unsaved` in `store.ts` is true when the phone refuses to save. The front page, the match and the settings say so.

## Offline and new versions

- The build ends by listing every file of the site with its hash in `sw.js` (`tools/offline.ts`), so a new kind of file is offline by itself. Each version is kept as one complete set, and is refused when a file is not exactly what the build made.
- The game always starts from the copy on the phone. `src/app/update.ts` looks for a new version at the start, on the front page and when the game comes back into view. **It reloads the page only on the front page with the settings closed**, never during a match or an analysis. A new screen is safe by itself, because only `home` counts.
- The previous version stays on the phone for a tab that is still open.
- With `?lab` and with `npm run dev` there is no offline copy.
- The version in the settings is the moment it was put online (`document.lastModified`).

## Coordinates

The engine: x across, y along with our side negative, z up. The scene: x the same, height is y, and our side is towards the camera (positive z). `toScene` in `src/view/space.ts` is the only place that converts. Seats 0 and 1 are us, 2 and 3 are them.

## The look: Floodlight

A night match on glowing blue, like a sports broadcast that belongs to a club bar.

- **Colours**: court `#1452d8`, night `#050b16`, panels `rgb(6 14 30 / .9)`, text `#f3f6fb`, soft text `#a9b9d3`. Orange `#ff5a36` is us and the one main button. Blue `#5b8cff` is them. Yellow `#ffe14d` is the target and what is at stake. `#e6f23c` is the ball and a point won. All are variables at the top of `src/ui/style.css`.
- **Type**: Barlow Condensed 600, 700 and 800, in the repository. Nothing below 13 px.
- **Shape**: slanted ends on the score, the moment and the main button. No rounded cards, no shadows, no gradients except the fade behind text over the court.
- **On court**: every colour has one meaning. Yellow is my ball: its path, the target and what I aim at. Green light is floor they hardly get to, brighter when it is more open. Orange is me: while the rally runs there is a ring around my feet, with an arrow to where I push or, without joysticks, a dot where I tapped (`Guide` in `src/view/guide.ts`). The yellow circle on our side is where to stand for a lob (the first six say "Overhead"), and the ball is there when the outer ring meets it. Red light is floor we leave open, and the orange line is where I ran: both only show in the analysis of a point from before I could be steered (`focus` in `Layers`). The part of my spread that is out is striped red, and so is the net where the ball may hit it: brighter when that happens more often (`low` in `Layers`). For the first six decisions the word "Open" stands on the biggest patch. The path after the bounce is dashed, and shows from the moment spin is there to choose, because that is what spin changes. None of this is seen in the mirrors.
- **The list** (`List` in `Match.tsx`) is what comes first with two joysticks: every shot with a few words, ways to wait for this ball in outline, and "Leave it to" my partner. One of them is marked "Safe" (`startChoice`, if it `isSafe`), and comes with its own target, because in the middle the same shot may be a gift. After asking the coach it says "Coach" at theirs instead. Nothing is drawn on the court yet. A pick shows the target with everything set, so a shot takes two taps, and the bar with its name or the back gesture leads back. Only what can be played is listed: what can't, and why, is only in the row of the other controls. A serve and a ball with one way to play it skip the list.
- **During a point the picture belongs to the court** (Jesse). No names and nothing about anybody: the others and what they are known for stand at the top of the menu (`others` in `play.ts`). The score is one line with this game and the games (`slim` in `Score.tsx`), and the whole board comes back between points. Of the views only the button of the one I look from shows, which unfolds into all four. The two buttons are half see-through. "Your ball" is small, and that a ball is for my partner is only said the first four times.
- **No percentages at a shot** (Jesse: they make it boring): the ring holds nine out of ten balls, so its size and its red part tell how safe it is, and the net has its own red. What the picture cannot say stands in the panel, in words (`Decision.warning`). "Chances in numbers" in the settings brings the numbers back, for testing.
- **Yellow arrows down on the side fence**: there the wire may hold the ball, so that it drops (`src/match/wire.ts`). One arrow is seldom, three is about half the time or more, and none is hardly ever. For a rulo the panel says it too, with the one change that would help most: `fenceSays` tries them, so its advice is true. When the wire does hold a ball, a ring shows on it (`Mark.held`), the fence sounds deeper, and a point that ends that way is called "Down the fence!" (`finishOf`: `dropped`).
- **The low views turn towards the target** (`aimedAt` in `director.ts`), so a ball aimed at the side fence is in the picture. Not while I drag it, or the floor would run away under my finger.
- **How to hit it** is two sliders on every shot, power and spin (`Dials` in `Match.tsx`), each with a small mark at the usual swing and a number for what it does: km/h, and how high the ball still comes off their glass (`riseOf` in `film.ts`). One line under them says what the last one you touched does (`POWER_TEXT` and `SPIN_TEXT` in `src/data/shots.ts`).
- **Views**: there are four, from behind, from just behind my head, from above and through my own eyes (`director.view`, remembered in the settings), with a button on screen during the whole key point. `src/view/camera.ts` fits each of them to what the interface leaves free, and on a short screen the camera from behind comes down so the court keeps filling the width. The two low views stay with me while the rally runs (`nearby` in `director.ts`): they look up for a high ball (`lookUp`), aside for one that would leave the picture (`lookAside`), and for a lob over my head they step back until the place to stand is in front of the camera (`lobAt`). **While time stands still a finger that starts near the target moves that, and anywhere else it turns the camera** (`held` in `director.ts`); a tap still puts the target there. While the rally runs a finger steers me. With two joysticks the right one turns every view a little (`LOOK` in `camera.ts`: 12 to 32 degrees, and slowly: it is there for some depth, not to look behind you; `gaze` in `director.ts`, `lookRound` in `camera.ts`): from behind and behind my head the camera swings around me, from above it leans, in my own eyes I turn my head. Let go and it springs back to the camera that follows by itself. Up on the left stick stays what it was without that look (`across`), so a glance never bends my run. The sticks lie in a layer of their own (`drawSticks`), and go when time stands still. `src/app/taps.ts` keeps the two apart: a thumb that was running cannot press a button that has only just come up under it (`rising`), the second half of a double tap on "Play" is not a place to run to (`echoed`) and doesn't move a slider that has just come up, and while one thumb steers the other can press buttons, for which browsers make no click by themselves (`manyFingers`). In the two ordinary views the court leaves the bottom of the screen free while the rally runs (`THUMB` in `camera.ts`), so nobody runs under their own thumb. Each view remembers its own angle for the length of a match, and its button puts it straight. From behind the camera walks 24 degrees around the court and fits it into the screen again, from above it leans over the side line, and in the low views I turn my head.
- **Dark mode**: `color-scheme: only dark`, because some browsers recolour a page that only says `dark`. What is chosen also has an orange bar, for browsers that do it anyway.
- **Bodies**: everybody keeps the ball in front of them (`advance` in `src/view/motion.ts`). It turns them around when it goes by to the glass, whoever runs turns the hips that way and looks over the shoulder, and only just before a hit a body turns to the net. When a ball of the others comes past somebody who is not the one to play it, they stretch for it and fall just short (`passing` in `troupe.ts`). All of it is only looks: the engine doesn't know about it, and `tests/bodies.test.ts` guards it.
- **Names** only stand on court in the analysis. They look for their own place (`src/view/tags.ts`): above, beside or below a player, and never over a player, the target or a button when it can be avoided.
- **Time**: a rally runs at 0.7 of real time, and the settings have a slower and a real one (`TEMPOS`). When it stops, the colour drains out of the world but not out of the players, and the camera glides up. On confirming it drops back and time picks up speed. When the next stop is close (`HOP` in `director.ts`) the camera stays up, so it doesn't bounce. The camera goes low behind one of us for a winner and then follows the ball. A big finish or a trick gets a camera of its own ("Showing off").
- **Words**: short, dry, in full words. Numbers only when they help. No exclamation marks except when the crowd would use one.
- **Touch**: controls in the lower part of the screen, at least 44 px high, and nothing that needs hovering.

## The courts

There are four places to play (`src/data/courts.ts`): **Padelcasa** (grey, the one you start with), **Plaza Padel** (blue), **TCH** (green, in the open air) and **Floodlight**, the look described above. The first three are real places, made after photos from Jesse, without sponsors and without the people in them. **A place is only what it looks like**: size, bounce, glass and wire are the same everywhere, and the engine never hears of it.

- **Choosing** is in the settings, also during a match, and at the top of the match sheet (`settings.court`). `director.place(id)` puts another one around the players, `director.evening(conditions)` says what weather it is.
- **`courtFor` decides where a match really is.** There is no wind or rain in a hall, so a match in the open air is at TCH when a hall was chosen. Floodlight has a roof that can go.
- **`hall.ts` owns the court**: glass, wire, net, lines, shadows, the four lights. A `Venue` (`src/view/venues`) says which colours those have and builds everything around them. Only the one you play at exists, and `discard` in `hall.ts` cleans up the others.
- **`kit.ts` has the furniture.** `Props` collects coloured shapes into one mesh that catches light and one that shines, so a full hall costs about ten draw calls. All of it lies on layer 1, or it shows in the mirrors.
- **Keep clear**: nothing between the court and x = 11.5 that is thicker than a post or higher than a bench, and nothing in front of z = 10, because the film crew stands there. No yellow, green or red light near the court: those have a meaning.
- **By day** (`day`) the floor is light. The trail of the ball then covers instead of adding light (`Ribbon.solid`), and clouds take the sun and its shadows away. `chill` is the colour that the world drains to when time stands still.
- A new place needs an entry in `COURTS`, a builder in `VENUES`, and a colour for its button in `style.css`.

## The evening

`director.evening(conditions)` puts the weather of a match in the picture: `castFor` does it for a match, `useMe` for the week before it. Indoors there is a roof with lamps. Outdoors `src/view/weather.ts` has a sky (more clouds when it is damp), rain from a damp of 0.6, shinier turf when it is wet, leaves that blow over from 1 m/s, and two flags on the far corners. All of it is only a picture: the ball flies by `src/sim/physics.ts`. Weather is not seen in the mirrors, and leaves and rain stay away with less movement.

**The wind** is in every film (`film.wind`), as it blows for that point, because it turns when the players change ends. `windOf` (`src/match/wind.ts`) makes the word and the arrow under the score out of it; below 1.2 m/s there is nothing to say, because even a high lob drifts less than half a metre. The path and the spread during a decision already count with the wind, so the arrow explains and does not have to be worked out.

## Showing off

Some strokes are played under a leg, through the legs, behind the back, without looking or after a full spin (`src/match/tricks.ts`). **A trick is only what a stroke looks like.** The engine, the panel, the light and the analysis never hear of it, and the ball does what it would have done anyway.

- **Who**: `flairIn(player)`. Magicians have it, and so does anybody whose touch is far above the rest of their game, me included.
- **When**: `tricksFor` says which tricks go with a ball (a tweener only while running back for a low one, a full spin only after the glass and with time to spare, nothing on a serve, a smash or a fast ball), and `DARE` how often each is tried. The answer hangs on the contact, so a film that is made again shows the same trick. At most one in a point, and never on a ball with which we lose the point ourselves.
- **How rare**: `Restraint` in the director allows three in a match and never two within three points on screen; a point that played itself only has one when there was none before in that match (`untricked`). Measured over 1500 matches with the smaller choices: 0.75 to 0.95 per match with one magician on court, 1.4 with two, none without flair. After changing `DARE`, count again.
- **The swing** is in `src/view/motion.ts` like every other: `under`, `tweener` and `back` are swings of their own, `blind` and `spin` change the head and the feet of an ordinary one. A new trick needs an entry in `TRICKS`, `TRICK_TEXT`, `DARE`, `tricksFor`, `ANGLES` and a swing.

**The film crew** (`src/view/cinema.ts`) takes over the camera for a moment. `scenesOf(film)` gives the scenes of a point: a walk around whoever shows off, a ball that is smashed out of the court or back over the net, and then the winner, who turns around to the camera. A scene says from when to when, how slow, and where the camera is. The director asks for them again after every stroke, in key points and in the points between them that are shown: not on the bench or with less movement. **Cameras stand on our side of what they film**, because only the far half of the hall has a stand, and they look for a place where nobody is in the way. A scene never moves the moment at which time stops for a decision, and makes way for it. After a stop a scene only goes on when the best of it is still to come (`halted` in `director.ts`). A trick of theirs in the middle of a rally is only slow motion, with the ordinary camera: the ball comes to us, and whoever has to run for it needs to see the court. Between two scenes of the opponents the second starts where the first ends, so the ordinary camera doesn't come back for a blink.

**The ball stays in the picture** (`src/view/follow.ts`). An upright phone shows a strip of court of a few metres wide, so a camera that looks where the hitter looks misses every smash to the side. These cameras therefore work from the path of the ball, `path.marks` first of all: `bestOf` tries a row of places and takes the one from which nobody hides the ball and the camera has to turn least, `follow` turns along with it, calmly, but never so calmly that the ball leaves the middle two thirds of the screen (`holding`). They stand still themselves. For our own winners that is `behind` in `cinema.ts`: in line with the hitter and the place the ball goes to, until the ball is dead or somebody walks into the picture (`until`). A ball that leaves the court is caught from outside the wall it goes over (`outside`), and a smash of theirs that hits our back glass and flies home is seen from behind that glass (`gone`). Our high ball into the side fence gets slow motion there, because the bounce and the fence are only a tenth of a second apart. When the wire holds our ball (`held` on a mark, the finish `dropped`) the picture jumps to their half, close to that spot and low, with a look along the fence (`dropping`): seen from our side such a ball drops out of sight behind the net. That scene starts when nobody stands in front of the camera any more, and is over before somebody does. The director lets the camera lag behind much less while it follows a ball (`firm`). `tests/follow.test.ts` plays matches full of smashes to the sides and looks whether the ball is in the picture, on two phones and a wide screen.

## What the light means

`src/match/read.ts` asks the engine, for 13 by 13 targets on a half, what the engine asks itself during a rally: `findContacts` on the flight of that shot, for the bodies as they will stand. The answer is a comfort from 0 to 1. From 0.5 a ball is easy; below 0.3 they hardly get there. Of the two players the one who plays the ball best counts. They also remember where I aim (`rally.aims`) and lean towards the hole they leave (`readiness` in `src/sim/rally.ts`), so the light shrinks on a side I choose a lot, and `foresee` puts that in words under the shots. The screen only says "They expect it there" when the ball is not easy for them anyway (`remark`): there it costs 2 points of chance, elsewhere next to nothing, and somebody who always presses Play read it on nine balls out of ten.

`lightOf` turns that into light, smeared out over `blurOf(anticipation)` metres: about 2.5 at level 8, 1.5 at level 1. Measured in chance to win the point, on top of the default choice (final balance, 800 decisions and more, same luck for every option):

| Habit | Gain |
|---|---|
| Aim where nobody stands | -8 |
| What the AI plays | 0 |
| Default shot at the brightest spot, with a Reading of 56 | +3 |
| The same, seen sharply | +4 |
| Strong bot | +8.5 |
| The best choice of the analysis | +12.5 |

So the light helps, and shot and power are worth more. Reading makes it truer: of the floor that lights up, 29% is easy for them at level 8, 15% with a Reading of 56, and nothing when it is sharp. **Don't blur it less without making new puzzles**: 5 of the 60 would then be solved by the light alone. The analysis shows it sharply (`SHARP`), and so does our own half.

What the analysis makes of this, in the first three key points of a match (the labels are for shots after the serve, the score counts serves too):

| Player | Best or Good | Inaccuracy | Mistake | Blunder | Score |
|---|---|---|---|---|---|
| Always presses Play | 49% | 27% | 18% | 5% | 73 |
| The AI | 50% | 27% | 13% | 10% | 74 |
| Default shot at the light | 53% | 31% | 12% | 4% | 78 |
| Tries any shot | 37% | 26% | 19% | 18% | 67 |
| Strong bot | 73% | 22% | 5% | 0% | 87 |

How true it is: from floor they cover with ease 93% of the good balls come back, from open floor 76%, and the hitter wins 62% of those points instead of 49%. On our side we reach 98% where we stand well and 78% on open floor, and win 37% of those points instead of 49%.

## Speed

Measured per picture, mirrors and glow included: about 130 draw calls and 100,000 triangles at the best quality, 95 and 77,000 at "Lighter", 72 and 65,000 at "Lightest". Keep new things within that. Below 46 frames per second for three seconds the director goes one level down, and the level is remembered. A frozen court is redrawn about eleven times a second.

## Sound

- `src/audio/recipes.ts` says what everything is made of and `synth.ts` turns that into samples. Both are plain arithmetic, so they can be measured without a browser.
- `sound.ts` plays the samples in the hall: `LOUD` holds all levels, `mood` and `scene` say what the match and the app are doing. `music.ts` is for the screens between matches. `voice.ts` lets the phone's own English voice say what `src/match/call.ts` writes.
- The rackets are recordings from a real court (CC0, see `src/audio/hits/SOURCE.txt`), four takes for each kind of racket: `power` is sharp, `control` deep, `allround` in between. `setRackets` tells the sound who holds what, from `castFor` (`src/app/state.ts`): my own racket, and for everybody else the kind that goes with their style (`kindOf` in `src/data/rackets.ts`).
- A sound on a real court is a thump below 600 Hz, a crack of a few ms up to 9 kHz, and the answer of the glass within a tenth of a second. Middle tones alone sound like table tennis.
- A phone plays almost nothing below 450 Hz. `npm run listen -- <folder>` writes every sound to a WAV file and shows its length, its brightness and what a phone keeps of it.

## Looking at it without a phone

`npm run build && npm run preview`, then open the page with `?lab`: the loop stands still and `window.lab` has `director`, `play`, `begin`, `fresh(rivals, style, tactic, seed)`, and the signals `career` and `screen`: put any career in the first and `'career'` in the second to see its screen. Step with `lab.director.step(1 / 60)`, draw with `lab.director.draw()`. That gives the same picture every time, also on a machine without a graphics card. `&quality=0` to `2` sets the level.
