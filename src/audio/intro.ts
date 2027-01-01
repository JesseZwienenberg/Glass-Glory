/** The sounds of the clip before a match: its music, and made with a few oscillators and noise a deep hit under a cut, air that rushes by, a camera and a coin. */
import type { Take } from '../match/intro.ts';
import { perform } from './band.ts';
import { scoreFor } from './score.ts';
import { booth, pit, solo } from './sound.ts';

/** Peaks, next to those in `LOUD`. */
const LOUDNESS = { boom: 0.5, whoosh: 0.13, click: 0.2, coin: 0.06 } as const;

function swell(c: AudioContext, to: AudioNode, peak: number, rise: number, fall: number, at = c.currentTime): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + rise);
  g.gain.setTargetAtTime(0, at + rise, fall);
  g.connect(to);
  return g;
}

let noise: AudioBuffer | null = null;
function hiss(c: AudioContext): AudioBufferSourceNode {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource();
  s.buffer = noise;
  return s;
}

/** A drum as large as the hall. */
export function boom(size: number): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.frequency.setValueAtTime(118, t);
  o.frequency.exponentialRampToValueAtTime(41, t + 0.22);
  o.connect(swell(c, to, LOUDNESS.boom * size, 0.004, 0.2));
  o.start(t);
  o.stop(t + 1.4);
  // What small loudspeakers can still play of it.
  const s = hiss(c);
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.setValueAtTime(900, t);
  low.frequency.exponentialRampToValueAtTime(140, t + 0.25);
  s.connect(low).connect(swell(c, to, LOUDNESS.boom * 0.5 * size, 0.003, 0.07));
  s.start(t, Math.random());
  s.stop(t + 0.6);
}

/** Something large comes by, in so many seconds. */
export function whoosh(long: number): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  const s = hiss(c);
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(260, t);
  band.frequency.exponentialRampToValueAtTime(2600, t + long * 0.8);
  band.frequency.exponentialRampToValueAtTime(500, t + long * 1.5);
  s.loop = true;
  s.connect(band).connect(swell(c, to, LOUDNESS.whoosh, long * 0.8, long * 0.18));
  s.start(t, Math.random());
  s.stop(t + long * 2.2);
}

/** A photo is taken: the mirror goes up, and comes down. */
export function shutter(): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  for (const [after, pitch] of [[0, 3400], [0.07, 2300]] as const) {
    const s = hiss(c);
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = pitch;
    band.Q.value = 1.6;
    const at = c.currentTime + after;
    s.connect(band).connect(swell(c, to, LOUDNESS.click, 0.002, 0.012, at));
    s.start(at, Math.random());
    s.stop(at + 0.12);
  }
}

/** A coin leaves a thumb. */
export function chink(): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  for (const [f, k] of [[3150, 1], [4870, 0.6], [7320, 0.35]] as const) {
    const o = c.createOscillator();
    o.frequency.value = f;
    o.connect(swell(c, to, LOUDNESS.coin * k, 0.002, 0.16));
    o.start(t);
    o.stop(t + 1);
  }
}

// --- The music ----------------------------------------------------------------------------------

const MUSIC = 0.62;
/** A song of somebody's own comes as loud as it can be. */
const SONG = 0.45;

export interface Tune {
  /** This take starts. Says whether there is music under it. */
  cut: (i: number) => boolean;
  /** Fades away in so many seconds. Without this the last chord rings on. */
  stop: (time: number) => void;
  /** The clip is over, so the other music may come back. */
  done: () => void;
}

/** `own` is where a song of my own is, and plays instead of what the game writes. */
export function tune(takes: readonly Take[], tour: boolean, seed: number, own: string | null = null): Tune {
  const out = pit();
  if (!out) return { cut: () => false, stop: () => {}, done: () => {} };
  solo(true);
  const { ctx: c, to } = out;
  if (!own) return written(c, to, takes, tour, seed);
  let now = 0;
  // A browser may refuse to play it. Then there is still ours.
  let t = played(c, to, own, () => {
    t = written(c, to, takes, tour, seed);
    t.cut(now);
  });
  return { cut: (i) => t.cut((now = i)), stop: (time) => t.stop(time), done: () => t.done() };
}

/** A song from a file: from its start, and it fades when the clip is over. */
function played(c: AudioContext, to: AudioNode, url: string, fails: () => void): Tune {
  const a = new Audio(url);
  // A short one starts over.
  a.loop = true;
  const bus = c.createGain();
  bus.gain.value = SONG;
  c.createMediaElementSource(a).connect(bus).connect(to);
  let [on, over] = [false, false];
  const go = (): void => void a.play().catch(() => {
    // It also says no when it has to stop before it could start.
    if (over || document.hidden) return;
    off();
    fails();
  });
  /** The clip waits too while nobody can see it. */
  const seen = (): void => {
    if (document.hidden) a.pause();
    else if (on) go();
  };
  const off = (): void => {
    over = true;
    document.removeEventListener('visibilitychange', seen);
    a.pause();
    bus.disconnect();
  };
  const fade = (time: number): void => {
    if (over) return;
    over = true;
    bus.gain.setTargetAtTime(0, c.currentTime, time / 3);
    setTimeout(off, 2000 * time);
  };
  document.addEventListener('visibilitychange', seen);
  return {
    cut() {
      if (!on && !over) {
        on = true;
        go();
      }
      return true;
    },
    stop: fade,
    done() {
      fade(1.2);
      solo(false);
    },
  };
}

/**
 * Our own music for these takes. Every take is a recording of its own, made one after the other while the clip runs already, and starts together with its picture: so the music
 * can't run ahead of a phone that is slow. Nothing of it is ever in the way: whatever isn't ready in time comes in later, where it would have been by then.
 */
function written(c: AudioContext, to: AudioNode, takes: readonly Take[], tour: boolean, seed: number): Tune {
  const bus = c.createGain();
  bus.gain.value = MUSIC;
  bus.connect(to);
  const ready: AudioBuffer[] = [];
  let [now, since, over] = [-1, 0, false];
  const play = (i: number): void => {
    const b = ready[i]!;
    const late = Math.max(0, c.currentTime - since);
    if (late >= takes[i]!.long) return;
    const s = c.createBufferSource();
    const g = c.createGain();
    s.buffer = b;
    // From halfway on it has to come up first.
    g.gain.setValueAtTime(late > 0.01 ? 0 : 1, c.currentTime);
    g.gain.linearRampToValueAtTime(1, c.currentTime + 0.03);
    s.connect(g).connect(bus);
    s.start(0, late);
    if (i === takes.length - 1) s.onended = () => bus.disconnect();
  };
  void (async () => {
    const notes = scoreFor(takes, tour, seed);
    for (let i = 0; i < takes.length && !over; i++) {
      // What has gone by already is not worth making any more.
      if (i < now) continue;
      ready[i] = await perform(notes[i]!, takes[i]!.long, tour, i === takes.length - 1);
      if (now === i && !over) play(i);
    }
  // A phone that can't do this has a clip without music.
  })().catch(() => {});
  return {
    cut(i) {
      [now, since] = [i, c.currentTime];
      if (!over && ready[i]) play(i);
      return over || !!ready[i];
    },
    stop(time) {
      if (over) return;
      over = true;
      bus.gain.setTargetAtTime(0, c.currentTime, time / 3);
      setTimeout(() => bus.disconnect(), 2000 * time);
    },
    done: () => solo(false),
  };
}
