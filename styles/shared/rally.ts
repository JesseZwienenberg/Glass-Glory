/**
 * One scripted point for the style pages. The flights are simple ballistic arcs with
 * bounces, so the drawn path and the played path are the same curve. This is a stand-in
 * for looks only: the real engine lives in src/sim.
 */
export interface P3 { x: number; y: number; z: number }
export interface P2 { x: number; z: number }

export type SwingKind = 'fh' | 'bh' | 'lob' | 'bhlob' | 'overhead' | 'serve' | 'dig' | 'bhdig';
export type ShotId = 'bandeja' | 'vibora' | 'smash';

interface Segment { t: number; p: P3; v: P3 }
export interface Bounce { t: number; kind: 'turf' | 'glass'; p: P3; axis: 'x' | 'y' | 'z' }
export interface Flight { t0: number; t1: number; segments: Segment[]; bounces: Bounce[] }
export interface Hit { who: number; t: number; kind: SwingKind; at: P3 }
export interface Move { t0: number; t1: number; x: number; z: number }

export interface Choice { shot: ShotId; target: P2; recover: P2 }

export interface Rally {
  hits: Hit[];
  flights: Flight[];
  bounces: Bounce[];
  start: P2[];
  moves: Move[][];
  freezeAt: number;
  myHit: Hit;
  myFlight: Flight;
  winner: Hit;
  end: number;
}

export const ME = 0;
export const PARTNER = 1;
export const G = 9.81;
export const BALL_R = 0.033;

export const SHOTS: Record<ShotId, {
  name: string; note: string; time: number; up: number; along: number;
  spread: P2; target: P2;
}> = {
  bandeja: { name: 'Bandeja', note: 'Keeps the net', time: 0.98, up: 0.5, along: 0.72, spread: { x: 0.65, z: 1.1 }, target: { x: 2.9, z: -7.6 } },
  vibora: { name: 'Víbora', note: 'Dies in the corner', time: 0.74, up: 0.46, along: 0.8, spread: { x: 1.0, z: 1.6 }, target: { x: 3.5, z: -7.5 } },
  smash: { name: 'Flat smash', note: 'Comes back if they reach it', time: 0.5, up: 0.72, along: 0.7, spread: { x: 1.4, z: 2.3 }, target: { x: 0.9, z: -6.2 } },
};

const at = (s: Segment, t: number): P3 => {
  const d = t - s.t;
  return { x: s.p.x + s.v.x * d, y: s.p.y + s.v.y * d - 0.5 * G * d * d, z: s.p.z + s.v.z * d };
};

export function ballOn(f: Flight, t: number): P3 {
  let seg = f.segments[0]!;
  for (const s of f.segments) if (s.t <= t) seg = s;
  return at(seg, t);
}

interface FlyOptions { up?: number; along?: number; exits?: boolean; bounces?: number }

/** A ball from `from` that passes `to` after `time` seconds, and what it does after that. */
function fly(t0: number, from: P3, to: P3, time: number, o: FlyOptions = {}): Flight {
  const { up = 0.72, along = 0.78, exits = false, bounces: maxTurf = 2 } = o;
  let p = from;
  let v: P3 = { x: (to.x - from.x) / time, y: (to.y - from.y) / time + 0.5 * G * time, z: (to.z - from.z) / time };
  let t = t0;
  const segments: Segment[] = [{ t, p, v }];
  const bounces: Bounce[] = [];
  let turf = 0;
  let outside = false;
  for (let i = 0; i < 14 && turf < maxTurf; i++) {
    const tTurf = (v.y + Math.sqrt(v.y * v.y + 2 * G * Math.max(0, p.y - BALL_R))) / G;
    const wall = (pos: number, vel: number, half: number): number =>
      turf === 0 || outside || Math.abs(vel) < 1e-6 ? Infinity : (Math.sign(vel) * (half - BALL_R) - pos) / vel;
    const tx = wall(p.x, v.x, 5);
    const tz = wall(p.z, v.z, 10);
    const dt = Math.max(1e-4, Math.min(tTurf, tx, tz));
    const here = at({ t, p, v }, t + dt);
    let axis: Bounce['axis'];
    const vy = v.y - G * dt;
    if (dt === tTurf) {
      axis = 'y';
      turf++;
      v = { x: v.x * along, y: -vy * (turf === 1 ? up : 0.6), z: v.z * along };
      here.y = BALL_R;
    } else if (exits && here.y > (tz < tx ? 4 : 3)) {
      // Over the top: carries on outside the court.
      outside = true;
      v = { x: v.x, y: vy, z: v.z };
      here.x += v.x * 0.01;
      here.z += v.z * 0.01;
      t += dt + 0.01;
      p = here;
      segments.push({ t, p, v });
      continue;
    } else if (tz < tx) {
      axis = 'z';
      v = { x: v.x * 0.92, y: vy * 0.92, z: -v.z * 0.72 };
    } else {
      axis = 'x';
      v = { x: -v.x * 0.72, y: vy * 0.92, z: v.z * 0.92 };
    }
    t += dt;
    p = here;
    segments.push({ t, p, v });
    bounces.push({ t, kind: axis === 'y' ? 'turf' : 'glass', p, axis });
  }
  return { t0, t1: t, segments, bounces };
}

/** First moment after a bounce of `kind` when the ball falls through height y. */
function falling(f: Flight, kind: Bounce['kind'], y: number): number {
  const first = f.bounces.find((b) => b.kind === kind) ?? f.bounces[0]!;
  let best = first.t + 0.05;
  for (let t = first.t + 0.05; t < f.t1; t += 0.004) {
    const now = ballOn(f, t).y;
    if (now >= y) best = t;
    else if (ballOn(f, best).y >= y) return best;
    else if (now > ballOn(f, best).y) best = t;
  }
  return best;
}

/** Where the ball sits relative to the body at contact, in body axes (x = left, z = forward). */
export const OFFSET: Record<SwingKind, P2> = {
  fh: { x: -0.72, z: 0.32 },
  lob: { x: -0.68, z: 0.36 },
  dig: { x: -0.85, z: 0.38 },
  bh: { x: 0.62, z: 0.36 },
  bhlob: { x: 0.62, z: 0.4 },
  bhdig: { x: 0.78, z: 0.4 },
  overhead: { x: -0.24, z: 0.24 },
  serve: { x: -0.6, z: 0.36 },
};

/** +1 for the far pair (they look along +z), -1 for us. */
export const facing = (who: number): 1 | -1 => (who < 2 ? -1 : 1);

const standFor = (h: Hit): P2 => ({
  x: h.at.x - facing(h.who) * OFFSET[h.kind].x,
  z: h.at.z - facing(h.who) * OFFSET[h.kind].z,
});

const court = (v: number, half: number): number => Math.max(-half, Math.min(half, v));

export function buildRally(c: Choice): Rally {
  const hits: Hit[] = [];
  const flights: Flight[] = [];
  const start: P2[] = [{ x: -2.7, z: 7.4 }, { x: 2.5, z: 4.4 }, { x: -2.4, z: -2.9 }, { x: 1.7, z: -7.7 }];
  const moves: Move[][] = [[], [], [], []];
  const go = (who: number, t0: number, t1: number, p: P2): void => {
    const last = moves[who]!.at(-1);
    moves[who]!.push({ t0: Math.max(t0, last?.t1 ?? 0), t1, x: court(p.x, 4.55), z: court(p.z, 9.5) });
  };
  const strike = (who: number, t: number, kind: SwingKind, p: P3, f: Flight): Hit => {
    const h: Hit = { who, t, kind, at: p };
    hits.push(h);
    flights.push(f);
    return h;
  };

  // Sanne serves from the left at 30-40.
  const serveAt: P3 = { x: 1.1, y: 0.92, z: -7.35 };
  const serve = fly(1.1, serveAt, { x: -2.35, y: BALL_R, z: 5.5 }, 0.86, { up: 0.78 });
  strike(3, 1.1, 'serve', serveAt, serve);
  start[3] = standFor(hits[0]!);
  go(3, 1.35, 2.7, { x: 2.3, z: -3.0 });

  // I let it come off the back glass and lob over Ruben.
  const t1 = falling(serve, 'glass', 0.55);
  const p1 = ballOn(serve, t1);
  const lob = fly(t1, p1, { x: -2.5, y: BALL_R, z: -8.2 }, 2.0, { up: 0.6 });
  const h1 = strike(ME, t1, 'bhlob', p1, lob);
  go(ME, 1.35, t1 - 0.12, standFor(h1));

  // The lob takes the net away: Ruben retreats and plays it after the glass.
  const t2 = falling(lob, 'glass', 1.0);
  const p2 = ballOn(lob, t2);
  const mine: P3 = { x: -1.45, y: 2.5, z: 3.7 };
  const back = fly(t2, p2, mine, 1.6);
  const h2 = strike(2, t2, 'fh', p2, back);
  go(2, t1 + 0.25, t2 - 0.75, { x: -2.1, z: -7.9 });
  go(2, t2 - 0.7, t2 - 0.06, standFor(h2));
  go(3, t1 + 0.5, t2 - 0.5, { x: 2.3, z: -6.6 });
  go(PARTNER, t1 + 0.35, t2 - 0.4, { x: 2.3, z: 2.9 });

  // My overhead: this is the decision.
  const t3 = t2 + 1.6;
  const spec = SHOTS[c.shot];
  const mineFlight = fly(t3, mine, { x: c.target.x, y: BALL_R, z: c.target.z }, spec.time, { up: spec.up, along: spec.along });
  const myHit = strike(ME, t3, 'overhead', mine, mineFlight);
  const stand = standFor(myHit);
  go(ME, t1 + 0.45, t2 + 0.1, { x: -2.2, z: 3.4 });
  go(ME, t2 + 0.35, t3 - 0.45, stand);
  go(ME, t3 + 0.3, t3 + 1.35, c.recover);

  // Whoever is nearest digs it out.
  const first = mineFlight.bounces[0]!.t;
  const t4 = first + 0.8 * (mineFlight.t1 - first);
  const p4 = { ...ballOn(mineFlight, t4) };
  const digger = p4.x > 0.1 ? 3 : 2;
  const from: P2 = digger === 3 ? { x: 2.3, z: -6.6 } : standFor(h2);
  const wantsBackhand = p4.x > from.x ? facing(digger) > 0 : facing(digger) < 0;
  const nearWall = Math.abs(p4.x) > 3.9;
  const kind: SwingKind = (nearWall ? p4.x > 0 : wantsBackhand) ? 'bhdig' : 'dig';
  const smashAt: P3 = { x: 1.75, y: 2.7, z: 2.3 };
  const popup = fly(t4, p4, smashAt, 1.4);
  const h4 = strike(digger, t4, kind, p4, popup);
  go(digger, t3 + 0.12, t4 - 0.05, standFor(h4));
  const other = digger === 3 ? 2 : 3;
  go(other, t3 + 0.2, t4 + 0.3, { x: other === 2 ? -1.9 : 1.9, z: -6.4 });

  // Milan finishes it over the back glass: por cuatro.
  const t5 = t4 + 1.4;
  const out = fly(t5, smashAt, { x: 0.35, y: BALL_R, z: -3.0 }, 0.4, { up: 1.14, along: 0.8, exits: true, bounces: 2 });
  const winner = strike(PARTNER, t5, 'overhead', smashAt, out);
  go(PARTNER, t4 + 0.2, t5 - 0.4, standFor(winner));
  go(digger, t4 + 0.35, t5 + 0.2, { x: digger === 3 ? 2.2 : -2.2, z: -7.4 });
  go(other, t5 + 0.15, t5 + 1.1, { x: 0.2, z: -8.6 });
  // Together at the net afterwards.
  go(PARTNER, t5 + 1.0, t5 + 2.0, { x: 0.45, z: 2.9 });
  go(ME, Math.max(t5 + 0.9, t3 + 1.4), t5 + 2.0, { x: -0.45, z: 2.9 });

  return {
    hits, flights, start, moves, myHit, myFlight: mineFlight, winner,
    bounces: flights.flatMap((f, i) => f.bounces.filter((b) => b.t < (hits[i + 1]?.t ?? Infinity))),
    freezeAt: t3 - 0.3,
    end: t5 + 3.6,
  };
}

/** The ball at any moment: in the server's hand, in flight, or gone. */
export function ballAt(r: Rally, t: number): P3 {
  if (t < r.hits[0]!.t) {
    const p = r.hits[0]!.at;
    // Dropped and bounced before the underarm serve.
    const back = r.hits[0]!.t - t;
    if (back < 0.62) {
      const s = 0.62 - back;
      const fall = Math.sqrt((2 * (1.05 - BALL_R)) / G);
      if (s < fall) return { x: p.x, y: 1.05 - 0.5 * G * s * s, z: p.z };
      const u = s - fall;
      const v = (p.y - BALL_R + 0.5 * G * (0.62 - fall) ** 2) / (0.62 - fall);
      return { x: p.x, y: BALL_R + v * u - 0.5 * G * u * u, z: p.z };
    }
    return { x: p.x, y: 1.05, z: p.z };
  }
  let i = 0;
  while (i + 1 < r.hits.length && r.hits[i + 1]!.t <= t) i++;
  const f = r.flights[i]!;
  return ballOn(f, Math.min(t, f.t1));
}

export interface Track { x: Float32Array; z: Float32Array; vx: Float32Array; vz: Float32Array; phase: Float32Array; turn: Float32Array }
const RATE = 60;

const ease = (s: number): number => {
  // Quick start, steady run, quick stop.
  const r = 0.28;
  const top = 1 / (1 - r);
  if (s < r) return (top * s * s) / (2 * r);
  if (s > 1 - r) return 1 - (top * (1 - s) * (1 - s)) / (2 * r);
  return top * (s - r / 2);
};

/** Positions, speeds and step phase of one player, sampled over the whole point. */
export function buildTrack(start: P2, moves: Move[], end: number, yaw: number, swings: { t: number }[]): Track {
  const n = Math.ceil(end * RATE) + 2;
  const tr: Track = { x: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n), vz: new Float32Array(n), phase: new Float32Array(n), turn: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let from = start;
    let x = start.x;
    let z = start.z;
    for (const m of moves) {
      if (t < m.t0) break;
      const s = m.t1 > m.t0 ? Math.min(1, (t - m.t0) / (m.t1 - m.t0)) : 1;
      const e = ease(s);
      x = from.x + (m.x - from.x) * e;
      z = from.z + (m.z - from.z) * e;
      from = m;
    }
    tr.x[i] = x;
    tr.z[i] = z;
  }
  for (let i = 1; i < n - 1; i++) {
    tr.vx[i] = ((tr.x[i + 1]! - tr.x[i - 1]!) * RATE) / 2;
    tr.vz[i] = ((tr.z[i + 1]! - tr.z[i - 1]!) * RATE) / 2;
    const v = Math.hypot(tr.vx[i]!, tr.vz[i]!);
    tr.phase[i] = tr.phase[i - 1]! + v / RATE / strideFor(v);
  }
  tr.phase[n - 1] = tr.phase[n - 2]!;
  // Turn into the run, and be square to the net again in time for the next ball.
  for (let i = 1; i < n; i++) {
    const v = Math.hypot(tr.vx[i]!, tr.vz[i]!);
    const busy = swings.some((s) => i / RATE > s.t - 0.75 && i / RATE < s.t + 0.35);
    let want = 0;
    if (!busy && v > 0.8) {
      const a = Math.atan2(tr.vx[i]!, tr.vz[i]!) - yaw;
      want = Math.atan2(Math.sin(a), Math.cos(a));
      // Small steps back stay facing the net; a real retreat turns the shoulders.
      want = Math.max(-2.1, Math.min(2.1, want)) * Math.min(1, (v - 0.8) / 1.6);
    }
    tr.turn[i] = tr.turn[i - 1]! + (want - tr.turn[i - 1]!) * (busy ? 0.2 : 0.13);
  }
  return tr;
}

/** Metres covered by one full cycle (two steps) at speed v. */
export const strideFor = (v: number): number => 0.75 + 0.3 * v;

export function sampleTrack(tr: Track, t: number): { x: number; z: number; vx: number; vz: number; phase: number; turn: number } {
  const f = Math.max(0, Math.min(tr.x.length - 1.001, t * RATE));
  const i = Math.floor(f);
  const s = f - i;
  const mix = (a: Float32Array): number => a[i]! + (a[i + 1]! - a[i]!) * s;
  return { x: mix(tr.x), z: mix(tr.z), vx: mix(tr.vx), vz: mix(tr.vz), phase: mix(tr.phase), turn: mix(tr.turn) };
}
