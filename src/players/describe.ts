/**
 * What Jesse wrote about somebody in a few plain words ("Tall guy, 50, short grey hair", "Strong left"), turned into what the game knows. The words travel as they are and are read here,
 * so the game can learn to show more of them without anybody having to send the list again. Words that it doesn't know change nothing. Pure.
 * The examples here and in the tests are made up: what was really written is only in the Padel app and on the phone (`docs/REAL_PLAYERS.md`).
 */
import type { Body } from '../data/cast.ts';
import { CHOICE, NOT_WHITE, WHITE, faceInfo, whiteFacesOf, type FaceInfo } from '../data/faces.ts';
import { STATS } from '../data/stats.ts';
import { TRAIT_TEXT } from '../data/traits.ts';
import { hash, hashText } from '../sim/rng.ts';
import { MOST_TRAITS, TRAITS, goTogether, type Trait } from '../sim/traits.ts';
import type { StatsByHand } from './byHand.ts';
import type { Known } from './known.ts';

/** The columns of the list. */
export interface Said { looks?: string; traits?: string; side?: string; other?: string }

type Described = Partial<Pick<Known, 'woman' | 'leftHanded' | 'side' | 'insists' | 'traits' | 'stats' | 'body' | 'twoHanded' | 'formation' | 'outfit'>>;

const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const letters = (s: string): string => plain(s).replace(/[^a-z]/g, '');
const parts = (s = ''): string[] => plain(s).split(/[,;]/).map((x) => x.trim()).filter(Boolean);

const TRAIT_BY = new Map<string, Trait>(TRAITS.flatMap((t) => [[letters(t), t], [letters(TRAIT_TEXT[t].name), t]]));
const STAT_BY = new Map(STATS.map((s) => [letters(s.name), s.id]));

/** What an average stat of this rating is, on the scale of the screens: see `SCALE` in `src/data/stats.ts`. */
const usual = (rating: number): number => 76 - 6 * rating;
/** How far "good" and "bad" are from that, and how far a remark about technique is. */
const CLEAR = 18;
const SOME = 11;

function traitsIn(words: string[]): Trait[] {
  const out: Trait[] = [];
  for (const w of words) {
    const t = TRAIT_BY.get(letters(w));
    if (t && out.length < MOST_TRAITS && out.every((x) => goTogether(x, t))) out.push(t);
  }
  return out;
}

function statsIn(words: string[], rating: number): StatsByHand {
  const out: StatsByHand = {};
  const at = (by: number): number => Math.round(Math.max(3, Math.min(97, usual(rating) + by)));
  for (const w of words) {
    const [, how, what] = /^(?:very )?(good|great|strong|bad|weak|poor) (.+)$/.exec(w) ?? [];
    const stat = what && STAT_BY.get(letters(what.replace(/^(two|double)[- ]?handed /, '')));
    if (stat) out[stat] = at(/good|great|strong/.test(how!) ? CLEAR : -CLEAR);
    if (/(lot|lots|many) .*(error|mistake)s/.test(w)) out.consistency = at(-CLEAR);
    if (/(few|hardly any|no) (error|mistake)s/.test(w)) out.consistency = at(CLEAR);
    if (/technique/.test(w)) out.touch = at(/\bnot\b|\bbad\b|\bugly\b/.test(w) ? -SOME : SOME);
  }
  return out;
}

/** The first that fits counts, so what says most comes first. */
type Words<T> = readonly (readonly [RegExp, T])[];
const first = <T>(text: string, list: Words<T>): T | undefined => list.find(([r]) => r.test(text))?.[1];

const HAIR_COLORS: Words<string> = [
  [/black hair/, '#1d1512'], [/dark brown hair/, '#2f1d13'], [/light brown hair/, '#8a6a48'], [/brown hair/, '#5a3a22'], [/dark(er)? blond/, '#94744a'], [/blond/, '#c3a06a'],
  [/(red|ginger) hair/, '#9a4a24'], [/gr[ea]y hair/, '#8d8a86'], [/white hair/, '#cfccc6'],
];
/** What grows on a face. */
const BEARD = /beard|goatee|mo?usta(?:ch|sh)/;
/** Where one remark about somebody ends and the next one starts: "short brown hair and a small red beard". */
const REMARKS = /[,;.]|\band\b|\bwith\b|\bbut\b|(?<=\bhair\b)/;
/** A beard that isn't said to be small is the full one that some faces have. */
const SMALL = /small|short|light(?! brown)|little|trimmed|thin/;
/** A tattoo that is everywhere on the neck. */
const WHOLE = /\b(full(y)?|whole|entire(ly)?|complete(ly)?|around|all over|covered|covers|covering)\b/;
/** A compression sleeve has a colour, and is black when nobody says which. Sleeves of a shirt are no such thing, and a sleeve can also be a tattoo. */
const NO_SLEEVE = /tattoo|(long|short)[- ]sleeve|\b(no|not|without|never)\b/;
const SLEEVES: Words<string> = [[/white/, '#eef0f3'], [/dark blue|navy/, '#1a2440'], [/blue/, '#2456b8'], [/red/, '#b3262e'], [/green/, '#1f7a45'], [/yellow/, '#e3c93a'], [/orange/, '#dd6a24'], [/pink/, '#d9659a'], [/purple/, '#5f3a99'], [/gr[ea]y/, '#7d8288'], [/./, '#15171c']];
function sleeveIn(text: string): string | undefined {
  const on = text.split(/[,;.]|\band\b|\bbut\b/).find((r) => /\bsleeve\b/.test(r) && !NO_SLEEVE.test(r));
  return on === undefined ? undefined : first(/((?:\w+ ){0,3})sleeve/.exec(on)![1] || on, SLEEVES);
}

/** Where somebody is from says something about skin and hair, when nothing else was said about those, and which of the faces come nearest. */
const FROM: Words<{ skin: string; hair: string; faces: string }> = [
  [/indonesian/, { skin: '#b5835c', hair: '#1d1512', faces: 'm12 m09 w04 w08' }], [/chinese/, { skin: '#dcae88', hair: '#1d1512', faces: 'm12 w11 w04 w03' }],
  [/egyptian/, { skin: '#b98a62', hair: '#1d1512', faces: 'm01 m09 w10 w08' }], [/turkish/, { skin: '#cfa27c', hair: '#2f1d13', faces: 'm01 m13 w10 w03' }],
  [/spanish|portuguese/, { skin: '#d3a580', hair: '#2f1d13', faces: 'm01 m13 m11 w10 w03' }],
];
const SKINS: Words<string> = [[/(dark|black) skin/, '#6b452e'], [/brown skin/, '#8f6242'], [/(light|pale) skin/, '#ecc3a3']];
/** The faces that go with a brown skin. */
const BROWN = 'm08 m09 m10 w05 w08';
/** The one whose hair is going. */
const THIN = 'm14';
/** For a man. A woman is a hand shorter, whatever is said. */
const HEIGHTS: Words<number> = [[/very tall/, 2.18], [/(pretty|quite|rather) tall/, 2.05], [/\btall/, 2.11], [/very (short|small) (guy|man|woman)/, 1.7], [/(pretty|quite|rather) (short|small)/, 1.83], [/\b(short|small)\b(?! \w+ \w+ hair| \w+ hair| hair)/, 1.77]];
const SHORTER = 0.14;
const SIZES: Words<readonly [number, number]> = [[/very fat/, [1.4, 1]], [/pretty fat/, [1.27, 0.85]], [/\bfat\b/, [1.34, 1]], [/pretty chubby/, [1.23, 0.7]], [/chubby/, [1.17, 0.55]], [/\b(thin|slim|skinny)\b/, [0.84, 0]]];

function bodyIn(text: string, id: string, woman: boolean | undefined): Partial<Body> {
  const chance = (k: number): number => (hash(hashText(id), k) >>> 0) / 2 ** 32;
  const age = Number(/\b([1-9]\d)\b/.exec(text)?.[1] ?? NaN);
  const from = first(text, FROM);
  const remarks = text.split(REMARKS);
  /** Without what is said about a beard: a small one makes nobody small. */
  const rest = remarks.filter((r) => !BEARD.test(r)).join(',');
  const color = first(rest, HAIR_COLORS);
  const old = age >= 50 || (!(age < 50) && /(gr[ea]y|white) hair/.test(text));
  const skin = first(text, SKINS) ?? from?.skin;
  const white = !skin || /(light|pale) skin/.test(text);
  /** One of the faces that are for everybody, when nothing was said that asks for another one. */
  const anyFace = (): string => {
    const all = whiteFacesOf(woman!).filter((f) => !(f.old && age < 50));
    return all[Math.floor(chance(73) * all.length)]!.id;
  };
  if (!text) return woman === undefined ? { skin: WHITE } : { face: anyFace() };
  const height = first(rest, HEIGHTS);
  // Nobody has to say that somebody is not fat.
  const [girth, belly] = first(text, SIZES) ?? [0.88 + 0.12 * chance(71), 0.2 * chance(72)];
  // Or that somebody wears nothing on their head.
  const out: Partial<Body> = { girth, belly, cap: undefined, headband: undefined };
  // What grows on the face has a colour of its own, which says nothing about the hair.
  const grows = remarks.filter((r) => BEARD.test(r));
  const has = (r: RegExp): boolean => grows.some((g) => r.test(g));
  const facial = has(/goatee/) ? 'goatee' : has(/beard/) ? (has(SMALL) || has(/mo?usta/) ? 'beard' : undefined) : grows.length ? 'moustache' : undefined;
  const dyed = first(grows.map((g) => g.replace(BEARD, 'hair')).join(','), HAIR_COLORS);
  if (facial) out.facial = facial;
  if (dyed) out.facialColor = dyed;
  if (/glasses|goggles/.test(text) && !/\b(no|without|not wear|never wears?)\b[^,]*(glasses|goggles)/.test(text)) out.glasses = /sports?\b[^,]*(glasses|goggles)/.test(text) ? 'sport' : 'clear';
  // The neck is the only place for one so far. All around it has to be said.
  const inked = text.split(/[,;.]|\band\b/).find((r) => /tattoo[^,]*neck|neck[^,]*tattoo/.test(r)) ?? (/tattoo[^,]*neck|neck[^,]*tattoo/.test(text) ? 'neck' : '');
  if (inked) out.tattoo = WHOLE.test(inked) ? 'whole neck' : 'neck';
  if (height) out.height = height - (woman ? SHORTER : 0);
  if (skin) out.skin = skin;
  if (/\b(wears|with) a cap\b/.test(text)) out.cap = '#f3f6fb';
  if (/head ?band/.test(text)) out.headband = '#ffffff';
  if (/(not|never) wears? (a )?(dress|skirt)/.test(text)) out.skirt = false;

  // Only when it is known whose face it is.
  const about = /hair|bald|beard|goatee|mo?usta|ponytail|skin/.test(text) || old || from;
  if (woman === undefined) return white && !skin ? { ...out, skin: WHITE } : out;
  if (!about) return { ...out, face: anyFace() };
  const bald = /\bbald\b/.test(text);
  const hair = bald ? 'bald' : /curly|curls/.test(text) ? 'curls' : /ponytail/.test(text) ? 'ponytail' : /\bbun\b/.test(text) ? 'bun' : /\blong\b[^,]*hair/.test(text) ? 'curls' : /\bshort\b[^,]*hair/.test(text) || !woman ? 'crop' : undefined;
  const beard = grows.length > 0 && !facial;
  const long = !woman && hair === 'curls' && /\blong\b[^,]*hair/.test(text);
  const brown = /(brown|dark|black) skin/.test(text);
  const fits = ({ id: face, ...f }: FaceInfo): number =>
    (hair && f.hair !== hair ? 4 : 0) + (!!f.long === long ? 0 : 4) + (!!f.beard === beard ? 0 : 2) + (!!f.old === old ? 0 : 1)
    + (from ? (from.faces.includes(face) ? 0 : 1.5) : BROWN.includes(face) === brown ? 0 : 3) + (face === THIN && !/thin/.test(text) ? 1.2 : 0);
  const all = CHOICE.filter((f) => (f.id[0] === 'w') === woman && !(white && NOT_WHITE.includes(f.id)));
  const least = Math.min(...all.map(fits));
  const best = all.filter((f) => fits(f) === least);
  out.face = best[Math.floor(chance(73) * best.length)]!.id;
  // Nobody with long hair has a beard of their own.
  if (beard && !woman && !faceInfo(out.face)!.beard) out.facial = 'beard';
  const dye = color ?? (bald ? undefined : from?.hair);
  if (dye) out.hairColor = dye;
  return out;
}

/** `woman` is what the database says, for when the words don't. */
export function described(said: Said, k: { id: string; rating: number; woman?: boolean | undefined }): Described {
  const looks = plain(said.looks ?? '');
  const extra = [...parts(said.traits), ...parts(said.other)];
  const woman = /\b(woman|girl|lady)\b/.test(looks) ? true : /\b(man|guy|boy)\b/.test(looks) ? false : k.woman;
  const [, much, side] = /^(always|strong)? ?(left|right)$/.exec(plain(said.side ?? '').trim()) ?? [];
  const traits = traitsIn(parts(said.traits));
  const stats = statsIn(extra, k.rating);
  const hand = /\b(left|right)[- ]handed/.exec(plain(said.other ?? ''))?.[1];
  // Wherever it was written.
  const all = [looks, ...extra].join(', ');
  const sleeve = sleeveIn(all);
  const body = { ...(Object.values(said).some((v) => v?.trim()) ? bodyIn(looks, k.id, woman) : {}), ...(sleeve ? { sleeve } : {}) };
  const both = /(two|double|2)[- ]?hand(ed|s)?\b[^,]*backhand|backhand[^,]*(two|double|2|both)[- ]?hand/.test(all);
  const usualPlace = /(\bnon?\b|\bnot\b|\bnever\b|n't|\bdislikes\b|\bhates\b)[^,]*australian|\b(normal|regular|standard)\b[^,]*formation/.test(all);
  return {
    ...(woman === undefined ? {} : { woman }),
    ...(hand ? { leftHanded: hand === 'left' } : {}),
    ...(side ? { side: side as 'left' | 'right', insists: much === 'always' ? 2 : much === 'strong' ? 1 : 0 } : {}),
    ...(traits.length ? { traits } : {}),
    ...(Object.keys(stats).length ? { stats } : {}),
    ...(Object.keys(body).length ? { body } : {}),
    ...(both ? { twoHanded: true } : {}),
    ...(usualPlace ? { formation: 'normal' } : {}),
    ...(/wear[^,]*padel ?casa|padel ?casa[^,]*(cloth|shirt|outfit|kit|gear)/.test(all) ? { outfit: 'padelcasa' } : {}),
  };
}
