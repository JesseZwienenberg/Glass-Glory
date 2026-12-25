# Balance report

Written by `npm run calibrate` on 2026-12-25. 68 of 69 targets met.

Every number is measured on matches played by the engine. There is no hidden correction to any win chance.

## What a level is worth

AI against AI, invented players of mixed styles, at three places on the ladder. The match target is the curve 1 / (1 + exp(-1.65 D)); a row passes within 4 points for matches and 1 point for points.

| | Target | Measured | |
| --- | --- | --- | --- |
| Equal pairs, matches won | 50% | 48.3% ± 0.7% (level 2: 49%, 4 to 5: 48%, 7: 48%) | pass |
| Equal pairs, points won | 50.0% | 49.9% (49.9%, 49.8%, 50.0%) | pass |
| 0.5 levels better, matches won | 70% | 71.3% ± 0.7% (level 2: 74%, 4 to 5: 71%, 7: 69%) | pass |
| 0.5 levels better, points won | 52.5% | 52.5% (52.7%, 52.6%, 52.3%) | pass |
| 1 level better, matches won | 84% | 84.7% ± 0.5% (level 2: 87%, 4 to 5: 86%, 7: 81%) | pass |
| 1 level better, points won | 55.0% | 55.0% (55.2%, 55.1%, 54.6%) | pass |
| 2 levels better, matches won | 96% | 97.8% ± 0.2% (level 2: 98%, 4 to 5: 98%, 7: 97%) | pass |
| 2 levels better, points won | 59.0% | 59.6% (59.9%, 59.7%, 59.2%) | pass |

## What my choices are worth

One player of team 0 is replaced at the key points only. The luck of the points the bot did not play is taken out as a control variate; the raw share of matches won is shown next to it. "Into the light" reads the court but does not think: the easiest ball, the plain shot, aimed at the middle of the biggest patch of floor they hardly reach. That should help, and choosing well should help clearly more.

| | Target | Measured | |
| --- | --- | --- | --- |
| Strong bot, equal strength | 70% to 80% | 74.8% ± 1.4% (raw 74% of 320) | pass |
| Strong bot, half a level weaker | 48% to 60% | 55.1% ± 1.6% (raw 54% of 320) | pass |
| Strong bot, one level weaker | 28% to 38% | 39.3% ± 1.7% (raw 38% of 320) | **miss** |
| Always into the light, equal strength | more than a level opponent, at least 4 points below the strong bot | 52.8% ± 1.1% (raw 52% of 640) | pass |
| Random bot, equal strength | 20% to 35% | 21.6% ± 0.5% (raw 25% of 2000) | pass |

## One-trick players

The same seat plays every point of the match with one habit. Winning more than 53% would mean the habit beats normal play. The last row takes the easiest ball and plays the plain shot deep through the middle, every time.

| | Target | Measured | |
| --- | --- | --- | --- |
| Always lob | at most 53% | 9.3% ± 1.0% | pass |
| Always smash | at most 53% | 35.9% ± 1.7% | pass |
| Always bold | at most 53% | 14.2% ± 1.2% | pass |
| Always safe | at most 53% | 28.5% ± 1.6% | pass |
| Always the choice the screen starts with | at most 53% | 17.3% ± 1.3% | pass |

## Rally length

Strokes per rally, the serve included.

| | Target | Measured | |
| --- | --- | --- | --- |
| Median at level 8 | 6 to 10 | 6 (one in ten is longer than 16) | pass |
| Median at level 5 | 6 to 10 | 7 (one in ten is longer than 19) | pass |
| Median at level 2 | 6 to 10 | 8 (one in ten is longer than 22) | pass |
| Longer at higher levels | yes | 6 → 7 → 8 | pass |

## No shot dominates

How often a deep search prefers each shot, over positions from matches at every level.

| | Target | Measured | |
| --- | --- | --- | --- |
| lob | more than 0%, at most 30% | 27.9% | pass |
| volley | more than 0%, at most 30% | 24.3% | pass |
| block | more than 0%, at most 30% | 9.4% | pass |
| bandeja | more than 0%, at most 30% | 7.7% | pass |
| ground | more than 0%, at most 30% | 6.4% | pass |
| smash | more than 0%, at most 30% | 6.1% | pass |
| kick | more than 0%, at most 30% | 4.3% | pass |
| drop | more than 0%, at most 30% | 4.2% | pass |
| return | more than 0%, at most 30% | 3.9% | pass |
| chiquita | more than 0%, at most 30% | 3.2% | pass |
| vibora | more than 0%, at most 30% | 2.2% | pass |
| bajada | more than 0%, at most 30% | 0.4% | pass |
| boast | more than 0%, at most 30% | 0.3% | pass |
| safe / normal / bold | each at least 10% | 43% / 36% / 21% | pass |

## Every attribute matters

Two plain pairs of level 4.5 (all attributes 55); one pair gets 20 points extra in a single attribute. A row passes when that is worth at least 0.5% of the points and more than twice its standard error.

| | Target | Measured | |
| --- | --- | --- | --- |
| speed | more than +0.5% points | +1.48% ± 0.17% points, 63% of matches | pass |
| anticipation | more than +0.5% points | +1.75% ± 0.17% points, 65% of matches | pass |
| stamina | more than +0.5% points | +1.49% ± 0.17% points, 64% of matches | pass |
| composure | more than +0.5% points | +0.85% ± 0.17% points, 63% of matches | pass |
| net | more than +0.5% points | +1.13% ± 0.17% points, 60% of matches | pass |
| lob | more than +0.5% points | +2.62% ± 0.17% points, 71% of matches | pass |
| glass | more than +0.5% points | +1.69% ± 0.17% points, 64% of matches | pass |
| ground | more than +0.5% points | +1.12% ± 0.17% points, 60% of matches | pass |
| overhead | more than +0.5% points | +1.00% ± 0.17% points, 59% of matches | pass |
| smash | more than +0.5% points | +2.71% ± 0.17% points, 71% of matches | pass |
| serve | more than +0.5% points | +1.63% ± 0.17% points, 65% of matches | pass |
| touch | more than +0.5% points | +1.08% ± 0.17% points, 59% of matches | pass |

## Styles are different, not better

A pair with one style against pairs of mixed styles with the same rating, among strong players and among beginners.

| | Target | Measured | |
| --- | --- | --- | --- |
| wall | 42% to 58% of matches at both levels | level 3: 52.4% ± 2.2%, 49.8% of points; level 7.4: 47.4% ± 2.2%, 49.9% of points | pass |
| netHunter | 42% to 58% of matches at both levels | level 3: 49.8% ± 2.2%, 49.8% of points; level 7.4: 49.2% ± 2.2%, 49.9% of points | pass |
| lobber | 42% to 58% of matches at both levels | level 3: 43.2% ± 2.2%, 49.5% of points; level 7.4: 48.0% ± 2.2%, 49.8% of points | pass |
| bomber | 42% to 58% of matches at both levels | level 3: 46.0% ± 2.2%, 49.7% of points; level 7.4: 46.4% ± 2.2%, 49.7% of points | pass |
| exTennis | 42% to 58% of matches at both levels | level 3: 54.6% ± 2.2%, 49.7% of points; level 7.4: 48.8% ± 2.2%, 49.6% of points | pass |
| counterpuncher | 42% to 58% of matches at both levels | level 3: 47.0% ± 2.2%, 49.7% of points; level 7.4: 50.6% ± 2.2%, 50.1% of points | pass |
| magician | 42% to 58% of matches at both levels | level 3: 44.0% ± 2.2%, 50.0% of points; level 7.4: 47.4% ± 2.2%, 50.0% of points | pass |
| allRounder | 42% to 58% of matches at both levels | level 3: 52.4% ± 2.2%, 50.2% of points; level 7.4: 49.4% ± 2.2%, 49.9% of points | pass |

## Every tactic has its moment

A pair with a plan against a balanced pair of the same strength. Against an average pair no plan may be a trap or a free win. In the match it is made for, a plan has to beat playing balanced in that same match.

| | Target | Measured | |
| --- | --- | --- | --- |
| netEarly | 40% to 60% of matches | 53.4% ± 1.8%, 50.4% of points | pass |
| lobFirst | 40% to 60% of matches | 48.3% ± 1.8%, 50.1% of points | pass |
| targetOne | 40% to 60% of matches | 51.2% ± 1.8%, 50.1% of points | pass |
| playMiddle | 40% to 60% of matches | 53.1% ± 1.8%, 50.3% of points | pass |
| slowDown | 40% to 60% of matches | 53.4% ± 1.8%, 50.3% of points | pass |
| protectPartner | 40% to 60% of matches | 53.5% ± 1.8%, 50.3% of points | pass |
| protectPartner, partner 2.5 levels weaker | more points than balanced | 50.7% against 50.6% of points, 57% against 55% of matches | pass |
| targetOne, one opponent 2.5 levels weaker | more points than balanced | 50.1% against 49.6% of points, 50% against 46% of matches | pass |
| playMiddle, two strangers who both want it | more points than balanced | 52.3% against 51.9% of points, 67% against 64% of matches | pass |

## Key points and speed

Key points per match. The match time is on one busy core of the machine that ran this report. It passes below 60 ms, which allows for a phone that is two and a half times slower; it still has to be measured on a real one.

| | Target | Measured | |
| --- | --- | --- | --- |
| Median at equal strength | 12 to 14, never above 15 | 13 (most: 15) | pass |
| Median in a one-sided match | fewer than 13 | 6 | pass |
| Fewest in any match | at least 5 | 5 | pass |
| AI match | under 150 ms on a phone | 44 ms here, 124 points | pass |
