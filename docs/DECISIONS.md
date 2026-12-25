# Decisions

One line each: what was chosen, and why.

- **Node runs the TypeScript directly** (type stripping, `erasableSyntaxOnly`): the headless tools need no extra build step, and the engine code is the same file in the browser, the worker and the calibration.
- **Fixed base path `/Glass-Glory/`**: that is the GitHub Pages address, and local preview uses the same one so path mistakes show up before a merge.
- **Three court styles as standalone pages in `styles/`**: same scripted point, players and decision layers in all three, so only the look differs. The rally there is a stand-in and shares nothing with `src/sim`. After the choice, step 2 takes over what it needs and the folder can go.
- **The game looks like Floodlight** (Jesse's choice out of three): night match on glowing blue with real reflections in the glass. The details are in `styles/README.md`.
- **The engine never changes ends**: team 0 always plays from the near side, and wind is turned around instead, so the camera and every formula keep one direction.
- **One rally is a chain of decisions**: the engine only stops when somebody has to choose. That makes saving, replaying, rollouts and rendering the same thing: a seed and a list of choices.
- **Every stroke has its own seed**: options can be compared with the same luck, and a changed choice does not reshuffle the rest of the point.
- **Error is on speed, height, direction and spin of the launch**, never on the landing point: long shots, low balls and tight targets become risky by themselves, and the ellipse on screen comes from the same numbers.
- **The AI judges a shot by foreseeing the best reply on paper**, with weights fitted on rollouts (`npm run train`): fast enough for whole matches, and it values what really wins points in this engine instead of what we think should.
- **Mistakes in judgement are per shot, moment and target**, not per option: otherwise the shot with the most targets would be overrated.
- **A style may take a little more or less talent for the same rating**: some profiles fit together better than others, and a rating has to mean the same for everybody.
- **Out balls can be left alone**: a player with good anticipation lets them go more often, so anticipation is worth something besides speed.
- **After a serve that clips the net, touching the mesh is a fault, not a let**: that is the official rule.

- **Side, partner, form and mood move attributes by a few points** instead of adding a team bonus: it works through the same rallies as everything else, and each part can be shown.
- **Absences never leave a squad with fewer than six people**: a match day you cannot play is no puzzle.
- **You can shout only a tactic from the bench**, with a fact from the match next to each option: it works through the same AI as the line-up, and the list never says which one is best.
- **Estimates use the opponents as we picture them**, average for their rating where nobody has looked: the range is honest, and scouting narrows it.
- **Opinions come from feelings and habits, never from the simulation**: the team can be wrong, and nobody hands you the best line-up.
- **At most one offer from another club per break, and never so many leavers that you cannot field six**: losing people should hurt, not end the career.

- **Two divisions per level**: promotion is half a level, so a promoted team has a hard but possible season ahead.
- **You learn less the further you are above your team**: that makes gains shrink, gives a reason to move up, and stops anybody from running away from the game.
- **Only the pool and some old acquaintances are kept**, not the whole league: the save stays small, and the teams you do meet again remember their people.
- **Computer teams that drift are corrected by transfers**, never by changing somebody's attributes: a division keeps its meaning and every player stays who they are.
- **Fatigue from training enters the match as tired legs in the engine**: a heavy week has a price you can see on court.
- **The conditions are known at the start of the week**: they can change the training, and not only the line-up.
- **Offers never reveal what you are really worth**: teams only see your rating, results and side, like you do.
