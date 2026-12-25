/**
 * Plays the match: the samples from `recipes.ts` at the right moment, place and loudness, in a hall.
 * Everything is worked out on the phone; there are no sound files. Slow motion lowers it a little.
 */
import type { Mark, Stroke } from '../match/film.ts';
import { Music } from './music.ts';
import {
  MURMUR_TIME, PEOPLE_RATE, TALKERS, applause, chorus, footstep, glassHit, hallEcho, meshHit, netHit, racketHit, talker, turfBounce, type Sample,
} from './recipes.ts';
import { finish } from './synth.ts';

/** Highest peaks, before `knee`. The racket is the loudest thing on court; all others are set against it. */
export const LOUD = { racket: 1.1, turf: 0.5, glass: 0.88, mesh: 0.65, net: 0.75, step: 0.085, claps: 0.34, voices: 0.12, murmur: 0.035 };

/** How strong the hall answers. */
const ECHO = 0.34;
/** Everybody has another racket, so you hear who hits. */
const TUNES = [1, 0.93, 1.07, 0.97];
const POWERS = 5;
const SLOW = 0.7;

let ctx: AudioContext | null = null;
let court: GainNode;
let stand: GainNode;
let murmur: GainNode;
let music: Music;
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
  court.connect(half);
  stand.connect(half);

  const echo = c.createConvolver();
  echo.normalize = false;
  const answer = c.createBuffer(2, Math.ceil(0.75 * c.sampleRate), c.sampleRate);
  for (const side of [0, 1]) answer.copyToChannel(hallEcho(c.sampleRate, side), side);
  echo.buffer = answer;
  const wet = c.createGain();
  wet.gain.value = ECHO;
  court.connect(echo).connect(wet).connect(half);

  murmur = c.createGain();
  murmur.gain.value = 0;
  murmur.connect(stand);
  music = new Music(c, half);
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

const racketOf = (seat: number, power: number, n: number): AudioBuffer =>
  take(`racket${seat}.${power}.${n}`, (r) => racketHit(r, power / (POWERS - 1), TUNES[seat] ?? 1, seat * 100 + power * 10 + n));
const turfOf = (n: number): AudioBuffer => take(`turf${n}`, (r) => turfBounce(r, 20 + n));
const glassOf = (hard: boolean, n: number): AudioBuffer => take(`glass${hard}${n}`, (r) => glassHit(r, hard, 40 + n));
const meshOf = (n: number): AudioBuffer => take(`mesh${n}`, (r) => meshHit(r, 60 + n));
const netOf = (n: number): AudioBuffer => take(`net${n}`, (r) => netHit(r, 80 + n));
const stepOf = (n: number): AudioBuffer => take(`step${n}`, (r) => footstep(r, 100 + n));
const clapsOf = (n: number): AudioBuffer => take(`claps${n}`, () => applause(120 + n), PEOPLE_RATE);
const chorusOf = (good: boolean, n: number): AudioBuffer => take(`chorus${good}${n}`, () => chorus(good, 140 + n), PEOPLE_RATE);

/** Makes everything ahead of time in small bites, so no picture is late. */
function prepare(): void {
  const jobs: (() => void)[] = [];
  for (let p = POWERS - 1; p >= 0; p--) for (let seat = 0; seat < 4; seat++) for (const n of [0, 1]) jobs.push(() => racketOf(seat, p, n));
  for (const n of [0, 1, 2]) jobs.push(() => turfOf(n), () => meshOf(n), () => stepOf(n), () => stepOf(n + 3), () => glassOf(true, n), () => glassOf(false, n), () => netOf(n));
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

export function racket(s: Stroke, slow: boolean): void {
  if (!ready()) return;
  const power = powerOf(s.speed);
  put(racketOf(s.hitter, Math.round(power * (POWERS - 1)), turn('racket', 2)), {
    gain: LOUD.racket * nearness(s.contact.y) * (0.38 + 0.62 * power), x: s.contact.x, slow, pitch: loose(),
  });
}

export function touch(m: Mark, slow: boolean): void {
  if (!ready()) return;
  const v = nearness(m.y) * Math.min(1, 0.12 + m.speed / 24);
  const at = { x: m.x, slow, pitch: loose() };
  if (m.on === 'turf') put(turfOf(turn('turf', 3)), { ...at, gain: LOUD.turf * v });
  else if (m.on === 'glass') put(glassOf(m.speed > 13, turn('glass', 3)), { ...at, gain: LOUD.glass * v });
  else if (m.on === 'mesh') put(meshOf(turn('mesh', 3)), { ...at, gain: LOUD.mesh * v });
  else put(netOf(turn('net', 3)), { ...at, gain: LOUD.net * v });
}

/** A running foot lands. `speed` is how fast its owner moves, in m/s. */
export function step(x: number, y: number, speed: number, slow: boolean): void {
  if (!ready()) return;
  put(stepOf(turn('step', 6)), { gain: LOUD.step * nearness(y) ** 2 * Math.min(1, 0.25 + speed / 6), x, slow, pitch: loose() });
}

// --- Around it ----------------------------------------------------------------------------------

/** People clap for us, or sigh with us. */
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
  court.gain.setTargetAtTime(matchOn ? 1 : 0.22, ctx.currentTime, time);
  music.set(on.music && !matchOn, matchOn ? 0.4 : 1.2);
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
