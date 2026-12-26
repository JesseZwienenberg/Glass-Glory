# Balance of the career

Written by `npm run calibrate:career` on 2026-12-26. 16 of 16 targets met.

Bots play whole careers, and every match in them is played by the engine. The good player picks the best shot by rollouts at each key point; all others use the standard AI.

| | Target | Measured | |
| --- | --- | --- | --- |
| A good player reaches level 1 | always | 8 of 8 | pass |
| Years to level 1, median | 7 to 9 | 7.0 (6.0 to 7.2) | pass |
| Levels of strength per year, good player | 0.8 to 1 | 0.83 | pass |
| Share of own matches won, good player | 0.5 to 0.7 | 0.69 | pass |
| Own matches per year | 25 to 30 | 28.2 | pass |
| Tournament matches per weekend, average player | 1.6 to 2.4 | 1.96 | pass |
| Share of tournaments won, average player | 0.1 to 0.35 | 0.26 | pass |
| Levels of strength per year, average player | 0.7 to 1 | 0.79 | pass |
| Longest losing streak | at most 12 (typical career) | 5 (worst 10) | pass |
| Longest time in one division | at most 8 competitions | 5 (worst 9) | pass |
| Rating won in 6 years, sensible training | reference | 4.15 | pass |
| ... the same, never changes team | 0.5 to 1.15 of it | 3.12 (0.75) | pass |
| ... the same, only attacking sessions | 0.65 to 1.2 of it | 4.01 (0.97) | pass |
| ... the same, only defending sessions | 0.65 to 1.2 of it | 4.40 (1.06) | pass |
| Strength won with random weeks | 0.5 to 0.85 of sensible ones | 0.83 | pass |
| Size of the save | below 400 kB | 212 kB | pass |

## Every career

```
good       1  rating 7.4 6.5 5.6 4.9 3.4 2.3 | strength 3.3 | level 1 6.3 | clubs 8, up 9, down 4, offers 7
good       2  rating 8.0 6.4 6.0 4.6 3.5 2.4 | strength 3.2 | level 1 7.0 | clubs 8, up 7, down 5, offers 13
good       3  rating 7.5 5.9 4.5 3.6 2.7 1.5 | strength 3.3 | level 1 6.0 | clubs 10, up 6, down 3, offers 11
good       4  rating 6.7 6.1 5.3 4.6 4.0 2.9 | strength 3.5 | level 1 7.0 | clubs 14, up 3, down 5, offers 18
good       5  rating 7.0 6.3 5.2 4.3 3.9 2.4 1.7 | strength 2.9 | level 1 7.1 | clubs 9, up 7, down 2, offers 8
good       6  rating 7.6 5.9 4.7 3.8 2.7 2.4 1.7 | strength 2.7 | level 1 7.1 | clubs 10, up 7, down 4, offers 10
good       7  rating 7.3 6.1 5.8 4.7 3.9 2.1 1.6 | strength 2.4 | level 1 7.2 | clubs 11, up 9, down 5, offers 10
good       8  rating 7.5 6.4 5.2 3.1 2.8 2.4 2.1 | strength 2.9 | level 1 7.2 | clubs 10, up 7, down 5, offers 12
average    1  rating 7.9 6.9 6.8 5.6 5.0 3.5 | strength 3.7 | level 1 - | clubs 6, up 8, down 3, offers 5
average    2  rating 7.8 7.5 6.3 6.4 6.1 4.7 | strength 3.8 | level 1 - | clubs 4, up 4, down 1, offers 6
average    3  rating 7.7 7.5 6.9 5.7 5.1 4.4 | strength 3.6 | level 1 - | clubs 7, up 5, down 6, offers 10
average    4  rating 8.1 6.9 7.0 5.7 4.6 4.0 | strength 3.5 | level 1 - | clubs 4, up 8, down 4, offers 4
average    5  rating 8.0 7.5 6.1 6.0 5.0 3.5 | strength 3.9 | level 1 - | clubs 6, up 7, down 3, offers 7
average    6  rating 7.9 8.3 7.6 6.3 5.7 5.8 | strength 3.8 | level 1 - | clubs 3, up 5, down 3, offers 1
average    7  rating 8.4 7.4 7.1 5.6 4.8 4.7 | strength 3.5 | level 1 - | clubs 4, up 5, down 2, offers 2
average    8  rating 7.6 7.4 5.7 5.1 4.1 3.3 | strength 3.5 | level 1 - | clubs 7, up 5, down 2, offers 6
random     1  rating 8.1 7.3 6.4 6.6 5.8 4.8 | strength 4.4 | level 1 - | clubs 3, up 8, down 4, offers 2
random     2  rating 8.4 7.6 7.3 6.3 5.2 5.1 | strength 4.3 | level 1 - | clubs 4, up 6, down 2, offers 3
random     3  rating 7.6 7.1 6.1 5.9 5.1 4.1 | strength 4.2 | level 1 - | clubs 5, up 8, down 6, offers 5
random     4  rating 7.8 7.5 6.4 6.0 5.5 4.9 | strength 4.6 | level 1 - | clubs 7, up 3, down 3, offers 7
random     5  rating 7.4 6.9 6.8 5.3 5.2 4.8 | strength 4.2 | level 1 - | clubs 6, up 4, down 3, offers 5
random     6  rating 8.2 7.4 6.9 6.6 5.5 5.0 | strength 4.7 | level 1 - | clubs 6, up 3, down 3, offers 4
random     7  rating 8.4 7.8 6.7 6.4 5.7 5.6 | strength 4.5 | level 1 - | clubs 5, up 4, down 4, offers 6
random     8  rating 7.9 7.6 6.3 6.4 5.6 4.8 | strength 4.6 | level 1 - | clubs 5, up 5, down 3, offers 5
loyal      1  rating 7.9 6.7 6.0 5.6 5.4 5.1 | strength 3.7 | level 1 - | clubs 1, up 7, down 4, offers 32
loyal      2  rating 7.8 7.5 6.5 6.3 6.6 5.8 | strength 4.1 | level 1 - | clubs 1, up 5, down 2, offers 24
loyal      3  rating 7.7 7.2 6.8 6.1 5.5 4.4 | strength 4.2 | level 1 - | clubs 1, up 4, down 2, offers 38
loyal      4  rating 8.1 7.0 7.1 6.6 5.8 5.5 | strength 3.9 | level 1 - | clubs 1, up 6, down 2, offers 16
loyal      5  rating 8.0 7.4 6.3 5.6 4.5 3.9 | strength 3.7 | level 1 - | clubs 1, up 8, down 3, offers 30
loyal      6  rating 7.9 8.3 7.6 6.7 6.7 6.7 | strength 4.5 | level 1 - | clubs 1, up 2, down 1, offers 20
loyal      7  rating 8.4 7.4 7.1 6.2 5.9 5.5 | strength 4.1 | level 1 - | clubs 1, up 3, down 1, offers 28
loyal      8  rating 7.6 7.3 6.2 5.7 6.0 5.3 | strength 4.1 | level 1 - | clubs 1, up 7, down 4, offers 36
attacker   1  rating 7.9 6.9 6.2 6.0 5.6 5.0 | strength 4.1 | level 1 - | clubs 4, up 7, down 3, offers 3
attacker   2  rating 8.4 7.6 6.1 5.7 4.7 4.6 | strength 3.9 | level 1 - | clubs 5, up 5, down 3, offers 5
attacker   3  rating 7.4 6.8 5.9 5.8 4.6 3.7 | strength 3.8 | level 1 - | clubs 6, up 6, down 4, offers 6
attacker   4  rating 8.0 7.3 6.4 6.1 5.6 4.4 | strength 4.0 | level 1 - | clubs 4, up 9, down 5, offers 4
attacker   5  rating 7.8 6.8 6.4 5.6 4.7 4.3 | strength 3.8 | level 1 - | clubs 8, up 7, down 8, offers 9
attacker   6  rating 7.9 7.1 6.4 5.9 4.6 4.4 | strength 4.0 | level 1 - | clubs 6, up 5, down 2, offers 5
attacker   7  rating 8.4 7.4 6.8 5.4 4.5 4.0 | strength 3.8 | level 1 - | clubs 7, up 4, down 3, offers 8
attacker   8  rating 7.6 7.7 6.8 7.1 5.5 4.6 | strength 3.9 | level 1 - | clubs 7, up 4, down 4, offers 8
defender   1  rating 7.9 8.0 6.7 6.5 5.7 4.9 | strength 3.7 | level 1 - | clubs 3, up 6, down 4, offers 2
defender   2  rating 7.8 6.7 6.7 5.7 4.9 4.3 | strength 3.5 | level 1 - | clubs 4, up 5, down 1, offers 3
defender   3  rating 7.4 6.9 5.9 5.0 4.2 2.9 | strength 3.7 | level 1 - | clubs 7, up 7, down 4, offers 6
defender   4  rating 7.3 6.8 6.3 5.8 5.1 3.7 | strength 3.8 | level 1 - | clubs 7, up 7, down 5, offers 7
defender   5  rating 7.6 7.0 6.1 5.3 4.4 3.6 | strength 4.3 | level 1 - | clubs 7, up 3, down 0, offers 6
defender   6  rating 7.5 7.1 6.9 5.9 5.0 3.7 | strength 3.7 | level 1 - | clubs 5, up 4, down 2, offers 7
defender   7  rating 8.4 7.7 7.0 6.1 5.3 4.0 | strength 4.0 | level 1 - | clubs 6, up 5, down 4, offers 10
defender   8  rating 7.6 7.4 6.8 6.1 5.5 4.8 | strength 4.3 | level 1 - | clubs 6, up 5, down 3, offers 8
```
