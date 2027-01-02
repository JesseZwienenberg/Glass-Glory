# Build "Glass & Glory", a strategic padel RPG for my phone

This is the full specification of the game. It lives in this repository as `docs/SPEC.md`. If you are coordinating the project, you are the lead designer and engineer: follow the way of working in section 8. If you are working on one part of it, read the whole specification first, so your part fits the rest.

Build a complete game in this repository, from an empty repo to an installable app on my phone. I want the first version to already be fun, deep and good-looking, so I would rather you spend a long session on it than hand me a skeleton.

Work autonomously. Don't stop to ask me questions: when something is open, make the choice that makes the game more fun, and log it in `docs/DECISIONS.md` with one line of reasoning. Everything in the game is in English.

## 1. The game in one paragraph

You are one padel player. You start at level 8, the bottom of Dutch club padel, and climb to level 1 over a career of about eight game years. You play your own matches from the inside: time freezes at each of your shots, and you choose shot, target, risk and then where to stand. Your teammates' matches are simulated, and you decide who plays with whom, on which side, against which opponents and with which tactic. Between matches you train, scout, recruit, handle rivals and build your own playing style. The game rewards good decisions, never fast reactions.

The feeling to aim for: the "one more match" pull of an autobattler, the clarity of a good chess app, and the drama of a third-set tiebreak.

### Design pillars

Use these to settle any conflict.

1. **Every decision has a readable reason.** I can see why a shot was good or bad before I play it, and the analysis afterwards confirms or corrects my reading.
2. **One simulation, no fake numbers.** My points, my teammates' matches, the analysis and the scouting tips all come from the same rally engine. Synergy is something that happens on court. It is never a "+10% team bonus".
3. **Who you are changes what is right.** The best choice for a slow player with a great lob is wrong for a fast player with a weak one.
4. **Skill beats luck over a match, not over a point.** Good choices can still miss. The game always separates decision quality from outcome.
5. **Respect my time.** One hand, portrait, 5 to 10 minutes per match, safe to put away at any moment.

## 2. My own match

### Structure

- Doubles, best of three sets with real padel scoring. Golden point at deuce, tiebreak at 6-6, and a super tiebreak to 10 (win by two) instead of a third set.
  Since 1 January 2027 (Jesse) both can be chosen in the settings: golden point, star point or deuce, and a third set or a super tiebreak. Star point and a third set are the default. See `docs/ENGINE.md`, "Scoring".
- A full match is about 120 points, far too many to play by hand. I play about 13 **key points** shot by shot. The engine plays the other points with all four players on AI, using my chosen tactic and my real attributes. I see those as a fast, lively montage: the score ticking, momentum, and short highlights of one or two rallies with a one-line reason ("They keep lobbing over Milan").
- Choose key points live by leverage: P(win match | win this point) minus P(win match | lose this point), from an exact Markov model of the score. This selector gave a median of 13 key points at even strength in my own test, with a cap of 15:

```
threshold = 0.10 * exp(0.35 * (keyPointsSoFar - 0.52 * (gamesPlayed + 0.5)))
isKeyPoint = keyPointsSoFar < 15 && leverage >= threshold
// inside the super tiebreak, count each point as 0.25 game
```

- One-sided matches should have fewer key points and end sooner. Guarantee at least 5 whenever the match is long enough, and always let me play match point if the cap allows it.
- Show why a point is key ("Break point, swings the match by 14%").
- I can play the whole match at my own pace, and leave and resume in the middle of a rally.

### Controlling a rally

I control **only myself**. My partner is an autonomous player with their own skills, habits and opinion of the situation. My position and shots are how I communicate: a partner who knows me well reads them better.

Each time the ball is mine, time freezes and I get one compact decision screen:

1. **Shot.** Show the 3 to 6 shots that make sense for this ball. Grey out one or two tempting but impossible ones with a reason ("Too low to smash").
2. **Target.** Drag a target over the opponents' court. An ellipse shows my real spread for that shot, from this position, under this pressure. It grows and shrinks as I drag and change shots.
3. **Risk.** Safe, normal or bold. This changes pace, net clearance and spread. Bold must be right sometimes and foolish often.
4. **Position.** Drag my own player to where I want to recover. Show the area I can reach in time, my partner's area, and the gap between us.

Preselect a sensible but unremarkable default, so a routine ball takes two taps and a big moment can take a minute. If my partner hits two balls in a row, let me adjust my position in between. If I serve, I choose direction, pace and whether to follow to the net.

Show honest information while I choose: my chance to keep the ball in, the spread, which part of the court each player reaches in time, and known opponent strengths. **Do not show win probability or a ranking of the options during play.** That would play the game for me. I may ask my coach for one hint per match.

### Padel must feel like padel

- Court 20 x 10 m, service lines 6.95 m from the net, net 0.88 m in the centre and 0.92 m at the posts, 3 m back glass with 1 m of mesh on top, side glass of 3 m high in the last 4 m (since 1 January, as on the courts of today), then mesh.
- The ball must bounce before it touches the opponents' glass. I may play off my own glass. Mesh bounces are irregular. A smash can leave over the side ("por tres") or the back ("por cuatro"), or come back to our own side.
- Net position is worth a lot. Points are about winning the net, keeping it, and using the lob to take it away. Rushing a ball that should be left for the glass is a classic mistake at low levels.
- Shots to include, with distinct flight, spin, bounce and purpose: serve, return, groundstroke, chiquita, lob, bajada, boast off my own glass, volley, block, bandeja, víbora, flat smash, kick smash (por tres) and drop shot.
- The víbora with sidespin should die in the corner. A deep lob should force a retreat. A weak lob should be punished. A ball in the middle should create real "yours or mine?" confusion between players who don't know each other.

### Simulation model

- Simulate the ball as a 3D ballistic path with drag, a simple spin effect, and bounces on turf, glass and mesh.
- Apply execution error to launch speed, angle and spin. The spread is therefore physical, and the ellipse on screen is computed from the same model.
- Spread depends on shot skill, forehand or backhand side, incoming ball quality, time pressure, balance, chosen risk, fatigue, nerves and conditions.
- Reach depends on anticipation (reaction time), acceleration, top speed, stance and current momentum, measured against ball arrival times. The reach map I see and the reach the engine uses must be the same function.
- Attributes, 0 to 100: speed, anticipation, stamina, composure, net play, lob, glass defence, groundstroke, bandeja/víbora, smash, serve/return, touch. Every attribute must change outcomes measurably.
- AI players choose shot, target, risk and position with a policy that looks at their own skills, our weaknesses and the score. Give them recognisable styles, for example the wall, the net hunter, the lobber, the bomber, the ex-tennis player who hates glass, the counterpuncher and the magician. Decision quality rises with level: an 8 smashes balls he shouldn't.
- The four players must be able to exploit weaknesses, mine included. If I leave the middle open twice, a good pair notices.

### Match analysis, like a chess engine

After the match, show my key decisions with:

- A label: Brilliant, Best, Good, Inaccuracy, Mistake or Blunder. The label is based on the choice and never on whether the ball went in.
- My choice against the best alternative, both drawn on the court, with the cost in win probability and a plain reason ("Your lob was fine, but the target was not: Ruben's smash is their best shot and you fed it").
- A match graph of win probability, a decision accuracy score, and a separate luck score.
- "Try it again": replay that exact position with my alternative.

Compute this with Monte Carlo rollouts in a Web Worker, using common random numbers across the options. Only call something a mistake when the difference is larger than twice its standard error. Judge against what I could have known, so hidden opponent traits I had not scouted don't count against me.

## 3. Balance targets

These come from my own data on real padel matches. Lower rating means stronger. D is the opponents' average rating minus our own average. The real chance to win a match is `1 / (1 + exp(-1.65 * D))`. One point therefore carries only a tiny edge, which is easy to get wrong:

- Equal pairs: 50% of matches, 50.0% of points
- Half a level better: about 70% of matches, 52.5% of points
- One level better: about 84% of matches, 55% of points
- Two levels better: about 96% of matches, 59% of points

My choices should matter like this. "Strong bot" picks the best option by rollouts at each key point, "average bot" uses the standard AI policy, "random bot" picks a random legal option:

- Strong bot at equal strength: wins 70 to 80%
- Strong bot, half a level weaker: wins 48 to 60%
- Strong bot, one full level weaker: wins 28 to 38%
- Random bot at equal strength: wins 20 to 35%

In short: good tactics beat a slightly better pair, but not a pair that is a full level better.

Also aim for these:

- A median of 6 to 10 shots per rally, longer at higher levels.
- No shot dominates. Across a mix of situations and players, each shot type is the best choice at least sometimes, and none is best more than 30% of the time.
- Always lobbing, always smashing, always bold and always safe each lose clearly to the strong bot, and none beats the average bot by more than a few points.

Build a headless calibration tool (`npm run calibrate`) that measures all of this with bots and prints a report with target against measured value. Tune the engine until it passes. Keep the report in `docs/BALANCE.md`. If a target can't be met, say so there. Never bend a measurement or add a hidden correction to win probability to hit a number.

## 4. The team

### Match day

- Three matches per match day, and **my own player plays exactly one of them**. No player plays twice.
- The opponents' three pairs are visible in advance: match 1 is their strongest pair, match 3 their weakest. I can put any of my pairs in any match, so I can sacrifice match 1 to win 2 and 3, or put our best pair on the match that really decides the day.
- The squad has 6 to 9 players, me included. When we have more than six, I choose who sits out, and people have feelings about that.
- Winning two of the three matches wins the day. League points: one per match won, plus one for winning the day, so a dead match still counts.
- For each pair I choose players, left or right side, match and tactic. Examples of tactics: take the net early, lob first, target one opponent, play the middle, slow it down, protect my partner. A tactic changes the AI policy's behaviour in the engine.

The team discusses the line-up and gives opinions in short, characterful lines. I always make the final decision, even as the new player.

### What makes the puzzle interesting

- **Fit comes from the simulation.** A quick player covers the gap a slow smasher leaves. Two left-side players both chase the middle. Show it as evidence: a combined court coverage map, and the matchup problems found by a fast background simulation.
- **Chemistry** grows by playing together. It works through real mechanisms: less hesitation on middle balls, better anticipation of each other's movement, better tactic execution.
- **Preferences.** On a favourite side or with a favourite partner, someone plays slightly better.
- **Estimates, not answers.** Before I confirm, show a rough range per match ("Favoured, 55 to 65%") that narrows with scouting. Never offer an "auto-best line-up" button.
- **Real dilemmas.** Our two best together or split, a settled pair or a better matchup, the best partner for me or for the team, giving a benched player the start he asked for.

A smart line-up should raise the chance to win the day by about 10 to 20 percentage points over a naive one (sorted by rating) in a balanced tie. Verify this in calibration.

After the day, watch the other two matches as a condensed visual replay with a readable story of why they were won or lost. Include one or two live moments where I can shout one instruction from the bench.

### Squad changes

Between competitions, two or three candidates want to join and I pick one or two. Every candidate has an attractive side and a real drawback. Players can also leave, improve, lose form or get a better offer.

## 5. My player and career

### Calendar

- Four competitions a year: winter, spring, summer and autumn. Each is a pool of six teams with five match days, followed by one knock-out tournament weekend.
- My own matches come to about 28 a year: 20 in the competition and around 8 in tournaments. Reaching level 1 should take about 8 years, or roughly 25 hours, for someone who plays well. In my own test this needed a growth of 0.8 to 1.0 level of true strength per year. Verify it with a career bot.
- Team results decide promotion and relegation. My own results decide my rating.
- One week between match days is one screen: pick a training, handle at most one event, go. It should take under a minute.

### Training

Each week I choose a focus, such as speed, glass, víbora, smash, lob or composure, or I rest, scout, or practise with a teammate for chemistry. Gains shrink as an attribute rises, fatigue builds, and form matters. Offer an occasional tempting trade-off. Training is a strategy choice about what kind of player I become. After a session, show me on the reach map or spread ellipse what actually got better.

**True strength and rating are separate.** Training changes strength. Rating only follows from results. Show the rating as a number and strength only through attributes and what happens on court, so I can feel underrated or overrated.

### Rating formula

Implement this exactly, as pure and tested code. It is the Dutch federation's formula as I reverse-engineered it. Lower is better.

```
D   = average rating of the losers - average rating of the winners
f   = 1 / (1 + exp(-0.9 * D))
V   = max(0, games won - games lost by the winners)   // super tiebreak counts as one game, 1-0
raw = 0.5 * (f - 0.5 - V / 24)
each winner: rating += min(0, raw)
each loser:  rating -= min(0, raw)
```

Test vectors (winners' ratings, losers' ratings, score from the winners' side, change for each winner):

- [8.0, 8.0] v [8.0, 8.0], 6-4 6-3: -0.1042
- [7.5, 8.1] v [7.0, 7.2], 4-6 7-5 10-8: -0.0971
- [6.0, 6.0] v [7.0, 7.0], 6-4 7-6: 0 (the favourites won by too little)
- [6.0, 6.0] v [7.0, 7.0], 6-1 6-2: -0.0820
- [4.9, 5.1] v [5.2, 5.6], 6-3 6-4: -0.0596

`f` is an expected score and is not the chance to win. Use the 1.65 curve above for win chances. Put level boundaries in one config file: level n runs up to n + 0.5 for now. I start at a rating of 8.4 and reach level 1 at 1.5. After level 1 the career can continue.

After each match, show the rating change with a clear explanation, including why a narrow win can earn nothing.

### Moving to a better team

As my rating improves, better teams show interest. They also look at what they lack: a team without a left-side player calls sooner if I play left. Each offer shows level, squad, role and personality. Moving means leaving my settled pairs, my chemistry and my friends behind, and starting on a new puzzle. Staying must be a real option too, because loyalty and promoting with a team have their own rewards.

### Signature shots and builds

Each time I reach a new level, I choose one of three signatures. I can equip up to four. Each one changes how I play through the physics or the rules of decision-making, and each has a cost. Design at least 18 that support clearly different builds. Two examples for the tone:

- *Dead Corner*: my víbora keeps lower after the glass, but a miss tends to go into the net.
- *Glass Whisperer*: I see the ball's path after two glass bounces, but I take balls before the glass with more spread.

### Rivals and story

- Four to six recurring rivals who grow alongside me, with their own style, their own career and a memory of our matches. One becomes a teammate at some point, if I handle it well.
- At least 40 short events with choices that have consequences: a benched friend, a partner who blames me, a sponsor, a minor niggle, a derby, a tempting offer before a promotion match. No event may be pure flavour, and don't repeat them soon.
- **The Mirror.** At level 5 I meet a player who is modelled on me: left side, very fast, excellent defence, strong víbora and smash, but inconsistent. Give him a placeholder name that I can change in the app. Make it a special match.
- Write like a dry, warm Dutch padel club: short, human, a bit funny. Avoid epic fantasy language.

### Courts and conditions

Indoor or outdoor, wind, cold, heat, damp glass, fast or slow turf, new or worn balls. Each changes the physics, and with it which shots and players are right. For example, wind makes high lobs risky, and cold balls stay low and make a por tres much harder. Show the conditions before the line-up, so they are part of the puzzle.

### Tournaments and puzzles

- A tournament weekend is a knock-out with a partner of my choice, including people from outside my team. Fatigue carries over between matches.
- **Find the best shot**: a daily puzzle generated by the engine, where one option is clearly best by rollouts. Include a rating for puzzles and a short explanation. Also make puzzles from my own past mistakes.

## 6. Look, sound and feel

- **A stylised 3D court** in Three.js, in portrait, seen from behind and above my own side. Think night match: a glowing blue or terracotta court, glass with real reflections and depth, soft floodlights, a dark club around it and a small crowd that reacts.
- Stylised low-poly players with real character: body type, hair, outfit, posture. They need proper anticipation, swing, split-step and recovery animation. Build them in code, with no downloaded assets of unclear licence.
- When time freezes, the world slows down and desaturates slightly, the camera glides to a higher angle that makes the court easy to read, and the decision layers fade in. When I confirm, the camera drops and the point explodes back into life with ball trail, impact, glass rattle and slow motion on decisive balls. This transition is the signature moment of the game, so polish it.
- Reading the court always wins over spectacle. The ellipses, reach zones and ball path must be clear at a glance in 3D, also for colour-blind players. Offer a flat top view as a toggle.
- Give the interface its own identity: a confident sports broadcast feel, strong typography, few colours. Avoid the generic look of dark cards with purple gradients and emoji icons.
- Synthesised audio with Web Audio: ball on racket, glass and mesh, footsteps, crowd, score call, subtle music. Add light haptics, and settings for all of it.
- Thumb-friendly: main controls in the lower half, touch targets of at least 44 px, no hover, and support for reduced motion.

### First ten minutes

Within 60 seconds of opening the app I should be playing a point. Create my player quickly (name, look, side, and a style from a few archetypes with some points to spend), then teach through a first match against a funny weak pair, one idea at a time. Introduce line-up, training and scouting only when they first matter. Explanations are always one tap away and never a wall of text.

## 7. Technology

- TypeScript in strict mode, Vite and Three.js. Choose a light UI library if it helps. Free software only.
- Installable PWA for Android Chrome, fully playable offline, hosted free on GitHub Pages through a workflow that tests before it deploys. Set the correct base path.
- `src/sim` is a pure, deterministic, seeded engine: no DOM, no Three.js, no `Math.random`. The same seed and choices always give the same match. Rendering only plays back what the engine decided.
- Heavy simulation runs in Web Workers. Targets on a mid-range Android phone: 60 fps in rallies (30 as the floor, with automatic quality scaling), an AI match in under 150 ms, and an analysis that appears progressively and finishes within 10 seconds.
- Save automatically to IndexedDB after every decision, with versioned saves and migrations, three career slots, and export and import as a file.
- Content such as players, events, signatures and tactics lives in typed data files, separate from logic.

### Prepare for real players, but don't build it yet

This first version uses only invented players. Later I will add real opponents from the database of another app of mine, through a small server with its own login and read-only access.

- Put a `PlayerSource` interface between the game and its players. `InventedPlayerSource` is the only implementation now.
- The interface supplies id, display name, rating, an optional side and an optional club. The game generates style and attributes from a seed based on the id, consistent with the rating, and stores them, so a person always plays the same way. I can override them by hand.
- Fill up with invented players when a level has too few.
- Describe the later server in `docs/REAL_PLAYERS.md`: the secrets stay on the server, database access is read-only, careers are stored separately.
- Never put real names, ratings or passwords in this repository, including tests, examples and commit messages.

## 8. How to work

This is too big for one session, so the work is split over several. The game must still feel as if one person made it.

### Splitting the work

- **Steps 1 and 2 below are one line of work, done one after the other.** Don't run other game work next to them. Everything later depends on the engine, and parallel guesses about it would have to be redone.
- After step 2, write down the fixed interfaces, the data formats, the visual style and the file ownership in `docs/ARCHITECTURE.md`. Only then may parts of step 4 run in parallel, with at most three at a time, each in its own files.
- Put the rules every session needs in a short `CLAUDE.md`: how to run, test and calibrate, the code layout, the visual style, and the rule about real players.
- Keep `docs/PROGRESS.md` up to date: what is finished, what is next, what is known to be weak. A new session must be able to continue from the repository alone.

### Getting it onto GitHub

- Work on a branch and open a pull request for each finished part. Merge it into `main` yourself once the tests pass. This repository is only for this game, so you don't need my approval for that.
- Every merge into `main` deploys to GitHub Pages. Set up this workflow at the very start with a simple page, so I can turn on Pages early and follow the progress on my phone.
- `main` must always be playable. Never merge something half-finished that I could run into.
- Tell me when there is something new worth trying: after step 2, after step 4 and at the end. Give me the link and the two or three things you most want feedback on. Don't wait for my answer unless my choice would change the next step.

### Build order

Start with a short plan and architecture note. Then build in this order:

1. **The rally engine**, headless, with rules, physics, AI and tests. Calibrate it before drawing anything.
2. **One complete match** with the full 3D presentation, decisions, montage and analysis. This is the heart of the game. Play it through and improve it until it is fun on its own. Don't move on while it is merely working.
3. **Team simulation**: line-up, tactics, chemistry and match-day replay.
4. **Career**: calendar, training, rating, offers, signatures, rivals, events, conditions, tournaments and puzzles.
5. **Polish**: onboarding, sound, performance, balance over a whole career.

If you run short, cut breadth and keep depth: fewer events, signatures and conditions first, then puzzles. Never cut the match, the analysis or the line-up puzzle. No dead buttons, "coming soon" screens or placeholder text.

### Check your own work

- Unit tests for scoring, rating vectors, court rules, reach and determinism.
- Bots that play complete careers headlessly, to find crashes, dead ends, runaway difficulty and boring stretches.
- Play the real build in a browser at 412 x 915 with touch. Take screenshots of every screen and of several moments in a rally, look at them critically, and fix what looks cheap, cramped or unclear. Do at least three rounds of this on the match screen.
- After step 2 and again at the end, review the game as a demanding player who knows padel well: where is the choice obvious, where is it unfair, where is it dull? Fix the three worst points each time.

### Done means

- I can open the app on my phone, install it, create a player and play a match without reading any instructions.
- A full season works from line-up to promotion, and the career bot reaches level 1.
- `npm test` and `npm run calibrate` pass, or the misses are reported openly.
- `README.md` explains how to run, test and deploy, and how the code is organised.

Finish with a short, honest report: what is in the game, the measured balance against the targets, what you cut or doubt, how to put it on my phone, and the three improvements you would make next. Don't claim that something works unless you have run it.
