/** Quiet music for the screens between matches: an electric piano that never plays quite the same thing. */
import { bassNote, keyNote } from './recipes.ts';

const BEAT = 60 / 74;
/** Four chords that turn around, as notes on a piano (69 is A at 440 Hz): bass first. */
export const CHORDS: readonly (readonly number[])[] = [
  [38, 57, 61, 64, 66], [35, 57, 61, 62, 66], [43, 59, 62, 66, 69], [45, 59, 61, 64, 67],
];
/** What may float above them: five notes that fit everywhere. */
export const ABOVE = [69, 71, 74, 76, 78, 81] as const;
export const LOUD_MUSIC = 0.07;

const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);
const RATE = 24000;

export class Music {
  private readonly c: AudioContext;
  private readonly out: GainNode;
  private readonly notes = new Map<string, AudioBuffer>();
  private timer = 0;
  private bar = 0;
  private at = 0;

  constructor(c: AudioContext, to: AudioNode) {
    this.c = c;
    this.out = c.createGain();
    this.out.gain.value = 0;
    const warm = c.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 2100;
    warm.Q.value = 0.3;
    this.out.connect(warm).connect(to);
  }

  /** On or off, never with a jump. */
  set(on: boolean, time: number): void {
    this.out.gain.setTargetAtTime(on ? 1 : 0, this.c.currentTime, time);
    if (on === this.timer > 0) return;
    if (on) {
      this.at = this.c.currentTime + 0.3;
      this.bar = 0;
      this.timer = window.setInterval(() => this.write(), 400);
    } else {
      clearInterval(this.timer);
      this.timer = 0;
    }
  }

  /** Stays a little ahead of the clock, bar by bar. */
  private write(): void {
    if (this.c.state !== 'running') return;
    if (this.at < this.c.currentTime) this.at = this.c.currentTime + 0.05;
    while (this.at < this.c.currentTime + 1) {
      const [low, ...chord] = CHORDS[this.bar % CHORDS.length]!;
      this.note('bass', low!, this.at, 0.9);
      if (Math.random() < 0.5) this.note('bass', low! + 12, this.at + 2.5 * BEAT, 0.4);
      chord.forEach((n, i) => this.note('key', n, this.at + i * 0.018, 0.5));
      if (Math.random() < 0.6) chord.slice(1).forEach((n) => this.note('key', n, this.at + 2.5 * BEAT, 0.28));
      // Now and then a few loose notes on top, with room around them.
      if (this.bar % 2 && Math.random() < 0.75) {
        let k = Math.floor(Math.random() * ABOVE.length);
        for (const beat of [1, 1.5, 2, 3]) {
          if (Math.random() < 0.4) continue;
          k = Math.max(0, Math.min(ABOVE.length - 1, k + Math.floor(Math.random() * 3) - 1));
          this.note('key', ABOVE[k]!, this.at + beat * BEAT, 0.42);
        }
      }
      this.bar++;
      this.at += 4 * BEAT;
    }
  }

  private note(kind: 'bass' | 'key', n: number, at: number, gain: number): void {
    const key = `${kind}${n}`;
    let b = this.notes.get(key);
    if (!b) {
      const samples = (kind === 'bass' ? bassNote : keyNote)(RATE, hertz(n));
      b = this.c.createBuffer(1, samples.length, RATE);
      b.copyToChannel(samples, 0);
      this.notes.set(key, b);
    }
    const src = this.c.createBufferSource();
    src.buffer = b;
    const g = this.c.createGain();
    g.gain.value = gain * LOUD_MUSIC * (0.85 + Math.random() * 0.3);
    src.connect(g).connect(this.out);
    src.start(at);
  }
}
