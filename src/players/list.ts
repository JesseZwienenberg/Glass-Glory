/** The list of people I know, as it comes in from outside or from the phone: only what we know how to use gets through. Pure. */
import type { Body } from '../data/cast.ts';
import { CHOICE } from '../data/faces.ts';
import { OUTFITS } from '../data/outfits.ts';
import { STATS, type StatId } from '../data/stats.ts';
import { LEVELS } from '../sim/levels.ts';
import { MOST_TRAITS, TRAITS, goTogether, type Trait } from '../sim/traits.ts';
import type { StatsByHand } from './byHand.ts';
import { described, type Said } from './describe.ts';
import type { Known, Mate } from './known.ts';

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Ids of this group start with this, so that nobody can take the place of somebody else in the game. */
export const OWN = 'own-';
const ID = /^own-[\w-]{1,60}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

const text = (v: unknown, most: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, most) : undefined);
const between = (v: unknown, low: number, high: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(high, v)) : undefined);
const flag = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** What a body may be made of, and within which bounds it still looks like somebody. */
const SIZES = { height: [1.6, 2.2], girth: [0.75, 1.4], shoulders: [0.8, 1.25], belly: [0, 1], stoop: [0, 0.12], stance: [0.9, 1.35] } as const satisfies Partial<Record<keyof Body, readonly [number, number]>>;
const COLORS = ['hairColor', 'facialColor', 'skin', 'headband', 'cap', 'sleeve', 'shoes', 'racketFace'] as const satisfies readonly (keyof Body)[];
const FLAGS = ['beard', 'skirt'] as const satisfies readonly (keyof Body)[];
/** Each of these is one of a few words. */
const WORDS = { facial: ['moustache', 'goatee', 'beard'], glasses: ['clear', 'sport'], tattoo: ['neck', 'whole neck'] } as const satisfies Partial<Record<keyof Body, readonly string[]>>;
const MANNERS: readonly NonNullable<Body['manner']>[] = ['easy', 'proud', 'swagger', 'heavy', 'cool', 'lively', 'stiff'];

function bodyIn(v: unknown): Partial<Body> | undefined {
  if (!isObject(v)) return undefined;
  const out: Loose = {};
  for (const [k, [low, high]] of Object.entries(SIZES)) out[k] = between(v[k], low, high);
  for (const k of COLORS) if (typeof v[k] === 'string' && COLOR.test(v[k])) out[k] = v[k];
  for (const k of FLAGS) out[k] = flag(v[k]);
  for (const [k, can] of Object.entries(WORDS)) out[k] = can.find((w) => w === v[k]);
  if (CHOICE.some((f) => f.id === v.face)) out.face = v.face;
  if (MANNERS.some((m) => m === v.manner)) out.manner = v.manner;
  return tidy(out) as Partial<Body>;
}

function statsIn(v: unknown): StatsByHand | undefined {
  if (!isObject(v)) return undefined;
  const out: Partial<Record<StatId, number | undefined>> = {};
  for (const { id } of STATS) out[id] = between(v[id], 0, 100);
  return tidy(out) as StatsByHand;
}

function traitsIn(v: unknown): Trait[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Trait[] = [];
  // In their order: what describes somebody best comes first.
  for (const x of v as unknown[]) {
    const t = TRAITS.find((y) => y === x);
    if (t && out.length < MOST_TRAITS && out.every((y) => goTogether(y, t))) out.push(t);
  }
  return out;
}

/** So many of the people somebody has played with are kept. */
const MATES = 12;
/** The most matches first. Nobody plays with themselves, and nobody comes twice. */
function matesIn(v: unknown, self: string): Mate[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const most = new Map<string, number>();
  for (const x of v as unknown[]) {
    if (!isObject(x) || typeof x.id !== 'string' || !ID.test(x.id) || x.id === self) continue;
    const times = Math.round(between(x.times, 0, 1e6) ?? 0);
    if (times > 0) most.set(x.id, Math.max(times, most.get(x.id) ?? 0));
  }
  return [...most].map(([id, times]) => ({ id, times })).sort((a, b) => b.times - a.times).slice(0, MATES);
}

/** Without what is not there: a field that is `undefined` would hide what is drawn. */
const tidy = (o: Loose): Loose => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function saidIn(v: unknown): Said | undefined {
  if (!isObject(v)) return undefined;
  const out = tidy({ looks: text(v.looks, 200), traits: text(v.traits, 200), side: text(v.side, 30), other: text(v.other, 200) });
  return Object.keys(out).length ? (out as Said) : undefined;
}

function personIn(v: unknown): Known | null {
  if (!isObject(v) || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const first = text(v.first, 30);
  const rating = between(v.rating, LEVELS.best, LEVELS.worst);
  if (!first || rating === undefined) return null;
  // Jesse: whoever nothing is known about is a man, and right-handed.
  const woman = flag(v.woman) ?? false;
  const said = saidIn(v.said);
  return {
    id: v.id, group: 'own', first, last: text(v.last, 50) ?? '', rating,
    ...tidy({
      level: between(v.level, LEVELS.best, LEVELS.worst), woman, leftHanded: flag(v.leftHanded) ?? false, side: v.side === 'left' || v.side === 'right' ? v.side : undefined,
      club: text(v.club, 60), line: text(v.line, 120), partner: typeof v.partner === 'string' && ID.test(v.partner) ? v.partner : undefined,
      mates: matesIn(v.mates, v.id), traits: traitsIn(v.traits), stats: statsIn(v.stats), body: bodyIn(v.body),
      twoHanded: flag(v.twoHanded), formation: v.formation === 'normal' ? 'normal' : undefined, outfit: OUTFITS.find((o) => o.id === v.outfit)?.id,
      // Read again every time: the game may have learnt new words since.
      said, ...(said ? described(said, { id: v.id, rating, woman }) : {}),
    }),
  };
}

/** Whoever can't be read is left out, and so is a second one with the same id. */
export function readPeople(data: unknown): Known[] {
  if (!Array.isArray(data)) return [];
  const out = new Map<string, Known>();
  for (const v of data) {
    const k = personIn(v);
    if (k && !out.has(k.id)) out.set(k.id, k);
  }
  return [...out.values()];
}
