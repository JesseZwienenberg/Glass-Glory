# Balance of the team

Written by `npm run calibrate:team` on 2026-12-26. 25 of 25 targets met.

Every number is measured on matches played by the engine. Nothing is added to any win chance.

## A smart line-up pays

Two squads of seven with the same ratings. The naive line-up sorts by rating; the smart one tries out pairs, matches and tactics with the estimates a player sees, at 70% scouting. Both are then measured with fresh matches.

| | Target | Measured | |
| --- | --- | --- | --- |
| Naive line-up wins the day | 40% to 60% | 42.2% | pass |
| Smart line-up adds | 10 to 20 points | 18.2% ± 1.4% | pass |
| Of which without tactics | most of it | 10.9% ± 1.3% | pass |

## Every part of the choice matters, a little

One pair against an equal one, with a single thing changed. Preferences and moods should be felt without deciding a match; no tactic should be good against everybody.

| | Target | Measured | |
| --- | --- | --- | --- |
| Both on the wrong side | 30% to 48% | 35.5% ± 1.4% | pass |
| Never played together | 30% to 48% | 45.3% ± 1.4% | pass |
| Years together | 52% to 72% | 57.6% ± 1.4% | pass |
| Favourite partners | 51% to 65% | 57.1% ± 1.4% | pass |
| Both in top form | 52% to 72% | 63.5% ± 1.4% | pass |
| Both in the worst mood | 30% to 49% | 42.7% ± 1.4% | pass |
| Tactic: take the net early | 35% to 60% | 57.3% ± 1.4% | pass |
| Tactic: lob first | 35% to 60% | 52.3% ± 1.4% | pass |
| Tactic: target one (at random) | 35% to 60% | 54.1% ± 1.4% | pass |
| Tactic: play the middle | 35% to 60% | 53.7% ± 1.4% | pass |
| Tactic: slow it down | 35% to 60% | 51.8% ± 1.4% | pass |
| Tactic: protect my partner | 35% to 60% | 51.1% ± 1.4% | pass |

## The ranges on screen are honest

The estimate a player sees against the real chance, measured with eighty matches, with any tactic. The error should be as large as the estimate itself says: 1.0 is exactly honest, more is too sure of itself, less is too modest.

| | Target | Measured | |
| --- | --- | --- | --- |
| 0% scouted, 12 simulations | error 0.8 to 1.2 times | 0.85 (range 29% wide, real chance inside 76%) | pass |
| 50% scouted, 12 simulations | error 0.8 to 1.2 times | 1.05 (range 23% wide, real chance inside 72%) | pass |
| 100% scouted, 12 simulations | error 0.8 to 1.2 times | 1.16 (range 19% wide, real chance inside 64%) | pass |
| 100% scouted, 40 simulations | error 0.8 to 1.2 times | 1.08 (range 12% wide, real chance inside 60%) | pass |
| 0% scouted, 40 simulations | error 0.8 to 1.2 times | 0.88 (range 24% wide, real chance inside 74%) | pass |
| Too hopeful without scouting | less than 4 points | 0.3% ± 0.8% | pass |
| Points that strength alone cannot explain | 1.7% ± 0.4 | 1.60% | pass |
| Surprise without scouting | 10% ± 3 | 7.3% | pass |
| Chance from points against matches won | the same within 3 points | 45.5% and 45.7% | pass |

## Shouting is no magic

The same matches with silence and with a random shout from the list. Shouting just anything should not help or hurt much.

| | Target | Measured | |
| --- | --- | --- | --- |
| Random shout against silence | within 6 points | -0.6% ± 1.9% | pass |
