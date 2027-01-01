/**
 * What the face of a player does: a smile after a point that they won, teeth on each other in a hard shot, eyes that blink and wander, and a head
 * that is never quite still. A face that does nothing looks dead, however good it is. How far the corners of a face go for it was measured from the
 * people themselves: see `MOODS` in `bodies.ts` and `tools/bodies/people.py`.
 */
import type { Cue, SwingKind } from './motion.ts';
import { smooth } from './space.ts';

/** How hard somebody tries for each kind of shot. */
const TRIES: Record<SwingKind, number> = {
  overhead: 0.9, kick: 1, rulo: 0.85, vibora: 0.7, bandeja: 0.4, serve: 0.35, fh: 0.4, bh: 0.4, dig: 0.6, bhdig: 0.6, lob: 0.2, bhlob: 0.2, vol: 0.3, bhvol: 0.3,
  boast: 0.65, bhboast: 0.65, tweener: 0.9, front: 0.7, under: 0.5, feed: 0, back: 0.6, tapout: 0.8, fhtap: 0.8, touch: 0.9, hook: 0.5, bhhook: 0.5, block: 0.75, bhblock: 0.75, tap: 0,
};
/** Seconds before a hit that it starts to show, and after it until it is gone. */
const [BEFORE, AFTER] = [0.32, 0.5];
/** Whoever has to run this fast gets it as well, in metres per second, and how much of it. */
const RUNS = [3, 6.5, 0.35] as const;
/** In a point nobody smiles like for a photo, and after one that they lost even less. Much further down and a mouth hangs. */
const [FOCUS, LOSES] = [-0.18, -0.55];
/** For who looks at them before a match: hardly more than the friendly face they have by themselves. From about a quarter on the lips part, and half open they are a grin. */
const GREETS = [0.02, 0.17] as const;
/** Seconds that it takes to blink. */
const BLINK = 0.16;

export class Mien {
  /** From -1 to 1: less than the friendly face that everybody has by themselves, or a smile with everything. */
  joy = 0;
  /** From 0 to 1: how hard they try. */
  strain = 0;
  /** How far the eyes are closed, from 0 to 1. */
  blink = 0;
  /** Where the eyes wander to from what they look at, in radians. */
  readonly glance = { yaw: 0, pitch: 0 };
  /** How the head moves by itself, in radians. The eyes stay on what they look at. */
  readonly sway = { yaw: 0, pitch: 0, roll: 0 };
  private readonly seat: number;
  private clock = 0;
  private blinks = 0;
  private blinkAt = 1;
  private glances = 0;
  private glanceAt = 0.6;
  private readonly to = { yaw: 0, pitch: 0 };
  private idle = 0;
  private fresh = true;

  constructor(seat: number) {
    this.seat = seat;
  }

  /** After a cut to another moment. */
  reset(): void {
    this.fresh = true;
  }

  /** Always the same for the same body, and different for every one: from 0 to 1. */
  private chance(k: number): number {
    const x = Math.sin(this.seat * 12.9 + k * 78.2) * 43758.5;
    return x - Math.floor(x);
  }

  /** `swings` when they are about to hit the ball or just did. */
  advance(c: Cue, real: number, swings: boolean): void {
    this.clock += real;
    const soon = (perSecond: number): number => (this.fresh ? 1 : 1 - Math.exp(-perSecond * real));
    const v = Math.hypot(c.vx, c.vz);
    /** Somebody stands in front of a camera, before a match or after it. */
    const poses = c.front !== undefined;

    let tries = RUNS[2] * smooth((v - RUNS[0]) / (RUNS[1] - RUNS[0]));
    if (!poses) {
      tries = Math.max(tries, 0.7 * (c.grab?.much ?? 0));
      for (const s of c.swings) {
        const u = c.t - s.t;
        tries = Math.max(tries, TRIES[s.kind] * (u < 0 ? smooth(1 + u / BEFORE) : 1 - smooth((u - 0.06) / AFTER)));
      }
    }
    this.strain += (tries - this.strain) * soon(26);

    const over = c.t > c.endAt;
    const met = c.five && c.t > (c.five.glad ?? c.five.from) ? 1 - 0.55 * smooth((c.t - c.five.at - 1) / 1.6) : 0;
    const greets = GREETS[0] + (GREETS[1] - GREETS[0]) * (0.5 + 0.5 * Math.sin(this.clock * 0.55 + this.seat * 2.4));
    const glad = c.joy ?? (c.mood < 0 ? LOSES * -c.mood : Math.max(met, over ? 0.9 * c.mood : 0) || (poses ? greets : c.strolls ? 0 : FOCUS));
    this.joy += (glad - this.joy) * soon(glad > this.joy ? 5 : 2.2);

    // Eyes jump from one place to the next, also when they look at somebody. On the ball they stay.
    const tracks = !poses && (swings || c.keen);
    if (this.clock > this.glanceAt) {
      const k = 5 * ++this.glances;
      const far = !tracks && this.chance(k) < 0.28;
      const much = tracks ? 0.012 : far ? 0.3 : 0.05;
      this.to.yaw = (this.chance(k + 1) * 2 - 1) * much;
      this.to.pitch = (this.chance(k + 2) * 2 - 1) * much * 0.4;
      this.glanceAt = this.clock + (far ? 0.35 + 0.5 * this.chance(k + 3) : 0.5 + 1.9 * this.chance(k + 3));
      // Whoever looks at something else often blinks on the way.
      if (far && this.chance(k + 4) < 0.6) this.blinkAt = Math.min(this.blinkAt, this.clock);
    }
    for (const k of ['yaw', 'pitch'] as const) this.glance[k] += ((tracks ? Math.sign(this.to[k]) * Math.min(0.012, Math.abs(this.to[k])) : this.to[k]) - this.glance[k]) * soon(45);

    this.idle += ((tracks || v > 1 ? 0 : 1) - this.idle) * soon(3);
    const wave = (speed: number, k: number): number => Math.sin(this.clock * speed + this.seat * 1.7 + k);
    this.sway.yaw = this.idle * (0.035 * wave(0.61, 0) + 0.02 * wave(1.37, 2));
    this.sway.pitch = this.idle * (0.02 * wave(0.83, 1) + 0.012 * wave(1.71, 4));
    this.sway.roll = this.idle * (0.035 * wave(0.47, 3) + 0.01 * wave(1.13, 5));

    // Now and then they blink, but not while they hit the ball.
    const since = this.clock - this.blinkAt;
    if (since > BLINK) this.blinkAt = this.clock + 1.2 + 3.6 * this.chance(++this.blinks);
    else if (since < 0 && swings) this.blinkAt = Math.max(this.blinkAt, this.clock + 0.4);
    this.blink = since > 0 && since < BLINK ? Math.min(1, 3 * Math.min(since, BLINK - since) / BLINK) : 0;
    this.fresh = false;
  }
}
