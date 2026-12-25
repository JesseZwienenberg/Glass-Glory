/** Ears for a machine: how long a sound lasts and how bright it is. Used by the tests and `tools/listen.ts`. */

export interface Measured {
  /** Time from the loudest moment until it stays 20 dB below that, in ms. */
  ms: number;
  /** Middle of the energy between 50 and 7,900 Hz. */
  centre: number;
  /** What a phone speaker keeps, in dB. */
  phone: number;
}

export function measure(s: Float32Array, rate: number): Measured {
  const w = Math.max(1, Math.round(rate / 1000));
  const loud: number[] = [];
  for (let i = 0; i < s.length; i += w) {
    let sum = 0;
    for (let k = i; k < Math.min(s.length, i + w); k++) sum += s[k]! ** 2;
    loud.push(sum);
  }
  const top = Math.max(...loud);
  const at = loud.indexOf(top);
  const until = loud.findLastIndex((x) => x > top / 100);

  // Strength per 25 Hz, over at most the first quarter of a second.
  const n = Math.min(s.length, Math.round(rate / 4));
  let all = 0;
  let sum = 0;
  let kept = 0;
  for (let f = 50; f <= Math.min(7900, rate / 2.1); f += 25) {
    const step = 2 * Math.cos((2 * Math.PI * f) / rate);
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      const c = s[i]! + step * a - b;
      b = a;
      a = c;
    }
    const e = a * a + b * b - step * a * b;
    all += e;
    sum += e * f;
    kept += e / (1 + (450 / f) ** 8);
  }
  return { ms: until - at, centre: sum / all, phone: 10 * Math.log10(kept / all) };
}
