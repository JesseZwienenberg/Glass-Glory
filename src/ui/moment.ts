/** One decision, back on court with time standing still: what was chosen, and what was better. */
import { effect } from '@preact/signals';
import { Kind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { fenceEdge, perfectFlight, previewShot } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { trace } from '../match/film.ts';
import { SHARP, coverage, lightOf, newField, newLight, theirReach } from '../match/read.ts';
import { asSeen } from '../match/review.ts';
import { rewind } from '../match/session.ts';
import type { Names } from '../match/story.ts';
import type { Position } from '../puzzles/types.ts';
import { wide } from '../app/shape.ts';
import { play, theDirector } from '../app/state.ts';
import type { Tag } from '../view/director.ts';
import { toScene } from '../view/space.ts';

export interface Shown {
  position: Position;
  names: Names;
  mine: Choice;
  best: Choice;
  /** My choice was fine: `best` is what I played, and nothing is compared. */
  fine: boolean;
  /** Light on the floor they leave open, sharp enough to give the answer away. */
  light: boolean;
}

/** Puts the moment on court. Null when it was played with an older engine. */
export function showMoment({ position, names, mine, best, fine, light }: Shown): { seen: Rally; leave: () => void } | null {
  const d = theDirector();
  const { setup, me, log, at: step } = position;
  const team = teamOf(me) as 0 | 1;
  let back: ReturnType<typeof rewind>;
  try {
    back = rewind(setup, me, log, step, true);
  } catch {
    return null;
  }
  const { rally, film } = back;
  const contact = rally.contacts[best.contact]!;
  film!.pending = { hitter: rally.hitter, contact };
  const last = film!.strokes.at(-1);
  const serve = contact.kind === Kind.Serve;
  const at = !last ? 0.2 : serve ? last.at + 1.15 : last.at + Math.max(0.1, contact.t - 0.3);
  d.on = { ...d.on, freeze: undefined, over: undefined, end: undefined, drag: undefined, swipe: undefined };
  d.view = 'behind';
  d.roll(film!, { from: at - 0.02, freezeAt: at });
  const p = previewShot(rally, best);
  const other = perfectFlight(rally, mine);
  const dir = facing(team);
  const side = Math.sign(best.tx);
  const close = Math.hypot(mine.tx - best.tx, mine.ty - best.ty) < 1.2;
  // The same ball from the same place in time: then it was about where I went afterwards.
  const stand = !fine && close && mine.shot === best.shot && mine.contact === best.contact && !Number.isNaN(best.px);
  const ours = [newField(), newField()] as const;
  const spot = Number.isNaN(best.px) ? contact : { x: best.px, y: best.py };
  if (stand) coverage(rally, best, me, ours);
  d.layers({
    ellipse: p.ellipse,
    box: serve ? { x0: Math.min(0, side * 5), x1: Math.max(0, side * 5), y0: 0, y1: SERVICE_LINE * dir } : { x0: -5, x1: 5, y0: 0, y1: 10 },
    fence: serve ? fenceEdge(rally, best) : null,
    focus: stand ? 'stand' : 'aim', ours: stand ? lightOf(ours[0], ours[1], SHARP, -dir, newLight()).field : null, foes: serve || !light ? null : lightOf(...theirReach(rally, best, [newField(), newField()]), SHARP, dir, newLight()).field,
    from: contact, me: spot, goal: spot,
    path: trace(p.flight), landed: p.time, incoming: last?.path ?? null,
    come: last ? [at - last.at, contact.t] : [0, 0], contact, danger: null,
    other: fine ? null : { path: trace(other), landed: other.bounced ? other.bounceT : other.endT, spot: Number.isNaN(mine.px) ? { x: contact.x, y: contact.y } : { x: mine.px, y: mine.py } },
  });
  const tags: Tag[] = names.names.map((text, seat) => ({ seat, text, tone: teamOf(seat) === team ? 'us' : 'them' }));
  tags.push({ at: toScene(best.tx, best.ty), text: fine ? 'Your choice' : 'Better', tone: 'target', size: 1 });
  if (!fine && !close) tags.push({ at: toScene(mine.tx, mine.ty), text: 'Your choice', tone: 'note', size: 0.4 });
  d.setTags(tags);
  // A phone may be turned while this is on the screen.
  const still = effect(() => (wide.value ? d.setInsets(24, 24) : d.setInsets(84, 292)));
  return {
    seen: asSeen(rally),
    leave: () => {
      still();
      // A second try has already taken over the court.
      if (play.value) return;
      d.layers(null);
      d.setTags([]);
    },
  };
}
