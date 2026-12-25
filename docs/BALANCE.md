# Balance report

Written by `npm run calibrate` on 2026-12-25. 63 of 68 targets met.

Every number is measured on matches played by the engine. There is no hidden correction to any win chance.

## What a level is worth

AI against AI, invented players of mixed styles, at three places on the ladder. The match target is the curve 1 / (1 + exp(-1.65 D)); a row passes within 4 points for matches and 1 point for points.

| | Target | Measured | |
| --- | --- | --- | --- |
| Equal pairs, matches won | 50% | 49.1% ± 0.7% (level 2: 49%, 4 to 5: 50%, 7: 48%) | pass |
| Equal pairs, points won | 50.0% | 49.9% (50.0%, 50.0%, 49.9%) | pass |
| 0.5 levels better, matches won | 70% | 68.4% ± 0.7% (level 2: 70%, 4 to 5: 68%, 7: 67%) | pass |
| 0.5 levels better, points won | 52.5% | 52.3% (52.4%, 52.1%, 52.3%) | pass |
| 1 level better, matches won | 84% | 85.8% ± 0.5% (level 2: 88%, 4 to 5: 86%, 7: 84%) | pass |
| 1 level better, points won | 55.0% | 54.8% (55.0%, 54.8%, 54.6%) | pass |
| 2 levels better, matches won | 96% | 97.5% ± 0.2% (level 2: 98%, 4 to 5: 97%, 7: 97%) | pass |
| 2 levels better, points won | 59.0% | 59.1% (59.3%, 59.1%, 59.0%) | pass |

## What my choices are worth

One player of team 0 is replaced at the key points only. The luck of the points the bot did not play is taken out as a control variate; the raw share of matches won is shown next to it.

| | Target | Measured | |
| --- | --- | --- | --- |
| Strong bot, equal strength | 70% to 80% | 78.7% ± 1.3% (raw 80% of 320) | pass |
| Strong bot, half a level weaker | 48% to 60% | 60.5% ± 1.5% (raw 58% of 320) | **miss** |
| Strong bot, one level weaker | 28% to 38% | 40.3% ± 1.7% (raw 42% of 320) | **miss** |
| Random bot, equal strength | 20% to 35% | 28.9% ± 0.6% (raw 29% of 2000) | pass |

## One-trick players

The same seat plays every point of the match with one habit. Winning more than 53% would mean the habit beats normal play. The last row takes the easiest ball and plays the plain shot deep through the middle, every time.

| | Target | Measured | |
| --- | --- | --- | --- |
| Always lob | at most 53% | 13.3% ± 1.2% | pass |
| Always smash | at most 53% | 41.0% ± 1.7% | pass |
| Always bold | at most 53% | 21.5% ± 1.5% | pass |
| Always safe | at most 53% | 29.5% ± 1.6% | pass |
| Always the choice the screen starts with | at most 53% | 39.4% ± 1.7% | pass |

## Rally length

Strokes per rally, the serve included.

| | Target | Measured | |
| --- | --- | --- | --- |
| Median at level 8 | 6 to 10 | 5 (one in ten is longer than 15) | **miss** |
| Median at level 5 | 6 to 10 | 6 (one in ten is longer than 16) | pass |
| Median at level 2 | 6 to 10 | 6 (one in ten is longer than 16) | pass |
| Longer at higher levels | yes | 5 → 6 → 6 | pass |

## No shot dominates

How often a deep search prefers each shot, over positions from matches at every level.

| | Target | Measured | |
| --- | --- | --- | --- |
| lob | more than 0%, at most 30% | 32.3% | **miss** |
| volley | more than 0%, at most 30% | 19.7% | pass |
| block | more than 0%, at most 30% | 11.8% | pass |
| ground | more than 0%, at most 30% | 8.3% | pass |
| vibora | more than 0%, at most 30% | 5.3% | pass |
| drop | more than 0%, at most 30% | 4.8% | pass |
| smash | more than 0%, at most 30% | 4.7% | pass |
| kick | more than 0%, at most 30% | 4.3% | pass |
| chiquita | more than 0%, at most 30% | 3.3% | pass |
| return | more than 0%, at most 30% | 2.6% | pass |
| bandeja | more than 0%, at most 30% | 2.1% | pass |
| bajada | more than 0%, at most 30% | 0.8% | pass |
| boast | more than 0%, at most 30% | 0.2% | pass |
| safe / normal / bold | each at least 10% | 40% / 33% / 28% | pass |

## Every attribute matters

Two plain pairs of level 4.5 (all attributes 55); one pair gets 20 points extra in a single attribute. A row passes when that is worth at least 0.5% of the points and more than twice its standard error.

| | Target | Measured | |
| --- | --- | --- | --- |
| speed | more than +0.5% points | +1.83% ± 0.17% points, 63% of matches | pass |
| anticipation | more than +0.5% points | +1.24% ± 0.17% points, 62% of matches | pass |
| stamina | more than +0.5% points | +1.09% ± 0.17% points, 62% of matches | pass |
| composure | more than +0.5% points | +1.10% ± 0.17% points, 66% of matches | pass |
| net | more than +0.5% points | +1.14% ± 0.17% points, 60% of matches | pass |
| lob | more than +0.5% points | +1.41% ± 0.17% points, 61% of matches | pass |
| glass | more than +0.5% points | +1.18% ± 0.17% points, 61% of matches | pass |
| ground | more than +0.5% points | +0.96% ± 0.17% points, 61% of matches | pass |
| overhead | more than +0.5% points | +1.23% ± 0.17% points, 59% of matches | pass |
| smash | more than +0.5% points | +1.24% ± 0.17% points, 59% of matches | pass |
| serve | more than +0.5% points | +1.17% ± 0.17% points, 63% of matches | pass |
| touch | more than +0.5% points | +1.38% ± 0.17% points, 62% of matches | pass |

## Styles are different, not better

A pair with one style against pairs of mixed styles with the same rating.

| | Target | Measured | |
| --- | --- | --- | --- |
| wall | 42% to 58% of matches | 54.7% ± 1.9%, 50.3% of points | pass |
| netHunter | 42% to 58% of matches | 47.9% ± 1.9%, 50.0% of points | pass |
| lobber | 42% to 58% of matches | 49.1% ± 1.9%, 49.8% of points | pass |
| bomber | 42% to 58% of matches | 47.9% ± 1.9%, 49.9% of points | pass |
| exTennis | 42% to 58% of matches | 47.7% ± 1.9%, 49.5% of points | pass |
| counterpuncher | 42% to 58% of matches | 47.4% ± 1.9%, 49.9% of points | pass |
| magician | 42% to 58% of matches | 46.3% ± 1.9%, 50.1% of points | pass |
| allRounder | 42% to 58% of matches | 53.1% ± 1.9%, 50.2% of points | pass |

## Every tactic has its moment

A pair with a plan against a balanced pair of the same strength. Against an average pair no plan may be a trap or a free win. In the match it is made for, a plan has to beat playing balanced in that same match.

| | Target | Measured | |
| --- | --- | --- | --- |
| netEarly | 40% to 60% of matches | 55.0% ± 1.8%, 50.6% of points | pass |
| lobFirst | 40% to 60% of matches | 44.8% ± 1.8%, 49.7% of points | pass |
| targetOne | 40% to 60% of matches | 50.0% ± 1.8%, 50.2% of points | pass |
| playMiddle | 40% to 60% of matches | 52.1% ± 1.8%, 50.1% of points | pass |
| slowDown | 40% to 60% of matches | 43.0% ± 1.8%, 49.2% of points | pass |
| protectPartner | 40% to 60% of matches | 51.6% ± 1.8%, 50.2% of points | pass |
| protectPartner, partner 2.5 levels weaker | more points than balanced | 50.8% against 50.4% of points, 56% against 54% of matches | pass |
| targetOne, one opponent 2.5 levels weaker | more points than balanced | 50.6% against 49.7% of points, 55% against 45% of matches | pass |
| playMiddle, two strangers who both want it | more points than balanced | 51.8% against 51.8% of points, 65% against 64% of matches | **miss** |

## Key points and speed

Key points per match. The match time is on one busy core of the machine that ran this report. It passes below 60 ms, which allows for a phone that is two and a half times slower; it still has to be measured on a real one.

| | Target | Measured | |
| --- | --- | --- | --- |
| Median at equal strength | 12 to 14, never above 15 | 13 (most: 15) | pass |
| Median in a one-sided match | fewer than 13 | 6 | pass |
| Fewest in any match | at least 5 | 5 | pass |
| AI match | under 150 ms on a phone | 34 ms here, 124 points | pass |
