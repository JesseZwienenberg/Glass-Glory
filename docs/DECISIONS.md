# Decisions

One line each: what was chosen, and why.

- **Node runs the TypeScript directly** (type stripping, `erasableSyntaxOnly`): the headless tools need no extra build step, and the engine code is the same file in the browser, the worker and the calibration.
- **Fixed base path `/Glass-Glory/`**: that is the GitHub Pages address, and local preview uses the same one so path mistakes show up before a merge.
- **The game looks like Floodlight** (Jesse's choice out of three): night match on glowing blue with real reflections in the glass. The other two and their test pages are gone from `main`; they are still in its history (pull request 2).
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
- **With five people left, somebody from the second team fills in for a day**: a small squad keeps its risk, and there is always a match day to play.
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
- **Preact with signals for the interface**, plain CSS, no component library: a few kilobytes, and the match can change one number without touching the rest of the screen.
- **The film replays the engine's own flights and runs** instead of animating towards them: what you see is exactly what was calculated, also after coming back.
- **Time stops 0.45 s before you could hit the ball at the earliest**: late enough to see where it goes, early enough that every way to take it is still open.
- **How you take the ball is a separate row** (volley, bounce, off the glass): in padel that is half of the decision, and it keeps the list of shots short.
- **The default choice is the most comfortable contact with the plainest shot, deep through the middle**: two taps for a routine ball, and it never gives away what is best.
- **A warning only when they get an easy ball before the bounce** (about one choice in five), and no win chances while you play: a warning that is always there is not read, and you should read the court, not a number.
- **A mistake needs a loss of at least 12% of the point, twice the uncertainty**, compared on runs that were not used to find the best option: otherwise luck in the search would accuse people.
- **Luck uses your own choice as the yardstick**: the difference between what a choice was worth and what came out of it, so good luck never counts as good play.
- **Saves hold a seed and a list of choices, not positions.** If the engine has changed since, only the point you were in starts again.
- **Mirrors show the court and the players only**: no crowd and no mirrors in mirrors, which made the best picture eight times lighter.
- **No compressor on the sound**: it swallowed the crack of the racket. A limiter that only touches the highest peaks catches pile-ups.
- **Hits are ringing tones that die fast, not filtered noise**: hundreds of recordings of real padel hits show exactly that, and noise is what made the first version sound like hiss.
- **The hall murmurs with synthesised voices and hushes during a rally**: a constant sound under everything tires the ears on a phone.
- **The umpire is the phone's own English voice**: a voice made with Web Audio would sound like a robot. Without such a voice there is no umpire.
- **Music only between matches**: during a match you listen to the ball.
- **On a wide screen the game stays an upright column**: it is made for one hand, and a second layout would get half the care.
- **The zones show comfort, not reach**: almost every ball can be reached somewhere, so "can they get there" says nothing. "Do they play it with ease" predicts what comes back.
- **One dial for power instead of safe, normal and bold**: Jesse asked to choose the power. It is what risk already did (faster, lower, wilder), but now you see the speed, the target and their zones change while you slide. For a lob it is the height.
- **Four views while time stands still**, from behind, just behind your head, from above and through your own eyes: aiming and choosing where to run ask for different views. In the two low views a finger moves the target slower, because one pixel up is metres away.
- **The game says whose ball it is and which points it plays for you**: watching your own player move by itself was confusing.
- **A second try starts from the better choice**: that is what you want to feel; your own idea is one tap away.
- **The montage prefers something new**: a line about the same subject loses half its weight each time, and points the game played for you are never held against you.
- **The best newcomers cost something every week**: one gets calls from other clubs, one wants match 1 or leaves, one blames the partner. A better player without a price is no choice.
- **Estimates start from the strength of the four players and are corrected by simulations**: that takes far fewer matches for the same certainty than starting from nothing.
- **People remember what they said**, line by line, and get tired of a subject: the team is on screen every week for eight years.
- **The floor answers one question at a time**: with both reach zones, hatching and outlines of all four players nobody could read it. While you aim you only see where they are open, while you place yourself only where you are.
- **Reach is shown by what is left open, not as a zone of my own**: the spec asks for the area I can reach. The same area is what the red light leaves dark, and "open" is what you act on.
