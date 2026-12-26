# Balance of the career

Written by `npm run calibrate:career` on 2026-12-26, commit df7bb93. 16 of 16 targets met.

Bots play whole careers, and every match in them is played by the engine. The good player picks the best shot by rollouts at each key point; all others use the standard AI.

| | Target | Measured | |
| --- | --- | --- | --- |
| A good player reaches level 1 | always | 8 of 8 | pass |
| Years to level 1, median | 7 to 9 | 7.5 (5.5 to 8.7) | pass |
| Levels of strength per year, good player, with kit | 0.8 to 1 | 0.86 | pass |
| Share of own matches won, good player | 0.5 to 0.7 | 0.66 | pass |
| Own matches per year | 25 to 30 | 28.1 | pass |
| Tournament matches per weekend, average player | 1.6 to 2.4 | 2.02 | pass |
| Share of tournaments won, average player | 0.1 to 0.35 | 0.27 | pass |
| Levels of strength per year, average player, with kit | 0.7 to 1 | 0.85 | pass |
| Longest losing streak | at most 12 (typical career) | 5 (worst 10) | pass |
| Longest time in one division | at most 8 competitions | 6 (worst 8) | pass |
| Rating won in 6 years, sensible training | reference | 3.97 | pass |
| ... the same, never changes team | 0.5 to 1.15 of it | 2.66 (0.67) | pass |
| ... the same, only attacking sessions | 0.65 to 1.2 of it | 3.92 (0.99) | pass |
| ... the same, only defending sessions | 0.65 to 1.2 of it | 3.93 (0.99) | pass |
| Strength won with random weeks | 0.5 to 0.85 of sensible ones | 0.79 | pass |
| Size of the save | below 400 kB | 216 kB | pass |

## Every career

```
good       1  rating 6.9 6.6 6.0 4.9 3.8 3.3 1.7 | strength 3.6, kit 1.4 | level 1 7.2 | clubs 7, up 10, down 4, offers 5
good       2  rating 8.0 7.1 6.3 5.0 3.2 2.1 2.5 1.8 | strength 3.3, kit 1.1 | level 1 8.3 | clubs 6, up 11, down 2, offers 6
good       3  rating 6.9 6.5 5.8 5.1 3.9 3.9 2.5 2.2 | strength 3.3, kit 2.0 | level 1 8.7 | clubs 8, up 10, down 4, offers 5
good       4  rating 6.5 6.1 5.3 3.8 2.8 2.8 | strength 4.4, kit 1.5 | level 1 7.0 | clubs 8, up 7, down 2, offers 9
good       5  rating 7.5 6.7 5.2 4.5 3.2 2.7 2.1 | strength 3.8, kit 1.4 | level 1 7.7 | clubs 9, up 9, down 4, offers 9
good       6  rating 7.3 5.6 4.6 3.1 2.2 | strength 5.3, kit 1.5 | level 1 5.5 | clubs 12, up 5, down 3, offers 14
good       7  rating 7.2 5.7 5.4 4.4 3.4 2.8 1.9 | strength 3.8, kit 1.2 | level 1 7.2 | clubs 11, up 9, down 5, offers 11
good       8  rating 6.5 6.1 5.5 5.6 4.4 2.7 2.5 1.8 | strength 3.6, kit 1.4 | level 1 8.1 | clubs 13, up 8, down 7, offers 12
average    1  rating 7.9 7.5 7.0 6.2 5.5 4.3 | strength 4.5, kit 1.1 | level 1 - | clubs 4, up 6, down 1, offers 4
average    2  rating 8.0 7.7 7.5 6.7 6.5 5.3 | strength 4.7, kit 0.9 | level 1 - | clubs 5, up 6, down 4, offers 6
average    3  rating 8.4 7.7 7.4 6.0 4.9 3.2 | strength 4.6, kit 2.1 | level 1 - | clubs 7, up 8, down 3, offers 7
average    4  rating 7.8 7.6 6.8 6.1 5.1 4.5 | strength 4.4, kit 1.5 | level 1 - | clubs 5, up 6, down 4, offers 5
average    5  rating 7.8 7.4 6.8 5.8 5.5 4.1 | strength 4.5, kit 1.1 | level 1 - | clubs 4, up 4, down 1, offers 3
average    6  rating 7.9 7.4 6.4 6.3 5.7 5.0 | strength 4.4, kit 0.8 | level 1 - | clubs 7, up 5, down 4, offers 6
average    7  rating 7.6 8.0 7.1 7.0 5.4 4.6 | strength 4.6, kit 0.8 | level 1 - | clubs 6, up 6, down 3, offers 4
average    8  rating 7.1 7.3 6.3 6.2 5.3 4.4 | strength 4.3, kit 1.4 | level 1 - | clubs 6, up 4, down 2, offers 5
random     1  rating 9.0 8.0 7.0 6.5 5.7 6.1 | strength 5.4, kit 0.7 | level 1 - | clubs 3, up 5, down 2, offers 3
random     2  rating 7.9 7.1 6.4 6.4 5.5 4.8 | strength 5.2, kit 1.0 | level 1 - | clubs 5, up 4, down 0, offers 5
random     3  rating 7.8 7.5 6.8 5.9 5.6 4.9 | strength 5.3, kit 1.0 | level 1 - | clubs 7, up 4, down 4, offers 8
random     4  rating 8.1 7.3 7.0 6.3 5.4 5.0 | strength 5.3, kit 0.9 | level 1 - | clubs 4, up 7, down 2, offers 2
random     5  rating 8.3 7.7 6.5 6.1 5.4 4.6 | strength 5.1, kit 0.7 | level 1 - | clubs 4, up 6, down 3, offers 6
random     6  rating 8.0 7.8 6.9 6.5 6.4 5.5 | strength 5.7, kit 0.7 | level 1 - | clubs 4, up 4, down 1, offers 3
random     7  rating 8.2 7.3 6.9 6.5 5.6 5.4 | strength 5.3, kit 0.8 | level 1 - | clubs 5, up 4, down 3, offers 5
random     8  rating 8.2 8.2 7.7 6.9 6.1 5.4 | strength 5.3, kit 0.9 | level 1 - | clubs 5, up 4, down 2, offers 3
loyal      1  rating 7.9 7.5 7.0 6.3 6.0 5.3 | strength 4.5, kit 0.7 | level 1 - | clubs 1, up 6, down 3, offers 11
loyal      2  rating 8.0 7.7 7.5 6.7 6.5 5.9 | strength 4.8, kit 0.6 | level 1 - | clubs 1, up 5, down 3, offers 16
loyal      3  rating 8.4 7.7 6.7 6.9 5.9 5.3 | strength 5.0, kit 1.1 | level 1 - | clubs 1, up 5, down 4, offers 32
loyal      4  rating 7.8 7.8 7.8 6.7 6.5 6.1 | strength 4.7, kit 0.9 | level 1 - | clubs 1, up 4, down 1, offers 11
loyal      5  rating 7.6 6.8 5.8 5.3 4.9 4.3 | strength 4.5, kit 1.5 | level 1 - | clubs 1, up 6, down 2, offers 34
loyal      6  rating 7.9 8.0 7.2 7.0 7.5 7.0 | strength 4.9, kit 0.6 | level 1 - | clubs 1, up 5, down 4, offers 13
loyal      7  rating 7.3 7.5 7.5 6.3 6.1 6.0 | strength 4.8, kit 0.6 | level 1 - | clubs 1, up 5, down 3, offers 25
loyal      8  rating 7.9 7.0 6.9 6.7 6.1 6.0 | strength 4.9, kit 0.8 | level 1 - | clubs 1, up 5, down 3, offers 35
attacker   1  rating 7.9 7.8 6.9 6.2 4.9 4.4 | strength 4.7, kit 1.3 | level 1 - | clubs 4, up 7, down 3, offers 2
attacker   2  rating 8.4 8.0 7.2 6.8 6.3 5.3 | strength 4.9, kit 1.1 | level 1 - | clubs 4, up 6, down 4, offers 5
attacker   3  rating 8.0 6.8 6.5 5.9 5.4 4.1 | strength 4.6, kit 2.2 | level 1 - | clubs 6, up 8, down 6, offers 6
attacker   4  rating 7.8 7.2 6.7 5.6 4.8 3.8 | strength 4.4, kit 1.6 | level 1 - | clubs 5, up 5, down 2, offers 5
attacker   5  rating 8.1 6.9 6.4 5.8 4.4 3.8 | strength 4.7, kit 1.3 | level 1 - | clubs 6, up 8, down 3, offers 5
attacker   6  rating 7.9 8.1 6.6 5.4 4.7 4.1 | strength 4.7, kit 1.3 | level 1 - | clubs 5, up 6, down 3, offers 5
attacker   7  rating 7.5 6.6 7.0 6.3 5.5 5.2 | strength 4.4, kit 0.7 | level 1 - | clubs 4, up 6, down 4, offers 2
attacker   8  rating 7.8 7.6 6.4 6.2 5.6 5.1 | strength 4.6, kit 0.9 | level 1 - | clubs 6, up 7, down 5, offers 5
defender   1  rating 7.9 7.6 6.3 5.6 5.5 4.5 | strength 4.5, kit 0.7 | level 1 - | clubs 6, up 5, down 4, offers 5
defender   2  rating 8.5 7.6 6.7 5.8 5.5 4.3 | strength 4.4, kit 1.0 | level 1 - | clubs 5, up 7, down 4, offers 5
defender   3  rating 8.0 6.8 7.1 5.9 5.4 4.8 | strength 4.7, kit 1.2 | level 1 - | clubs 8, up 6, down 6, offers 8
defender   4  rating 8.1 7.2 7.2 5.9 5.1 4.5 | strength 4.7, kit 0.8 | level 1 - | clubs 4, up 4, down 0, offers 4
defender   5  rating 8.2 7.3 6.5 5.9 4.5 4.1 | strength 4.8, kit 1.6 | level 1 - | clubs 8, up 5, down 3, offers 8
defender   6  rating 8.0 7.8 6.8 6.3 5.3 4.5 | strength 4.6, kit 1.3 | level 1 - | clubs 5, up 6, down 3, offers 4
defender   7  rating 7.5 7.4 7.2 6.8 5.7 4.1 | strength 4.5, kit 1.4 | level 1 - | clubs 6, up 5, down 2, offers 6
defender   8  rating 7.8 7.0 6.1 6.0 5.4 4.9 | strength 4.8, kit 1.0 | level 1 - | clubs 8, up 2, down 4, offers 6
```
