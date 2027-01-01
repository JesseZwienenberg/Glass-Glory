/** The Spanish umpire and the commentator: what they say, that it was recorded, and that they let each other finish. */
import { statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CLIPS } from '../src/audio/voices/clips.ts';
import { COMMENTATOR, Commentator } from '../src/match/commentary.ts';
import { UMPIRE, marcador } from '../src/match/marcador.ts';
import { addPoint, newScore, type Format, type Score } from '../src/sim/score.ts';
import { teamOf } from '../src/sim/court.ts';
import type { Film } from '../src/match/film.ts';
import { worthOf } from '../src/match/worth.ts';
import { films } from './helpers.ts';

const after = (points: string, format?: Format): string => marcador([...points].reduce<Score>((s, p) => addPoint(s, p === 'a' ? 0 : 1), newScore(undefined, format))).join(' ');
const SETS = 'a'.repeat(24) + 'b'.repeat(24);

describe('the score in Spanish', () => {
  test('gives the server first', () => {
    expect(after('')).toBe('');
    expect(after('a')).toBe('Quince, cero.');
    expect(after('b')).toBe('Cero, quince.');
    expect(after('ab')).toBe('Quince iguales.');
    expect(after('ababab')).toBe('Punto de oro.');
    // The second game is served by the other pair.
    expect(after('aaaab')).toBe('Quince, cero.');
  });

  test('counts games and sets', () => {
    expect(after('aaaa')).toBe('Juego. Un juego a cero.');
    expect(after('aaaabbbb')).toBe('Juego. Uno iguales.');
    expect(after('a'.repeat(24))).toBe('Juego y set. Un set a cero.');
    expect(after(SETS)).toBe('Juego y set. Un set iguales. Súper tie-break.');
    expect(after('a'.repeat(48))).toBe('Juego, set y partido.');
    expect(after(`${SETS}ab`)).toBe('Uno iguales.');
    expect(after(`${SETS}aaa`)).toMatch(/^(Cero, tres|Tres, cero)\.$/);
  });

  test('follows the scoring that was chosen', () => {
    const star: Format = { deuce: 'star', third: 'set' };
    const calls = [...'ababababab'].map((_, i, all) => after(all.slice(0, i + 1).join(''), star)).slice(5);
    expect(calls).toEqual(['Iguales.', 'Ventaja al saque.', 'Iguales.', 'Ventaja al saque.', 'Star point.']);
    expect(after('abababb', star)).toBe('Ventaja al resto.');
    expect(after('ababababab', { ...star, deuce: 'advantage' })).toBe('Iguales.');
    expect(after(SETS, star)).toBe('Juego y set. Un set iguales. Tercer set.');
  });

  test.each<Format>([{ deuce: 'golden', third: 'super' }, { deuce: 'star', third: 'set' }, { deuce: 'advantage', third: 'super' }])('every call of a match was recorded: $deuce, $third', (format) => {
    let calls = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = newScore(undefined, format);
      let x = seed;
      while (s.winner === null) {
        x = (x * 48271) % 2147483647;
        addPoint(s, x % 2 ? 0 : 1);
        for (const part of marcador(s)) expect(CLIPS.umpire, part).toHaveProperty([part]);
        calls++;
      }
    }
    expect(calls).toBeGreaterThan(20000);
  });
});

describe('the recordings', () => {
  test.each([['umpire', UMPIRE], ['commentator', COMMENTATOR]] as const)('the %s has all lines, one behind the other', (who, lines) => {
    expect(new Set(Object.keys(CLIPS[who]))).toEqual(new Set(lines));
    let end = 0;
    for (const [from, long] of Object.values(CLIPS[who]).sort((a, b) => a[0] - b[0])) {
      expect(from).toBeGreaterThan(end + 0.1);
      expect(long).toBeGreaterThan(0.2);
      expect(long).toBeLessThan(4);
      end = from + long;
    }
    // 48 kilobits for every second: the file really is that long.
    expect(statSync(`src/audio/voices/${who}.mp3`).size / 6000).toBeGreaterThan(end);
  });
});

describe('the commentator', () => {
  test('finds words for every end, keeps quiet most of the time, and does not repeat himself', () => {
    let x = 7;
    const c = new Commentator(() => (x = (x * 48271) % 2147483647) / 2147483647);
    let [points, strokes, words] = [0, 0, 0];
    let last = '';
    const known = new Set(COMMENTATOR);
    for (const film of films(3)) {
      let spoke = -Infinity;
      for (const s of film.strokes) {
        strokes++;
        const word = c.hit(s);
        if (!word) continue;
        words++;
        expect(known).toContain(word);
        expect(s.at - spoke).toBeGreaterThan(2.5);
        spoke = s.at;
      }
      const end = c.end(film);
      expect(known).toContain(end);
      expect(end).not.toBe(last);
      last = end;
      if (++points === 250) break;
    }
    expect(words / strokes).toBeGreaterThan(0.05);
    expect(words / strokes).toBeLessThan(0.3);
  });
});

describe('what commentators say all the time', () => {
  const said = new Map<string, Film[]>();
  const c = new Commentator();
  let n = 0;
  for (const film of films(0)) {
    const line = c.end(film);
    said.set(line, [...(said.get(line) ?? []), film]);
    if (++n === 400) break;
  }

  test('¡Se marcha! is for a ball that goes out, and for nothing else', () => {
    expect(said.get('¡Se marcha!')!.length).toBeGreaterThan(5);
    for (const film of said.get('¡Se marcha!')!) expect(film.over!.reason).toBe('out');
  });

  test('¡Qué puntazo! is for a point with something in it, and never for a mistake', () => {
    expect(said.get('¡Qué puntazo!')!.length).toBeGreaterThan(5);
    for (const film of said.get('¡Qué puntazo!')!) {
      expect(worthOf(film, true).rally).toBeGreaterThan(4);
      expect(film.over!.winner).toBe(teamOf(film.strokes.at(-1)!.hitter));
    }
  });

  test('¡Sin piedad! is for a smash at full speed that nobody gets', () => {
    expect(said.get('¡Sin piedad!')!.length).toBeGreaterThan(3);
    for (const film of said.get('¡Sin piedad!')!) {
      const s = film.strokes.at(-1)!;
      expect(['smash', 'kick']).toContain(s.shot);
      expect(s.speed * 3.6).toBeGreaterThan(119);
      expect(film.over!.winner).toBe(teamOf(s.hitter));
    }
  });
});

test('a chiquita only gets a word once it has won that pair the net', () => {
  const c = new Commentator(() => 0);
  let [chiquitas, words, points] = [0, 0, 0];
  for (const film of films(3)) {
    film.strokes.forEach((s, i) => {
      if (s.shot === 'chiquita') chiquitas++;
      if (!/chiquita/i.test(c.hit(s) ?? '')) return;
      words++;
      const team = teamOf(s.hitter);
      const farthest = (at: typeof s, t: number): number => Math.max(...at.before.filter((_, seat) => teamOf(seat) === t).map((b) => Math.abs(b.y)));
      const it = film.strokes[i - 2]!;
      expect(it.shot).toBe('chiquita');
      expect(teamOf(it.hitter)).toBe(team);
      expect(farthest(it, team)).toBeGreaterThanOrEqual(4.5);
      expect(farthest(s, team)).toBeLessThan(4.5);
      expect(farthest(s, 1 - team)).toBeGreaterThanOrEqual(4.5);
    });
    // One in 120 points at level 3 has such a word (one in 70 until `Rules.Gains`).
    if (++points === 1200) break;
  }
  expect(words).toBeGreaterThan(3);
  expect(words).toBeLessThan(chiquitas / 5);
});

describe('who speaks when', () => {
  let said: [number, number][];
  let talk: typeof import('../src/audio/talk.ts');
  const node = (): object => ({ connect: () => {}, disconnect: () => {}, gain: { value: 0, setTargetAtTime: () => { said.push([-1, -1]); } } });

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    said = [];
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }));
    vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => ({}); });
    const ctx = { currentTime: 0, createGain: node, createBufferSource: () => ({ connect: () => {}, start: (_: number, from: number, long: number) => said.push([from, long]) }) };
    vi.doMock('../src/audio/sound.ts', () => ({ booth: () => ({ ctx, umpire: {}, commentator: {} }) }));
    talk = await import('../src/audio/talk.ts');
    talk.invite('umpire');
    talk.invite('commentator');
    await vi.advanceTimersByTimeAsync(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('../src/audio/sound.ts');
  });
  const clip = (who: 'umpire' | 'commentator', line: string) => CLIPS[who][line]!;

  test('the umpire waits for the commentator, and says all parts of a call', () => {
    talk.exclaim('¡Punto!');
    talk.call(['Juego.', 'Dos iguales.']);
    expect(said).toEqual([clip('commentator', '¡Punto!')]);
    vi.advanceTimersByTime(clip('commentator', '¡Punto!')[1] * 1000 + 200);
    expect(said.slice(1)).toEqual([clip('umpire', 'Juego.'), clip('umpire', 'Dos iguales.')]);
  });

  test('what is said before the recordings are there comes as soon as they are, unless the point has started', async () => {
    vi.resetModules();
    const early = await import('../src/audio/talk.ts');
    early.invite('commentator');
    early.comment('¡Punto!');
    early.onward();
    early.comment('¡Bola de set!');
    expect(said).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(said).toEqual([clip('commentator', '¡Bola de set!')]);
  });

  test('a word about the rally never comes late, and the end of a point cuts it off', () => {
    talk.call(['Juego.']);
    talk.remark('¡Dejada!');
    vi.advanceTimersByTime(9000);
    expect(said).toHaveLength(1);
    talk.remark('¡Dejada!');
    talk.exclaim('¡Punto!');
    expect(said.slice(1)).toEqual([clip('commentator', '¡Dejada!'), [-1, -1], clip('commentator', '¡Punto!')]);
  });

  test('a score that is not on the board any more is not called', () => {
    let board = 1;
    talk.exclaim('¡Punto!');
    talk.call(['Juego.'], () => board === 1);
    talk.call(['Quince, cero.'], () => board === 2);
    board = 2;
    vi.advanceTimersByTime(9000);
    expect(said).toEqual([clip('commentator', '¡Punto!'), clip('umpire', 'Quince, cero.')]);
  });

  test('what had to wait until the next point is not said any more', () => {
    talk.exclaim('¡Punto!');
    talk.call(['Juego.']);
    talk.onward();
    vi.advanceTimersByTime(9000);
    expect(said).toHaveLength(1);
    // And a line that nobody recorded doesn't keep the rest waiting.
    talk.call(['Treinta y uno.']);
    talk.call(['Juego.']);
    expect(said).toHaveLength(2);
  });
});
