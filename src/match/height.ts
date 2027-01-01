/** How much higher over the net than I mean it a ball of mine may come up, told without a number. */
import { Kind, type Contact } from '../sim/contact.ts';
import type { Flight } from '../sim/physics.ts';
import type { ShotPreview } from '../sim/preview.ts';

/** How many arrows there are over the net: 0 is a ball that I keep as low as I like, 3 one that can come up a metre. */
export type High = 0 | 1 | 2 | 3;
/** Metres that one in six of them comes up at the least, see `ShotPreview.rise`. */
const FROM = [0.42, 0.6, 0.85];

export const highOf = (p: ShotPreview): High => FROM.filter((v) => p.rise >= v).length as High;

/** Where a perfect one crosses the net. */
export function overNet(f: Flight): { x: number; z: number } | null {
  for (let i = 1; i < f.n; i++) {
    const [a, b] = [f.y[i - 1]!, f.y[i]!];
    if (a * b > 0 || a === b) continue;
    const part = a / (a - b);
    return { x: f.x[i - 1]! + part * (f.x[i]! - f.x[i - 1]!), z: f.z[i - 1]! + part * (f.z[i]! - f.z[i - 1]!) };
  }
  return null;
}

/** From how much of `Contact.pinned` that is the reason. */
const PINNED = 0.3;
/** And from how much of `Contact.pressed`. Nine in ten returns are below it: there a lob is worth what it was. */
export const PRESSED = 0.5;
/** And from how much of `Contact.moved`. */
export const RAN = 0.35;
/** What makes this ball hard to keep low, the worst first. */
function whyOf(c: Contact): string {
  if (c.dive > 0) return 'you only get to it with a dive';
  if (c.lunge > 0) return 'you only just get under it';
  if (c.reflex > 0.5) return 'there is no time to swing';
  if (c.pinned > PINNED) return 'it is low, right at your glass';
  if (c.moved > RAN) return c.walk > 0.5 ? 'you are still walking up' : c.chased > 1 ? 'you keep having to run' : 'you have to run for it';
  if (c.pressed > PRESSED && c.kind !== Kind.Outside) return 'it comes low and fast';
  if (c.z < 0.5 || c.halfVolley > 0.4) return 'it is at your feet';
  if (c.walk > 0.5) return 'you are still walking up';
  if (c.speed > 15) return 'it comes very fast';
  if (c.heavy > 0.2) return 'it is full of spin';
  if (c.rush > 0.4) return 'you only just get to it';
  return c.kind === Kind.Volley && c.z < 0.85 ? 'it is low' : 'it is an awkward one';
}

const SAYS: Record<High, string> = { 0: '', 1: 'This one can come up a little', 2: 'This one can come up high', 3: 'This one can come up very high' };

/** One line about the height, or nothing for a ball that I can keep low. */
export function heightSays(c: Contact, p: ShotPreview): string {
  const high = highOf(p);
  return high ? `${SAYS[high]}: ${whyOf(c)}.` : '';
}
