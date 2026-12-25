# Court styles

Jesse chose **Floodlight** on 2026-12-25. Step 2 builds the match in this look. Screenprint and Scale model stay online only for comparison and can be deleted once step 2 has taken over what it needs.

These pages are a stand-in: the point in `shared/rally.ts` is scripted for looks and is not the engine in `src/sim`.

## The look

- **Mood:** a night match in a dark club. The blue court is the only large bright area; the hall, crowd and warm bar windows stay behind it.
- **Colours:** court `#1452d8`, ground `#050b16`, panels `rgb(6 14 30 / .88)`, text `#f3f6fb`, one accent `#ff5a36` (us, and the main button), ball `#e6f23c`, target and path `#ffe14d`.
- **Teams:** we wear orange, they wear white. That also differs in brightness, so it does not rest on hue alone.
- **Type:** Barlow Condensed 600, 700 and 800, self-hosted (OFL). Slanted ends on the score, the moment line and the main button.
- **Players:** faceted, eight-sided limbs, slightly large head, hands and racket. Character comes from height, girth, belly, hair, stance and stoop in `Look`.
- **Decision layers:** my reach is a plain tint with an orange outline, my partner's is hatched in white, the gap between us is dark stripes, the target is a yellow ellipse. Patterns differ as well as colours.
- **Frozen time:** the court loses some colour and brightness, the players keep theirs.

## What is worth taking over

| File | What it does |
| --- | --- |
| `floodlight/main.ts` | Court, hall, crowd, lights, glass and materials |
| `shared/figure.ts` | Builds a player as one skinned mesh from a `Look` |
| `shared/motion.ts` | Poses it: run, split step, swings with the racket on the ball at contact, mood after the point |
| `shared/overlay.ts` | The decision layers, drawn in shaders |
| `shared/post.ts` | Bloom and grading |
| `shared/app.ts` | Camera fitting per screen, freeze and slow motion, dragging, the quality steps |

## Know before you build on it

- **Speed on a phone is not measured.** The glass renders the court again for the far wall and both side walls. The quality steps turn the side mirrors off first, then the far one, when the frame rate stays under 46.
- Movement here is a list of timed moves. The engine will supply positions instead; `buildTrack` shows how step phase and body turn follow from them.
- Everyone is right-handed.
- `?still` stops the loop and gives `window.lab.at(time, view, decide)` for screenshots of an exact moment.
