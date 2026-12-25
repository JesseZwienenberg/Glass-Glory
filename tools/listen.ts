/**
 * Writes every sound to a WAV file and measures it: `npm run listen -- <folder>`.
 * "until -20 dB" is how long a sound lasts, "centre" is how bright it is, and "phone" is how much
 * is left on a small speaker that plays nothing below 450 Hz.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PEOPLE_RATE, applause, bassNote, chorus, footstep, glassHit, keyNote, meshHit, netHit, racketHit, turfBounce, type Sample } from '../src/audio/recipes.ts';
import { measure } from '../src/audio/measure.ts';

const RATE = 48000;
const folder = process.argv[2] ?? 'listen';
mkdirSync(folder, { recursive: true });

function wav(s: Sample, rate: number): Buffer {
  const b = Buffer.alloc(44 + s.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + s.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(s.length * 2, 40);
  s.forEach((x, i) => b.writeInt16LE(Math.round(x * 32000), 44 + i * 2));
  return b;
}

const all: [string, Sample, number][] = [
  ...[0, 0.25, 0.5, 0.75, 1].map((p): [string, Sample, number] => [`racket-${p * 100}`, racketHit(RATE, p, 1, 1 + p * 40), RATE]),
  ['turf', turfBounce(RATE, 20), RATE], ['glass-soft', glassHit(RATE, false, 40), RATE], ['glass-hard', glassHit(RATE, true, 40), RATE],
  ['mesh', meshHit(RATE, 60), RATE], ['net', netHit(RATE, 80), RATE], ['step', footstep(RATE, 100), RATE],
  ['applause', applause(120), PEOPLE_RATE], ['yeah', chorus(true, 140), PEOPLE_RATE], ['ooh', chorus(false, 140), PEOPLE_RATE],
  ['key', keyNote(RATE, 440), RATE], ['bass', bassNote(RATE, 73.4), RATE],
];
console.log('sound        until -20 dB   centre   phone');
for (const [name, samples, rate] of all) {
  writeFileSync(join(folder, `${name}.wav`), wav(samples, rate));
  const m = measure(samples, rate);
  console.log(`${name.padEnd(12)} ${m.ms.toFixed(0).padStart(9)} ms ${m.centre.toFixed(0).padStart(6)} Hz ${m.phone.toFixed(1).padStart(5)} dB`);
}
