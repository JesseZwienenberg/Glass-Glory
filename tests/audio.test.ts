import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { measure } from '../src/audio/measure.ts';
import { MURMUR_TIME, PEOPLE_RATE, TALKERS, applause, bodyFall, chorus, footstep, glassHit, hallEcho, highFive, meshHit, netHit, racketHit, talker, turfBounce } from '../src/audio/recipes.ts';
import { crackOf, crowd, knee, nearness, panOf, powerOf, thrill, wake } from '../src/audio/sound.ts';
import { RACKET_KINDS } from '../src/data/rackets.ts';
import { callFor } from '../src/match/call.ts';
import { addPoint, newScore, type Score } from '../src/sim/score.ts';

const RATE = 48000;

describe('the sounds of the court', () => {
  test('every kind of racket has its recordings, they start at once and each kind has its own tone', () => {
    const centre = Object.fromEntries(RACKET_KINDS.map((kind) => {
      const takes = [1, 2, 3, 4].map((n) => {
        const b = readFileSync(`src/audio/hits/${kind}-${n}.wav`);
        const at = b.indexOf('data') + 8;
        const s = Float32Array.from({ length: (b.length - at) / 2 }, (_, i) => b.readInt16LE(at + i * 2) / 32768);
        const top = s.reduce((x, y) => Math.max(x, Math.abs(y)), 0);
        expect(top).toBeGreaterThan(0.8);
        // Nobody waits for the sound of a hit.
        expect(s.findIndex((x) => Math.abs(x) > top / 4) / b.readUInt32LE(24)).toBeLessThan(0.008);
        return measure(s, b.readUInt32LE(24)).centre;
      });
      return [kind, takes.reduce((x, y) => x + y) / 4];
    }));
    expect(centre.power!).toBeGreaterThan(centre.allround! * 1.2);
    expect(centre.allround!).toBeGreaterThan(centre.control! * 1.2);
  });

  test('a harder stroke has more crack', () => {
    expect(crackOf(0)).toBeLessThan(crackOf(0.3));
    expect(crackOf(0.3)).toBeLessThan(crackOf(0.6));
    expect(crackOf(1)).toBeCloseTo(0);
  });

  test('glass and wire ring on, turf and net do not', () => {
    const long = (s: Float32Array): number => measure(s, RATE).ms;
    expect(long(glassHit(RATE, true, 1))).toBeGreaterThan(60);
    expect(long(meshHit(RATE, 1))).toBeGreaterThan(60);
    // Nothing rings here: what is left after the bounce is the court around it.
    expect(long(turfBounce(RATE, 1))).toBeLessThan(90);
    expect(long(netHit(RATE, 1))).toBeLessThan(60);
  });

  test('everything is clean: no broken numbers, no jump at the start or the end', () => {
    const all = [racketHit(RATE, 1), turfBounce(RATE, 1), glassHit(RATE, true, 1), meshHit(RATE, 1), netHit(RATE, 1), footstep(RATE, 1), bodyFall(RATE, 1), highFive(RATE, 1), applause(1), chorus(true, 1), chorus(false, 1)];
    for (const s of all) {
      expect(s.every(Number.isFinite)).toBe(true);
      expect(s.reduce((a, x) => Math.max(a, Math.abs(x)), 0)).toBeCloseTo(1, 5);
      expect(Math.abs(s[0]!)).toBeLessThan(0.05);
      expect(Math.abs(s.at(-1)!)).toBeLessThan(0.01);
    }
    expect(hallEcho(RATE, 0).every(Number.isFinite)).toBe(true);
  });

  test('people talking are voices, not hiss, and the loop has no seam', () => {
    const hum = new Float32Array(MURMUR_TIME * PEOPLE_RATE);
    for (let i = 0; i < TALKERS; i++) talker(hum, i);
    let top = 0;
    let jump = 0;
    let power = 0;
    let high = 0;
    for (let i = 1; i < hum.length; i++) {
      top = Math.max(top, Math.abs(hum[i]!));
      jump = Math.max(jump, Math.abs(hum[i]! - hum[i - 1]!));
      power += hum[i]! ** 2;
      high += (hum[i]! - hum[i - 1]!) ** 2;
    }
    expect(Math.abs(hum[0]! - hum.at(-1)!)).toBeLessThanOrEqual(jump);
    // White noise scores 2 here.
    expect(high / power).toBeLessThan(0.25);
    expect(top).toBeGreaterThan(0);
  });

  test('a ball far outside the court stays between left and right', () => {
    for (const x of [-60, -9, 0, 9, 60]) expect(Math.abs(panOf(x))).toBeLessThanOrEqual(1);
    for (const y of [-60, 60]) {
      expect(nearness(y)).toBeGreaterThan(0);
      expect(nearness(y)).toBeLessThanOrEqual(1);
    }
    expect(powerOf(0)).toBe(0);
    expect(powerOf(99)).toBe(1);
  });

  test('the limiter leaves ordinary sounds alone and never goes over 1', () => {
    expect(knee(0.5)).toBe(0.5);
    let before = -1;
    for (let x = -3; x <= 3; x += 0.01) {
      expect(Math.abs(knee(x))).toBeLessThanOrEqual(1);
      expect(knee(x)).toBeGreaterThanOrEqual(before);
      before = knee(x);
    }
  });
});

describe('the score call', () => {
  const after = (points: string): string => callFor([...points].reduce<Score>((s, p) => addPoint(s, p === 'a' ? 0 : 1), newScore()));

  test('gives the server first', () => {
    expect(after('')).toBe('');
    expect(after('a')).toBe('Fifteen, love.');
    expect(after('b')).toBe('Love, fifteen.');
    expect(after('ab')).toBe('Fifteen all.');
    expect(after('ababab')).toBe('Golden point.');
    // The second game is served by the other pair.
    expect(after('aaaab')).toBe('Fifteen, love.');
  });

  test('counts games and sets', () => {
    expect(after('aaaa')).toBe('Game. One game to love.');
    expect(after('aaaabbbb')).toBe('Game. One game all.');
    expect(after('a'.repeat(24))).toBe('Game and set. One set to love.');
    expect(after('a'.repeat(24) + 'b'.repeat(24))).toBe('Game and set. One set all. Super tiebreak.');
    expect(after('a'.repeat(48))).toBe('Game, set and match.');
  });
});

describe('the people who watch', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('a dive or a trick gets a shout, and only the end of a point gets applause', () => {
    const begun: number[] = [];
    const param = { value: 0, setTargetAtTime: () => {} };
    const node = (): object => {
      const n = { gain: param, frequency: param, Q: param, pan: param, playbackRate: param, buffer: null as { length: number } | null, connect: (to: unknown) => to, start: () => begun.push(n.buffer!.length) };
      return n;
    };
    vi.stubGlobal('document', { hidden: false });
    vi.stubGlobal('setTimeout', () => 0);
    vi.stubGlobal('window', { setInterval: () => 0 });
    vi.stubGlobal('AudioContext', class {
      state = 'running'; currentTime = 0; sampleRate = 8000; destination = {};
      createGain = node; createWaveShaper = node; createConvolver = node; createBiquadFilter = node; createStereoPanner = node; createBufferSource = node;
      createBuffer = (_: number, length: number) => ({ length, copyToChannel: () => {} });
    });
    wake();
    const [claps, shout] = [applause(1).length, chorus(true, 1).length];
    thrill();
    expect(begun).toEqual([shout]);
    crowd(true, 1);
    expect(begun).toEqual([shout, claps, shout]);
    crowd(false, 1);
    expect(begun).toEqual([shout, claps, shout, shout]);
  });
});
