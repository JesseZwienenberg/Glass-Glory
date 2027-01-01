/**
 * Plays the match: the samples from `recipes.ts` at the right moment, place and loudness, in a hall.
 * The rackets are recordings from a real court, everything else is worked out on the phone. Slow
 * motion lowers it a little.
 */
import { RACKET_KINDS, type RacketKind } from '../data/rackets.ts';
import type { Mark, Stroke } from '../match/film.ts';
import { Music } from './music.ts';
import {
  MURMUR_TIME, PEOPLE_RATE, TALKERS, applause, bodyFall, chorus, footstep, glassHit, hallEcho, highFive, meshHit, netHit, racketHit, talker, turfBounce, type Sample,
} from './recipes.ts';
import { finish } from './synth.ts';

/** Highest peaks, before `knee`. The racket is the loudest thing on court; all others are set against it. */
export const LOUD = { racket: 1.15, turf: 0.5, glass: 0.88, mesh: 0.65, net: 0.75, step: 0.085, fall: 0.34, five: 0.3, claps: 0.34, voices: 0.12, murmur: 0.035 };

/** How strong the hall answers. The recordings bring their own court along, so they need less. */
const ECHO = 0.34;
const ECHO_HITS = 0.15;
/** Two rackets of one kind still differ a little, so you hear who hits. */
const TUNES = [1, 0.97, 1.03, 0.985];
const TAKES = 4;
const SLOW = 0.7;

let ctx: AudioContext | null = null;
let court: GainNode;
let hits: GainNode;
let stand: GainNode;
let murmur: GainNode;
/** The loudspeakers of the hall. */
let tower: GainNode;
let music: Music;
/** Past the hall: it brings its own. */
let front: GainNode;
const on = { sound: true, crowd: true, music: true };
let frozen = false;
let playing = false;

/** Straight up to 0.7 and then bending towards 1: ordinary sounds pass untouched, pile-ups do not crackle. */
export const knee = (x: number): number => (Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((Math.abs(x) - 0.7) / 0.3)));

/** Where a sound sits between left and right. The ball can fly far out of the court, the ears cannot. */
export const panOf = (x: number): number => Math.max(-0.8, Math.min(0.8, x / 9));

/** Further away is softer: 1 at our back glass, 0.6 at theirs. */
export const nearness = (y: number): number => Math.max(0.5, Math.min(1, 1 - 0.4 * ((y + 10) / 20)));

/** How hard a stroke sounds, from 0 for a touch to 1 for a full smash. */
export const powerOf = (speed: number): number => Math.max(0, Math.min(1, (speed - 5) / 22));

function setUp(): AudioContext {
  if (ctx) return ctx;
  const c = (ctx = new AudioContext({ latencyHint: 'interactive' }));
  const limit = c.createWaveShaper();
  // The curve covers -2 to 2, so what goes in is halved first.
  limit.curve = Float32Array.from({ length: 4097 }, (_, i) => knee((i / 2048 - 1) * 2));
  const half = c.createGain();
  half.gain.value = 0.5;
  half.connect(limit).connect(c.destination);
  court = c.createGain();
  stand = c.createGain();
  hits = c.createGain();
  court.connect(half);
  hits.connect(half);
  stand.connect(half);

  const echo = c.createConvolver();
  echo.normalize = false;
  const answer = c.createBuffer(2, Math.ceil(0.75 * c.sampleRate), c.sampleRate);
  for (const side of [0, 1]) answer.copyToChannel(hallEcho(c.sampleRate, side), side);
  echo.buffer = answer;
  const wet = c.createGain();
  wet.gain.value = ECHO;
  court.connect(echo).connect(wet).connect(half);
  const less = c.createGain();
  less.gain.value = ECHO_HITS / ECHO;
  hits.connect(less).connect(echo);
  tower = c.createGain();
  tower.connect(half);
  tower.connect(less);

  murmur = c.createGain();
  murmur.gain.value = 0;
  murmur.connect(stand);
  music = new Music(c, half);
  front = c.createGain();
  front.connect(half);
  prepare();
  settle(0.1);
  return c;
}

/** Browsers only allow sound after a touch. */
export function wake(): void {
  const c = setUp();
  if (c.state !== 'running' && on.sound && !document.hidden) void c.resume();
}

export function sleep(): void {
  void ctx?.suspend();
}

export function setSound(sound: boolean, crowdOn: boolean, musicOn: boolean): void {
  on.sound = sound;
  on.crowd = crowdOn;
  on.music = musicOn;
  if (!ctx) return;
  if (sound && !document.hidden) void ctx.resume();
  else void ctx.suspend();
  settle(0.2);
}

const ready = (): boolean => ctx !== null && ctx.state === 'running' && on.sound;

/** The clip before a match brings its own music, so the piano of the menu is quiet. */
export function solo(yes: boolean): void {
  alone = yes;
  settle(0.4);
}
let alone = false;
/** Where that music comes out. Null while there is no music. */
export const pit = (): { ctx: AudioContext; to: AudioNode } | null => (ready() && on.music ? { ctx: ctx!, to: front } : null);

/** Where the recorded voices come out: the umpire in the hall, the commentator as on television. Null while there is no sound. */
export const booth = (): { ctx: AudioContext; umpire: AudioNode; commentator: AudioNode } | null => (ready() ? { ctx: ctx!, umpire: tower, commentator: stand } : null);

// --- The samples --------------------------------------------------------------------------------

const shelf = new Map<string, AudioBuffer>();

function store(key: string, samples: Sample, rate: number): AudioBuffer {
  const b = ctx!.createBuffer(1, samples.length, rate);
  b.copyToChannel(samples, 0);
  shelf.set(key, b);
  return b;
}

/** Made the first time it is needed, and kept. */
function take(key: string, make: (rate: number) => Sample, rate = ctx!.sampleRate): AudioBuffer {
  return shelf.get(key) ?? store(key, make(rate), rate);
}

/** Where the recordings are, as `./hits/<kind>-<take>.wav`. */
const FILES = import.meta.glob<string>('./hits/*.wav', { query: '?url', import: 'default', eager: true });

/** Reads the recordings. One that fails is replaced by a hit from `recipes.ts`. */
async function load(): Promise<void> {
  await Promise.all(RACKET_KINDS.flatMap((kind) => Array.from({ length: TAKES }, async (_, n) => {
    try {
      const answer = await fetch(FILES[`./hits/${kind}-${n + 1}.wav`]!);
      if (answer.ok) shelf.set(`${kind}${n}`, await ctx!.decodeAudioData(await answer.arrayBuffer()));
    } catch {
      // Then the hit from the recipe stays.
    }
  })));
}
const hitOf = (kind: RacketKind, n: number): AudioBuffer => shelf.get(`${kind}${n}`) ?? take(`racket${n}`, (r) => racketHit(r, n * 31));
const turfOf = (n: number): AudioBuffer => take(`turf${n}`, (r) => turfBounce(r, 20 + n));
const glassOf = (hard: boolean, n: number): AudioBuffer => take(`glass${hard}${n}`, (r) => glassHit(r, hard, 40 + n));
const meshOf = (n: number): AudioBuffer => take(`mesh${n}`, (r) => meshHit(r, 60 + n));
const netOf = (n: number): AudioBuffer => take(`net${n}`, (r) => netHit(r, 80 + n));
const stepOf = (n: number): AudioBuffer => take(`step${n}`, (r) => footstep(r, 100 + n));
const fallOf = (n: number): AudioBuffer => take(`fall${n}`, (r) => bodyFall(r, 130 + n));
const fiveOf = (n: number): AudioBuffer => take(`five${n}`, (r) => highFive(r, 110 + n));
const clapsOf = (n: number): AudioBuffer => take(`claps${n}`, () => applause(120 + n), PEOPLE_RATE);
const chorusOf = (good: boolean, n: number): AudioBuffer => take(`chorus${good}${n}`, () => chorus(good, 140 + n), PEOPLE_RATE);

/** Makes everything ahead of time in small bites, so no picture is late. */
function prepare(): void {
  const jobs: (() => void)[] = [];
  void load();
  for (const n of [0, 1, 2]) jobs.push(() => turfOf(n), () => meshOf(n), () => stepOf(n), () => stepOf(n + 3), () => fiveOf(n), () => fallOf(n), () => glassOf(true, n), () => glassOf(false, n), () => netOf(n));
  for (const n of [0, 1]) jobs.push(() => clapsOf(n), () => chorusOf(true, n), () => chorusOf(false, n));
  const hum = new Float32Array(MURMUR_TIME * PEOPLE_RATE);
  for (let who = 0; who < TALKERS; who++) jobs.push(() => talker(hum, who));
  jobs.push(() => {
    const src = ctx!.createBufferSource();
    src.buffer = store('murmur', finish(hum, 0), PEOPLE_RATE);
    src.loop = true;
    src.connect(murmur);
    src.start();
  });
  const next = (): void => {
    jobs.shift()?.();
    if (jobs.length) setTimeout(next, 8);
  };
  setTimeout(next, 30);
}

interface Where { gain: number; x: number; slow?: boolean; pitch?: number }

function put(b: AudioBuffer, o: Where, to: AudioNode = court): void {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = (o.slow ? SLOW : 1) * (o.pitch ?? 1);
  const g = c.createGain();
  g.gain.value = o.gain;
  const p = c.createStereoPanner();
  p.pan.value = panOf(o.x);
  src.connect(g).connect(p).connect(to);
  src.start();
}

/** Never the same one twice in a row. */
const last = new Map<string, number>();
function turn(what: string, of: number): number {
  const n = ((last.get(what) ?? 0) + 1 + Math.floor(Math.random() * (of - 1))) % of;
  last.set(what, n);
  return n;
}
const loose = (): number => 0.98 + Math.random() * 0.04;

// --- On court -----------------------------------------------------------------------------------

let kinds: readonly RacketKind[] = [];

/** Which racket everybody on court holds, by seat. This is all the sound has to know about rackets. */
export function setRackets(bySeat: readonly RacketKind[]): void {
  kinds = bySeat;
}

/** What a stroke does to the crack of a hit, in dB: a soft touch hardly has any. */
export const crackOf = (power: number): number => -11 * (1 - Math.min(1, power / 0.6));

export const racket = (s: Stroke, slow: boolean): void => knock(s.hitter, s.contact.x, s.contact.y, s.speed, slow);

/** Somebody hits a ball, that is all there is to hear of it. */
export function knock(seat: number, x: number, y: number, speed: number, slow = false): void {
  if (!ready()) return;
  const power = powerOf(speed);
  const crack = ctx!.createBiquadFilter();
  crack.type = 'highshelf';
  crack.frequency.value = 2500;
  crack.gain.value = crackOf(power);
  crack.connect(hits);
  put(hitOf(kinds[seat] ?? 'allround', turn('racket', TAKES)), {
    gain: LOUD.racket * nearness(y) * (0.38 + 0.62 * power), x, slow,
    pitch: (TUNES[seat] ?? 1) * (0.96 + 0.08 * power) * loose(),
  }, crack);
}

export function touch(m: Mark, slow: boolean): void {
  if (!ready()) return;
  const v = nearness(m.y) * Math.min(1, 0.12 + m.speed / 24);
  const at = { x: m.x, slow, pitch: loose() };
  if (m.on === 'turf') put(turfOf(turn('turf', 3)), { ...at, gain: LOUD.turf * v });
  else if (m.on === 'glass') put(glassOf(m.speed > 13, turn('glass', 3)), { ...at, gain: LOUD.glass * v });
  // A ball that the wire holds sounds deeper: it gives, and doesn't spring back.
  else if (m.on === 'mesh') put(meshOf(turn('mesh', 3)), { ...at, pitch: at.pitch * (m.held ? 0.72 : 1), gain: LOUD.mesh * v * (m.held ? 1.35 : 1) });
  // One that clips the tape gives a short tick, and one in the net a dull thud.
  else put(netOf(turn('net', 3)), { ...at, pitch: at.pitch * (m.tape ? 1.5 : 1), gain: LOUD.net * v * (m.tape ? 1.4 : 1) });
}

/** A running foot lands. `speed` is how fast its owner moves, in m/s. */
export function step(x: number, y: number, speed: number, slow: boolean): void {
  if (!ready()) return;
  put(stepOf(turn('step', 6)), { gain: LOUD.step * nearness(y) ** 2 * Math.min(1, 0.25 + speed / 6), x, slow, pitch: loose() });
}

/** Somebody who dived lands on the floor. */
export function fall(x: number, y: number, slow: boolean): void {
  if (ready()) put(fallOf(turn('fall', 3)), { gain: LOUD.fall * nearness(y), x, slow, pitch: loose() });
}

/** Two partners give each other a high five. */
export function clap(x: number, y: number): void {
  if (ready()) put(fiveOf(turn('five', 3)), { gain: LOUD.five * nearness(y) ** 2, x, slow: false, pitch: loose() });
}

// --- Around it ----------------------------------------------------------------------------------

/** The ball is still in play and somebody does something special: a short shout, but nobody claps before the point is over. */
export function thrill(): void {
  if (ready() && on.crowd) put(chorusOf(true, turn('chorus', 2)), { gain: LOUD.voices * 0.8, x: 0 }, stand);
}

/** The point is over: people clap for us, or sigh with us. */
export function crowd(good: boolean, size: number): void {
  if (!ready() || !on.crowd) return;
  if (good) put(clapsOf(turn('claps', 2)), { gain: LOUD.claps * size, x: 0 }, stand);
  put(chorusOf(good, turn('chorus', 2)), { gain: LOUD.voices * size, x: 0 }, stand);
}

/** The hall: people talk between points, hush while the ball is in play and hold their breath when time stops. */
function settle(time: number): void {
  if (!ctx) return;
  const talk = !on.crowd || !court || !matchOn ? 0 : frozen ? 0 : playing ? 0.25 : 1;
  murmur.gain.setTargetAtTime(LOUD.murmur * talk, ctx.currentTime, time);
  // Behind the front page the same rallies are only scenery.
  for (const g of [court, hits]) g.gain.setTargetAtTime(matchOn ? 1 : 0.22, ctx.currentTime, time);
  music.set(on.music && !matchOn && !alone, matchOn || alone ? 0.4 : 1.2);
}
let matchOn = false;

/** Tells the sound whether a match is on. Music is for the other screens. */
export function scene(match: boolean): void {
  matchOn = match;
  if (!match) frozen = playing = false;
  settle(0.4);
}

/** What the match is doing: `still` when time stands still for a decision, `live` while the ball flies. */
export function mood(now: 'still' | 'live' | 'between'): void {
  const was = frozen;
  frozen = now === 'still';
  playing = now === 'live';
  settle(frozen ? 0.1 : playing ? 0.5 : 0.8);
  if (was !== frozen && ready()) breath(frozen);
}

/** The moment time stops or starts again: a soft fifth that sinks away, or rises. */
function breath(stop: boolean): void {
  const c = ctx!;
  const t = c.currentTime;
  for (const [f, g] of [[293.7, 0.05], [440, 0.03]] as const) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(stop ? f : f * 0.75, t);
    o.frequency.exponentialRampToValueAtTime(stop ? f * 0.75 : f, t + (stop ? 0.5 : 0.22));
    const v = c.createGain();
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(g, t + 0.05);
    v.gain.setTargetAtTime(0, t + 0.08, stop ? 0.14 : 0.07);
    o.connect(v).connect(stand);
    o.start(t);
    o.stop(t + 1);
  }
}
