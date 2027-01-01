/** Glasses that fit any face: in front of its brows and cheeks, on the nose, and back to the ears. In metres, on a head that looks along z. */
import * as THREE from 'three';

/** Ordinary ones with a dark frame, or the one large curved lens of sports glasses. */
export const GLASSES = ['clear', 'sport'] as const;
export type Glasses = (typeof GLASSES)[number];

/** Rows of points that are joined: around a bar when they are closed. */
interface Makes { frame(rows: THREE.Vector3[][], color: THREE.Color, closed: boolean): void; lens(rows: THREE.Vector3[][]): void }

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/**
 * For somebody of 1.8 m. `bends`: how much further back a place is that lies further from the middle, in metres for every metre squared. `off`: how far the lens stays away
 * from the face.
 */
const FITS = { clear: { bends: 1.1, off: 0.0025 }, sport: { bends: 2.9, off: 0.004 } } as const;
const CLEAR = { wide: 0.0268, high: 0.0195, bar: 0.0016, up: -0.002, color: new THREE.Color('#15161a') } as const;
const SPORT = { wide: 0.07, top: 0.0185, low: -0.021, nose: 0.009, bar: 0.0021, color: new THREE.Color('#101318') } as const;
/** How far the arms go on past the middle of the ear, how far in front of that the side of the head is without the ear, and under how much hair they can't be seen any more. */
const EAR = { past: 0.004, before: 0.016, hair: 0.008 } as const;

/** `face` are the corners of the head with its hair, `skull` those without, and `ear` is how far to the front the ears are. */
export function glassesOn(kind: Glasses, face: readonly THREE.Vector3[], skull: readonly THREE.Vector3[], eye: THREE.Vector3, ear: number, s: number, make: Makes): void {
  const { bends, off } = FITS[kind];
  const back = (x: number): number => (bends / s) * x * x;
  /** How far the face comes to the front around a place. */
  const front = (x: number, y: number): number => face.reduce((most, p) => (Math.hypot(p.x - x, p.y - y) < 0.009 * s ? Math.max(most, p.z) : most), -9);
  // All of it lies on one curved sheet, which touches the face nowhere.
  let sheet = -9;
  const fit = (x: number, y: number): void => { sheet = Math.max(sheet, front(x, y) + back(x) + off * s); };
  const at = (x: number, y: number, out = 0): THREE.Vector3 => V(x, y, sheet - back(x) + out);

  /** A bar along these points, `wide` across the sheet and `deep` through it, as half sizes. */
  const bar = (points: readonly THREE.Vector3[], wide: number | ((q: number) => number), deep: number, color: THREE.Color, round = false): void => {
    const [along, out, side] = [V(), V(), V()];
    const n = points.length;
    const rows = points.map((p, i) => {
      along.subVectors(points[round ? (i + 1) % n : Math.min(n - 1, i + 1)]!, points[round ? (i + n - 1) % n : Math.max(0, i - 1)]!).normalize();
      // Away from the middle of the head.
      out.set(p.x, 0, Math.max(0.02, p.z)).normalize();
      if (Math.abs(p.x) < 0.07 * s && p.z > sheet - 0.03) out.set((2 * bends * p.x) / s, 0, 1).normalize();
      side.crossVectors(along, out).normalize();
      out.crossVectors(side, along);
      const w = typeof wide === 'number' ? wide : wide(i / (n - 1));
      return Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2;
        return p.clone().addScaledVector(side, Math.cos(a) * w * s).addScaledVector(out, Math.sin(a) * deep * s);
      });
    });
    if (round) rows.push(rows[0]!);
    make.frame(rows, color, true);
  };
  /** From the corner of the front to the ear, along the head. */
  const arm = (from: THREE.Vector3, wide: (q: number) => number, color: THREE.Color): void => {
    const sign = Math.sign(from.x);
    const beside = (all: readonly THREE.Vector3[], z: number): number =>
      all.reduce((most, p) => (p.x * sign > 0 && Math.abs(p.y - from.y) < 0.016 * s && Math.abs(p.z - z) < 0.012 * s ? Math.max(most, p.x * sign) : most), 0);
    const end = ear + EAR.past * s;
    /** Along short hair, and under hair that is thicker than that. Never through the ear, which begins here. */
    const side = (z: number): number => { const at = Math.max(z, ear + EAR.before * s); return Math.min(beside(face, at), beside(skull, at) + EAR.hair * s) + 0.0015 * s; };
    const last = side(end);
    const points = Array.from({ length: 9 }, (_, i) => {
      const z = from.z + (end - from.z) * (i / 8);
      // Straight from the front to just beside the head, and never through it.
      const straight = Math.abs(from.x) + (last - Math.abs(from.x)) * Math.min(1, i / 6);
      return V(sign * Math.max(straight, side(z)), from.y - 0.002 * s * (i / 8), z);
    });
    bar(points, wide, 0.0011, color);
  };

  if (kind === 'clear') {
    const [w, h] = [CLEAR.wide * s, CLEAR.high * s];
    const [cx, cy] = [Math.abs(eye.x) + 0.001 * s, eye.y + CLEAR.up * s];
    const n = 28;
    // A square with round corners, a little wider above.
    const edge = (i: number, k = 1): [number, number] => {
      const a = (i / n) * Math.PI * 2;
      const r = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.62;
      const y = r(Math.sin(a));
      return [k * w * r(Math.cos(a)) * (1 + 0.05 * y), k * h * y];
    };
    for (const sign of [-1, 1]) for (let i = 0; i < n; i++) { const [x, y] = edge(i); fit(sign * cx + x, cy + y); }
    fit(0, cy + 0.006 * s);
    for (const sign of [-1, 1]) {
      const rim = Array.from({ length: n }, (_, i) => { const [x, y] = edge(i); return at(sign * cx + x, cy + y); });
      bar(rim, CLEAR.bar, 0.0015, CLEAR.color, true);
      make.lens([0.02, 0.5, 1].map((k) => Array.from({ length: n + 1 }, (_, i) => { const [x, y] = edge(i % n, k); return at(sign * cx + x, cy + y); })));
      arm(at(sign * (cx + w * 1.03), cy + 0.5 * h), (q) => 0.0022 - 0.0008 * q, CLEAR.color);
    }
    const inner = cx - w * 0.99;
    bar(Array.from({ length: 7 }, (_, i) => { const q = i / 3 - 1; return at(q * inner, cy + (0.0045 + 0.0035 * (1 - q * q)) * s, 0.0005 * s); }), 0.0017, 0.0015, CLEAR.color);
    return;
  }
  const n = 24;
  const top = (q: number): number => eye.y + (SPORT.top - 0.003 * q * q) * s;
  // Lower under the eyes than at the sides, and up over the nose.
  const low = (q: number): number => {
    const x = Math.abs(q) * SPORT.wide;
    const nose = Math.exp(-((x / SPORT.nose) ** 2));
    const side = Math.max(0, (Math.abs(q) - 0.55) / 0.45);
    return eye.y + (SPORT.low * (1 - 0.72 * side * side) + 0.022 * nose) * s;
  };
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * 2 - 1;
    for (const k of [0, 0.5, 1]) fit(q * SPORT.wide * s, low(q) + (top(q) - low(q)) * k);
  }
  const row = (k: number): THREE.Vector3[] => Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * 2 - 1; return at(q * SPORT.wide * s, low(q) + (top(q) - low(q)) * k); });
  make.lens([row(0), row(0.35), row(0.7), row(1)]);
  bar(row(1), SPORT.bar, 0.0017, SPORT.color);
  for (const sign of [-1, 1]) arm(at(sign * SPORT.wide * s, top(1) - 0.002 * s), (q) => 0.0036 - 0.0014 * q, SPORT.color);
}
