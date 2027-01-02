/**
 * One run from start to end, for somebody who goes after a smash or goes through the gate beside the net. The engine makes such a run out of pieces: along
 * with the ball at a walk, a sprint once they see where it goes, a corner in the gate. A body that does all of that stops and starts again, and slides
 * along the post. A person sees the smash go to that side and makes one run of it, around the post in a curve. So the picture only takes from the engine where and
 * when a run begins and ends, and works out itself what is in between.
 */
import { Kind, awaits } from '../sim/contact.ts';
import { HALF_WIDTH, teamOf } from '../sim/court.ts';
import { isOutside, type Spot } from '../sim/movement.ts';
import { ballAt, place, tryOf, type Film } from '../match/film.ts';
import { MIDDLE, beside, clear } from './gate.ts';
import { clamp, looks, mix, smooth, type P2 } from './space.ts';

/** Where somebody is at a moment, and how fast they go there. */
export interface Going extends P2 { vx: number; vz: number }
export interface Dash {
  from: number;
  to: number;
  /** When they are in the gate, and on which side of the fence they are after that. Without a gate they stay where they are. */
  gate: number | null;
  out: boolean;
  at: (t: number) => P2;
}

/** How many places of a way are looked at. */
const PLACES = 48;
/** How far from straight ahead somebody may go in the gate, in radians: any more and a shoulder is in the post or in the wire. */
const ASKEW = 0.55;
/** Metres per second per second that legs can push: to get going, to brake, and to the side in a curve. Nobody does more than this when there is time, and `HARDER` times as much when there isn't. */
const LEGS = { starts: 5, brakes: 5, turns: 13 } as const;
const HARDER = [1, 1.4, 2, 2.8, 4, 6, 10] as const;
/** Nobody runs faster than this for it if they can help it, or slower than this, in metres per second: then they are early, and wait there. */
const PACE = { most: 5.6, least: 1.3 } as const;
/** Whoever runs after a ball would rather be there early: this part of the time, this many seconds at the most and at the least, as far as their legs can do that without more effort than this. */
const EARLY = { part: 0.15, most: 0.35, least: 0.15, hard: 1.4 } as const;
/** But not when they have to slow down by more than this in the gate, in metres per second, and get going again after it: that looks like somebody who hesitates. */
const BRAKES = 0.6;
/** By how much they do that on a way with these speeds. */
function dips(v: Float64Array): number {
  let [most, high, low] = [0, v[0]!, v[0]!];
  for (const is of v) {
    if (is > high) [high, low] = [is, is];
    low = Math.min(low, is);
    most = Math.max(most, Math.min(high, is) - low);
  }
  return most;
}
/** Seconds of the speed that they have when they start in which they bend off to where they are going. */
const BENDS = 0.7;

/** The place at share `k` between two places, for somebody who goes the way of `m` at the first and of `n` at the second. */
const curve = (a: P2, m: P2, b: P2, n: P2, k: number): P2 => {
  const [k2, k3] = [k * k, k * k * k];
  const [h, i, j, l] = [2 * k3 - 3 * k2 + 1, k3 - 2 * k2 + k, 3 * k2 - 2 * k3, k3 - k2];
  return { x: h * a.x + i * m.x + j * b.x + l * n.x, z: h * a.z + i * m.z + j * b.z + l * n.z };
};
const between = (a: P2, b: P2): number => Math.hypot(b.x - a.x, b.z - a.z);

/** Which way they go at the start: on as they went, as far as that takes them, and bit by bit to where they want to be. */
const sets = (a: Going, b: P2, n: P2): P2 => {
  const far = between(a, b);
  const own = { x: 1.5 * (b.x - a.x) - 0.5 * n.x, z: 1.5 * (b.z - a.z) - 0.5 * n.z };
  const v = Math.hypot(a.vx, a.vz);
  const k = smooth(v / 2.5);
  const long = Math.min(1, far / Math.max(1e-6, v * BENDS)) * BENDS * 2;
  return { x: mix(own.x, a.vx * long, k), z: mix(own.z, a.vz * long, k) };
};
/** And at the end, where it only counts when they are still running. */
const lands = (a: P2, m: P2, b: Going): P2 => {
  const own = { x: 1.5 * (b.x - a.x) - 0.5 * m.x, z: 1.5 * (b.z - a.z) - 0.5 * m.z };
  const k = smooth((Math.hypot(b.vx, b.vz) - 1) / 2);
  const long = Math.min(BENDS, between(a, b) / Math.max(1e-6, Math.hypot(b.vx, b.vz)));
  return { x: mix(own.x, b.vx * long, k), z: mix(own.z, b.vz * long, k) };
};

/** How somebody goes from one place to another: along which places, and at which of them they are in the gate, or -1. */
export interface Bend { places: P2[]; through: number }
/**
 * The way from `a` to `b` for somebody whose own `end` of the court is 1 or -1. `side`: they go through the gate on this side of the court, 1 or -1, and are
 * outside after that if `out`. 0 for a way without a gate in it, with `out` for where all of it is.
 */
export function wayAround(a: Going, b: Going, end: number, side: number, out: boolean): Bend {
  const places: P2[] = [];
  let through = -1;
  if (side) {
    const gate = { x: side * HALF_WIDTH, z: end * MIDDLE };
    const ahead = side * (out ? 1 : -1);
    // Halfway between the way there and the way on, as far as the gate allows.
    const [p, q] = [between(a, gate), between(gate, b)];
    const way = { x: (gate.x - a.x) / Math.max(0.2, p) + (b.x - gate.x) / Math.max(0.2, q), z: (gate.z - a.z) / Math.max(0.2, p) + (b.z - gate.z) / Math.max(0.2, q) };
    const yaw = clamp(Math.atan2(way.z, Math.max(1e-6, way.x * ahead)), -ASKEW, ASKEW);
    const [cx, cz] = [Math.cos(yaw) * ahead, Math.sin(yaw)];
    const m = { x: cx * p, z: cz * p };
    const n = { x: cx * q, z: cz * q };
    through = clamp(Math.round((PLACES * p) / Math.max(1e-6, p + q)), 8, PLACES - 8);
    const [s, l] = [sets(a, gate, m), lands(gate, n, b)];
    for (let i = 0; i <= PLACES; i++) places.push(i <= through ? curve(a, s, gate, m, i / through) : curve(gate, n, b, l, (i - through) / (PLACES - through)));
  } else {
    const m = sets(a, b, { x: b.x - a.x, z: b.z - a.z });
    const l = lands(a, m, b);
    for (let i = 0; i <= PLACES; i++) places.push(curve(a, m, b, l, i / PLACES));
  }
  /** Whether they are outside at place `i`. */
  const beyond = (i: number): boolean => (side && i <= through ? !out : out);
  // Like something that wants to be straight and is held at both ends and in the gate: clear of the wire, the post and the net, with as little of a bend as that takes.
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 2; i < PLACES - 1; i++) {
      if (i === through) continue;
      const [a, b, c, d] = [places[i - 2]!, places[i - 1]!, places[i + 1]!, places[i + 2]!];
      places[i] = clear({ x: (4 * (b.x + c.x) - a.x - d.x) / 6, z: (4 * (b.z + c.z) - a.z - d.z) / 6 }, beyond(i), end);
    }
  }
  return { places, through };
}

/** The same for somebody who walks there from a standstill or nearly, as places to go past one after the other: without the first one, and with `b` as the last. */
export function pastPost(a: P2 & Partial<Going>, b: P2, end: number, out: boolean): P2[] {
  const { places } = wayAround({ x: a.x, z: a.z, vx: a.vx ?? 0, vz: a.vz ?? 0 }, { x: b.x, z: b.z, vx: 0, vz: 0 }, end, Math.sign(out ? b.x : a.x), out);
  const all: P2[] = [];
  let was = places[0]!;
  for (const p of places.slice(1, -1)) {
    if (between(p, was) < APART || between(p, b) < APART) continue;
    all.push((was = p));
  }
  return [...all, { x: b.x, z: b.z }];
}
/** Metres between two of those. */
const APART = 0.2;

/** Seconds for a way with these places, no faster than `most` anywhere. Fills `v` with how fast they go at each. */
function takes(far: Float64Array, bend: Float64Array, first: number, last: number, most: number, hard: number, v: Float64Array): number {
  const n = far.length;
  v[0] = first;
  for (let i = 1; i < n; i++) v[i] = Math.min(most, Math.sqrt((LEGS.turns * hard) / Math.max(1e-3, bend[i]!)), Math.sqrt(v[i - 1]! ** 2 + 2 * LEGS.starts * hard * far[i]!));
  v[n - 1] = Math.min(v[n - 1]!, last);
  // Whoever comes in too fast for the first curve brakes as hard as it takes.
  for (let i = n - 2; i > 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * LEGS.brakes * hard * far[i + 1]!));
  for (let i = 1; i < n && v[i - 1]! > v[i]!; i++) v[i] = Math.max(v[i]!, Math.sqrt(Math.max(0, v[i - 1]! ** 2 - 2 * LEGS.brakes * Math.max(hard, 1.8) * far[i]!)));
  let all = 0;
  for (let i = 1; i < n; i++) all += (2 * far[i]!) / Math.max(1e-3, v[i - 1]! + v[i]!);
  return all;
}

/** The run from `a` at `from` to `b` at `to`: the rest is as in `wayAround`. `hurries`: they run as hard as they can, this many metres per second at the most, and are there early if possible. 0 for whoever doesn't. */
export function dash(a: Going, from: number, b: Going, to: number, end: number, side: number, out: boolean, hurries = 0): Dash {
  const { places, through } = wayAround(a, b, end, side, out);
  const n = PLACES + 1;
  const [far, bend, v] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  for (let i = 1; i < n; i++) far[i] = between(places[i - 1]!, places[i]!);
  for (let i = WIDE; i < n - WIDE; i++) {
    const [p, q, r] = [places[i - WIDE]!, places[i]!, places[i + WIDE]!];
    const [x, z, u, w] = [q.x - p.x, q.z - p.z, r.x - q.x, r.z - q.z];
    bend[i] = Math.abs(Math.atan2(x * w - z * u, x * u + z * w)) / Math.max(0.05, (Math.hypot(x, z) + Math.hypot(u, w)) / 2);
  }
  const time = to - from;
  const first = Math.hypot(a.vx, a.vz);
  const last = Math.hypot(b.vx, b.vz);
  // As calmly as it can be done in this time, and at one pace: the slowest one with which they are there.
  let hard: number = HARDER.at(-1)!;
  let quick = 12;
  let ends = last;
  const soon = hurries ? time - Math.min(EARLY.part * time, EARLY.most) : time;
  for (const h of HARDER) {
    const top = h < 4 ? PACE.most : 12;
    const best = takes(far, bend, first, last, top, h, v);
    if (best > time || (best > soon && h < EARLY.hard)) continue;
    /** The slowest pace with which they are there after so many seconds, when they go this fast at the end. */
    const pace = (goal: number, ends: number): number => {
      let [lo, hi]: [number, number] = [PACE.least, top];
      if (takes(far, bend, first, ends, lo, h, v) <= goal) hi = lo;
      for (let i = 0; i < 14 && hi - lo > 1e-3; i++) {
        const half = (lo + hi) / 2;
        if (takes(far, bend, first, ends, half, h, v) > goal) lo = half;
        else hi = half;
      }
      return hi;
    };
    [hard, quick] = [h, pace(time, last)];
    if (soon < time && h <= EARLY.hard) {
      takes(far, bend, first, last, quick, h, v);
      const most = Math.max(BRAKES, dips(v));
      const fast = Math.min(hurries, pace(soon, 0));
      // Whoever is there early stands still for a moment before the ball comes.
      for (let k = 0; k < 6; k++) {
        const less = mix(fast, quick, k / 6);
        if (takes(far, bend, first, 0, less, h, v) > time - EARLY.least || dips(v) > most) continue;
        [quick, ends] = [less, 0];
        break;
      }
    }
    break;
  }
  const all = takes(far, bend, first, ends, quick, hard, v);
  // Not even then: a little faster everywhere.
  const rate = Math.max(1, all / Math.max(1e-3, time));
  const when = new Float64Array(n);
  for (let i = 1; i < n; i++) when[i] = when[i - 1]! + (2 * far[i]!) / Math.max(1e-3, v[i - 1]! + v[i]!) / rate;
  const at = (t: number): P2 => {
    const u = t - from;
    if (u <= 0) return places[0]!;
    if (u >= when[n - 1]!) return places[n - 1]!;
    let [lo, hi] = [0, n - 1];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (when[mid]! <= u) lo = mid;
      else hi = mid;
    }
    const [w, d] = [u - when[lo]!, when[hi]! - when[lo]!];
    const [is, then] = [v[lo]! * rate, v[hi]! * rate];
    const s = is * w + ((then - is) * w * w) / (2 * Math.max(1e-6, d));
    const k = clamp(s / Math.max(1e-6, far[hi]!), 0, 1);
    const [p, q] = [places[lo]!, places[hi]!];
    return { x: mix(p.x, q.x, k), z: mix(p.z, q.z, k) };
  };
  return { from, to, gate: side ? from + when[through]! : null, out, at };
}
/** How many times a way is made straighter, and how many places on either side say how it bends. */
const ROUNDS = 60;
const WIDE = 2;

/** Seconds between the moments at which the engine is asked where somebody is, how long before and after the gate a run through it can last, and how long it has to be at the least. */
const LOOKS = 0.04;
const LONGEST = { before: 3.2, after: 1 } as const;
/** Whoever is steered goes where the thumb says until right before the gate, and again right after it. */
const STEERED = { before: 0.5, after: 0.4 } as const;
/** Seconds in which somebody stops who can do that at once in the engine. */
const STOPS = 0.25;
const SHORTEST = 0.3;
/** Seconds after a smash over the side was hit in which they see that, seconds after their own stroke in which nobody runs off yet, and seconds after the gate in which somebody who comes back in can turn around. */
const SEES = 0.25;
const FINISHES = 0.3;
const IS_IN = 0.25;
/** Nobody comes closer to a ball than `near` metres on the way to where they play it while it is lower than `low`, up to so many seconds before they do. */
const CLEAR = { near: 0.9, low: 2.1 } as const;
const AT_BALL = 0.6;
/** Metres that somebody can go the other way for a moment without that being another run. */
const BACK = 0.25;
/** Seconds in which somebody who goes to the other side of the fence and back was never really there. */
const TURNS_BACK = 0.5;
/** Whoever stands still first sets off this many seconds before the engine lets them, when they have moved so many metres by then. */
const SOONER = 0.2;
const STILL = 0.05;
/** Whoever taps the net because the smash is too good has stood there for this many seconds by then. */
export const TAPS_FROM = 0.3;

/** When somebody is on the other side of the fence, after stroke `k`: outside by `now` or not. `since`: when they were there for the first time, if they slid along the wire and were back for a moment. */
export interface Flip { k: number; since: number; crosses: number; now: boolean }
/**
 * The times that count. Whoever turns around in the gate didn't go through it. And whoever does that twice goes through once, on a run that begins before the
 * first time: or they would be in, go out again to begin their run there, and fly back in to be at the ball in time.
 */
export function throughs(flips: readonly Flip[]): Flip[] {
  const all = flips.map((f) => ({ ...f }));
  for (let i = 1; i < all.length; ) {
    const [a, b, c] = [all[i - 1]!, all[i]!, all[i + 1]];
    if (b.crosses - a.crosses < TURNS_BACK) {
      if (c && c.crosses - b.crosses < TURNS_BACK) c.since = a.since;
      all.splice(i - 1, 2);
    } else i++;
  }
  return all;
}

/** The runs of one player in a film that are made here: after a smash, and through the gate. `stands`: where the body is wanted at a moment, `hits`: when they hit a ball, and `until`: when the point is over and they walk away. */
export function dashesOf(film: Film, seat: number, stands: (t: number) => P2, hits: readonly number[], until = Infinity): Dash[] {
  const all: Dash[] = [];
  const end = -looks(seat);
  const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const fastest = film.legs[seat]!.topSpeed * film.legs[seat]!.sprint;
  const is = (t: number): Going & { out: boolean } => {
    const s = place(film, seat, t, spot);
    return { x: s.x, z: -s.y, vx: s.vx, vz: -s.vy, out: beside(s) };
  };
  const run = (from: number, latest: number, side: number, out: boolean, steered = false, hurries = 0, turns?: Dash): Dash | null => {
    const to = Math.min(latest, until);
    if (to - from < SHORTEST) return null;
    const [a, b] = [is(from), is(to)];
    if (turns) {
      const [p, q] = [turns.at(from), turns.at(from + LOOKS)];
      Object.assign(a, { vx: (q.x - p.x) / LOOKS, vz: (q.z - p.z) / LOOKS });
    }
    if (steered) {
      // They are not going to stop there, also when the thumb points at a place nearby.
      const was = is(to - STOPS);
      [b.vx, b.vz] = [(b.x - was.x) / STOPS, (b.z - was.z) / STOPS];
    }
    return dash({ ...a, ...(turns?.at(from) ?? stands(from)) }, from, { ...b, ...stands(to) }, to, end, side, out, hurries);
  };
  const add = (...one: Parameters<typeof run>): void => {
    const d = run(...one);
    if (d) all.push(d);
  };
  /** Whether nobody runs into the ball on this way, or right past it, while it is low enough for that. */
  const passes = (d: Dash): boolean => {
    for (let t = d.from; t < d.to - AT_BALL; t += LOOKS) {
      const [, x, y, z] = ballAt(film, t);
      const p = d.at(t);
      if (z < CLEAR.low && Math.hypot(p.x - x, p.z + y) < CLEAR.near) return false;
    }
    return true;
  };
  /** Whoever stands still at `from` goes later. */
  const later = (from: number, to: number): number => {
    const at = is(from);
    let t = from;
    while (t < to && between(at, is(t)) < STILL) t += LOOKS;
    return Math.max(from, t - SOONER);
  };
  /** What there is to know about the way of this player after stroke `k`. */
  const way = (k: number) => {
    const s = film.strokes[k]!;
    const next = film.strokes[k + 1];
    const plays = next ? next.shot !== 'serve' && next.hitter === seat : film.pending?.hitter === seat && film.pending.contact.kind !== Kind.Serve;
    const contact = !plays ? null : next ? next.contact : film.pending!.contact;
    const turns = s.turns.filter((q) => q.seat === seat);
    const bodies = [s.after[seat]!, ...turns.map((q) => q.body)];
    const last = next ? next.at : s.at + (contact ? contact.t : s.path.dead) + LONGEST.after;
    return { next, contact, turns, bodies, last };
  };
  /** Every time that the engine has them on the other side of the fence. */
  const flips: Flip[] = [];
  film.strokes.forEach((s, k) => {
    const { contact, bodies, last } = way(k);
    if (!bodies.some((b) => b.out || isOutside(b.tx)) && !(contact && isOutside(contact.x))) return;
    let was = is(s.at).out;
    for (let t = s.at + LOOKS; t < last + LOOKS; t += LOOKS) {
      const now = is(Math.min(t, last)).out;
      const crosses = Math.min(t - LOOKS / 2, last);
      if (now !== was) flips.push({ k, since: crosses, crosses, now });
      was = now;
    }
  });
  const through = throughs(flips);
  film.strokes.forEach((s, k) => {
    const { next, contact, turns, bodies } = way(k);
    const done = all.at(-1)?.to ?? -Infinity;
    for (const flip of through) {
      if (flip.k === k) {
        const { crosses, now } = flip;
        const gate = is(crosses);
        const by = turns.findLast((q) => q.body.since <= crosses - s.at)?.body ?? s.after[seat]!;
        const { before, after } = by.steered ? STEERED : LONGEST;
        const had = hits.findLast((h) => h < crosses) ?? -Infinity;
        const hit = hits.find((h) => h > crosses) ?? Infinity;
        // Back to where this run began: before that they went another way.
        const first = Math.max(all.at(-1)?.to ?? -Infinity, had, crosses - before, now ? s.at : -Infinity);
        const begun = flip.since > first ? flip.since : crosses;
        const post = is(begun);
        let [from, far] = [begun, 0];
        for (let u = begun; u >= first; u -= LOOKS) {
          const d = between(is(u), post);
          if (d < far - BACK) break;
          if (d >= far) [from, far] = [u, d];
        }
        if (from - LOOKS < first) from = first;
        // And on to the ball, or for as long as they go away from the gate.
        const rests = turns.findLast((q) => q.rest);
        let to = crosses;
        // Whoever goes out for a tap that hasn't been hit yet (`VENTURE`) doesn't know where it will come, so the rest of the way is another run.
        if (now) to = Math.min(hit, rests ? s.at + rests.body.since : Infinity, crosses + (by.steered ? after : before), next && next.hitter !== seat ? next.at : Infinity);
        else {
          far = 0;
          for (let u = crosses; u <= Math.min(hit, crosses + after); u += LOOKS) {
            const d = between(is(u), gate);
            if (d < far - BACK) break;
            if (d >= far) [to, far] = [u, d];
          }
          if (hit - to < LOOKS) to = hit;
        }
        // Whoever runs out for a ball that they don't get is beside it when it drops, and not before.
        const begins = later(from, crosses);
        const rest = [to, Math.sign(gate.x), now, by.steered, !by.steered && (!now || to === hit) ? fastest : 0] as const;
        // The engine lets them wait for the glass (`EAGER.late`), and then they would have to fly. In the picture they go as soon as they see where it goes, and have time to run like people do.
        let sooner: Dash | null = null;
        if (now && !by.steered && s.path.smashed && s.path.out && teamOf(s.hitter) !== teamOf(seat)) {
          // Whoever was only just coming back in from the last one turns around.
          const back = all.at(-1);
          const comes = back && back.gate !== null && !back.out && back.to > s.at + SEES ? back : undefined;
          for (let t = Math.max(s.at + SEES, comes ? comes.gate! + IS_IN : (back?.to ?? -Infinity), had + FINISHES); t < begins - LOOKS && !sooner; t += 0.1) {
            const turns = comes && t < comes.to ? comes : undefined;
            const d = run(t, ...rest, turns);
            if (!d || !passes(d)) continue;
            sooner = d;
            if (turns) all[all.length - 1] = { ...turns, to: t };
          }
        }
        if (sooner) all.push(sooner);
        else add(begins, ...rest);
      }
    }
    // They were outside for it already.
    if (is(s.at).out && !bodies.some((q) => q.steered) && (all.at(-1)?.to ?? -Infinity) <= Math.max(done, s.at)) {
      const rests = turns.find((q) => q.rest);
      const [x, to] = contact ? [contact.x, contact.t] : rests && !next && film.over?.chaser === seat ? [rests.body.x, rests.body.since] : [0, 0];
      if (isOutside(x)) add(s.at, s.at + to, 0, true, false, contact ? fastest : 0);
    }
    // A smash that comes home: they go along with it to that side, and catch it at the net.
    const b = bodies[0]!;
    if (!s.path.smashed || bodies.some((q) => q.steered) || !awaits(s.path.kick === true, b) || (all.at(-1)?.to ?? -Infinity) > Math.max(done, s.at)) return;
    const rests = turns.find((q) => q.rest);
    if (contact) add(later(s.at, s.at + contact.t), s.at + contact.t, 0, false);
    else if (!next && film.over?.chaser === seat && rests) {
      const tried = tryOf(film, k, seat);
      const to = s.at + Math.min(rests.body.since, tried?.how === 'tap' ? tried.u - TAPS_FROM : Infinity);
      add(later(s.at, to), to, 0, false);
    }
  });
  return all;
}
