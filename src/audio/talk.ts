/**
 * Who speaks when. The umpire and the commentator never talk through each other: whoever comes second waits, and what is no longer news is not said at all.
 * The match never waits for a voice. The Spanish voices are recordings, one file for each of them with all their lines behind each other (`voices/clips.ts`).
 */
import { booth } from './sound.ts';
import { CLIPS, RATE } from './voices/clips.ts';
import commentatorUrl from './voices/commentator.mp3?url';
import umpireUrl from './voices/umpire.mp3?url';
import { hushVoice, say } from './voice.ts';

export type Speaker = 'umpire' | 'commentator';

const URLS: Record<Speaker, string> = { umpire: umpireUrl, commentator: commentatorUrl };
/** How loud they are. The recordings are all equally loud themselves. */
const LOUD_VOICE: Record<Speaker, number> = { umpire: 0.62, commentator: 0.6 };
/** Seconds between two parts of one call, and between two people. */
const PAUSE = 0.1;
const GAP = 0.15;
/** Seconds in which somebody who is cut off fades away. */
const FADE = 0.06;
/** Seconds that the voice of the phone needs for a letter, for when it doesn't say that it is ready. */
const LETTER = 0.085;

const tapes = new Map<Speaker, Promise<AudioBuffer | null>>();
const loaded = new Map<Speaker, AudioBuffer>();

/** Gets the recordings of somebody who is going to speak. They stay at their own rate, because at that of the phone they would take twice the memory. */
export function invite(who: Speaker): void {
  if (tapes.has(who)) return;
  tapes.set(who, (async () => {
    try {
      const answer = await fetch(URLS[who]);
      const tape = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await answer.arrayBuffer());
      loaded.set(who, tape);
      return tape;
    } catch {
      // Another time, perhaps. Without it there is simply nobody who speaks.
      tapes.delete(who);
      return null;
    }
  })());
}

/** Whoever has the floor. */
let now: { who: Speaker; stop: () => void } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** What is going to be said after that. Each says how many seconds it takes. */
let line: (() => number)[] = [];
/** Goes up when everything that somebody still wanted to say is old. */
let era = 0;
/** Forgets what had to wait. */
const forget = (): void => {
  line = [];
  era++;
};

function next(): void {
  clearTimeout(timer);
  now = null;
  const go = line.shift();
  if (!go) return;
  const time = go();
  if (time > 0) timer = setTimeout(next, (time + GAP) * 1000);
  else next();
}

function queue(go: () => number): void {
  line.push(go);
  if (!now) next();
}

/** Plays these lines behind each other, and returns how long that takes. Nothing when one of them was never recorded. */
function roll(who: Speaker, lines: readonly string[]): number {
  const out = booth();
  const tape = loaded.get(who);
  const clips = lines.map((l) => CLIPS[who][l]);
  if (!out || !tape || !clips.length || clips.some((c) => !c)) return 0;
  const { ctx } = out;
  const g = ctx.createGain();
  g.gain.value = LOUD_VOICE[who];
  g.connect(out[who]);
  let t = 0;
  for (const [from, long] of clips as [number, number][]) {
    const src = ctx.createBufferSource();
    src.buffer = tape;
    src.connect(g);
    src.start(ctx.currentTime + t, from, long);
    t += long + PAUSE;
  }
  now = { who, stop: () => {
    g.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
    setTimeout(() => g.disconnect(), FADE * 4000);
  } };
  return t - PAUSE;
}

const always = (): boolean => true;

/** The umpire, in Spanish. `holds`: whether it is still true when it is their turn to speak. */
export const call = (lines: readonly string[], holds = always): void => queue(() => (holds() ? roll('umpire', lines) : 0));

/** And in English, with the voice of the phone. */
export const callOut = (text: string, holds = always): void => queue(() => {
  if (!text || !holds() || !say(text)) return 0;
  now = { who: 'umpire', stop: hushVoice };
  return text.length * LETTER;
});

/** The commentator, in the middle of a rally: only when nobody else speaks. */
export function remark(text: string): void {
  if (!now) queue(() => roll('commentator', [text]));
}

/** The commentator, when everybody else has finished. At the start of a match the recordings may still be on their way: then as soon as they are here. */
export function comment(text: string): void {
  const say = (): void => queue(() => roll('commentator', [text]));
  const asked = era;
  if (loaded.has('commentator')) say();
  else void tapes.get('commentator')?.then((tape) => tape && asked === era && say());
}

/** The commentator, at once: this is what it was all about. The umpire is never cut off. */
export function exclaim(text: string): void {
  forget();
  if (now?.who === 'commentator') {
    now.stop();
    now = null;
  }
  comment(text);
}

/** The next point starts: whatever had to wait until now is old. */
export const onward = forget;

/** Nobody says anything any more. */
export function hush(): void {
  clearTimeout(timer);
  forget();
  now?.stop();
  now = null;
  hushVoice();
}
