/** Where I want a ball to go, from the list of shots on: with a director who only remembers what he is asked to show. */
import { expect, test, vi } from 'vitest';
import { LESSON_IDS } from '../src/match/lessons.ts';
import { dialsOn, powerOf, shotsAt, usualPower } from '../src/match/options.ts';
import { isSmash, punishes } from '../src/match/smash.ts';
import { NET } from '../src/sim/formation.ts';
import type { Weighed } from '../src/match/review.ts';
import { Session, newSave } from '../src/match/session.ts';
import type { Layers } from '../src/view/overlay.ts';
import type { Director, Events, Live, PlayOptions } from '../src/view/director.ts';
import { setupFor } from './helpers.ts';

// The match flow looks at the phone when it is loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
const { Play } = await import('../src/app/play.ts');
const { change, settings } = await import('../src/app/settings.ts');
const { lab } = await import('../src/app/lab.ts');
type Play = InstanceType<typeof Play>;

/** How often the match has been saved. */
let kept = 0;

/** Plays the points that matter, and calls `at` whenever I can hit the ball, and `runs` for every sixtieth of a second in between. */
function decisions(seed: number, at: (p: Play, on: Events, layers: () => Layers) => void, runs?: (p: Play, director: Director) => void, tells: (p: Play, on: Events) => void = (p) => p.confirm(), guided = false, level?: number): void {
  vi.useFakeTimers();
  let live: Live | null = null;
  let layers: Layers | null = null;
  const on: Events = {};
  const director = {
    on, untricked: false, me: 0, t: 0, target: null, marks: null, view: 'behind', approach: (_: unknown, least: number) => least,
    flows: false,
    // The picture takes a moment to go dark, and the clock runs on for that long.
    skip: (then: () => void) => {
      for (let i = 1; i <= 12; i++) live?.drive(director.t + i / 4);
      then();
    },
    roll: (_: unknown, o: PlayOptions) => { live = o.live ?? null; director.t = o.from ?? director.t; }, layers: (l: Layers | null) => { layers = l; }, wake: () => {}, setTags: () => {}, replay: () => {},
  } as unknown as Director;
  const s = new Session(newSave(setupFor(seed, level), 0));
  kept = 0;
  const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => { kept++; }, played: () => {}, done: () => {} }, null, null, guided);
  p.start();
  for (let n = 0; n < (runs ? 60000 : 3000) && !s.over; n++) {
    if (p.phase.value === 'shot') {
      at(p, director.on, () => layers!);
      if (p.phase.value === 'shot') p.confirm();
    } else if (p.phase.value === 'tell') tells(p, director.on);
    // The ball is already on its way while the screen still says what the point is worth.
    else if (['stakes', 'live'].includes(p.phase.value) && live && (s.moment().kind !== 'done' || (runs && director.t < s.film!.over!.at))) {
      const { due, tick, drive } = live as Live;
      if (runs && due > director.t + 1 / 60) {
        director.t = Math.max(director.t, s.since) + 1 / 60;
        drive(director.t);
        runs(p, director);
        continue;
      }
      director.t = due;
      if (tick(due)) director.on.freeze!();
    } else {
      director.on.over!();
      director.on.end!();
      vi.advanceTimersByTime(20000);
    }
  }
  p.stop();
  vi.useRealTimers();
}

test('a spot that I tap in the list goes with the shot, and with the same ball when I let it come on', () => {
  let picked = 0;
  let waited = 0;
  let fresh = 0;
  let mine: string | null = null;
  for (const seed of [1, 2, 3]) {
    decisions(seed, (p, on, layers) => {
      const d = p.decision.value!;
      if (d.picked) {
        mine = null;
        return;
      }
      const ball = `${p.score.value.played} ${p.session.rally!.shots}`;
      if (mine === ball) {
        waited++;
        expect(layers().wish).toEqual({ x: 2, y: 5 });
      } else {
        fresh++;
        expect(layers().wish).toBeNull();
        on.drag!(2, 5, true);
        expect(layers().wish).toEqual({ x: 2, y: 5 });
        const [when] = d.later;
        if (when) {
          mine = ball;
          p.letGo(when);
          return;
        }
      }
      mine = null;
      for (const { shots } of d.ways) {
        p.pickShot(shots[0]!);
        picked++;
        expect(p.decision.value!.choice).toMatchObject({ tx: 2, ty: 5 });
        p.unpick();
      }
    });
  }
  expect(fresh).toBeGreaterThan(10);
  expect(waited).toBeGreaterThan(3);
  expect(picked).toBeGreaterThan(10);
});

test('a finger that the browser takes away leaves no spot behind', () => {
  let n = 0;
  decisions(4, (p, on, layers) => {
    if (p.decision.value!.picked) return;
    n++;
    const { choice } = p.decision.value!;
    on.drag!(-3, 3, false);
    on.undrag!();
    expect(layers().wish).toBeNull();
    expect(p.decision.value!.choice).toMatchObject({ tx: choice.tx, ty: choice.ty });
  });
  expect(n).toBeGreaterThan(3);
});

test('a swipe tells where we go and shows it for a moment, and nothing while time stands still', () => {
  const n = { swiped: 0, shown: 0, deaf: 0 };
  for (const seed of [5, 6, 7]) {
    let since = -9;
    decisions(seed, (p, on) => {
      n.deaf++;
      const { value } = p.said;
      expect(on.swipe!('swap')).toBe(false);
      expect(p.said.value).toBe(value);
    }, (p, d) => {
      const s = p.session;
      const { going } = d.marks!;
      if (going) {
        n.shown++;
        expect(d.t - s.going(d.t)!.since).toBeLessThan(1.2);
      }
      if (d.t > since && d.t < since + 1.5) return;
      since = d.t;
      const what = (['up', 'swap', 'back'] as const)[n.swiped % 3]!;
      const before = kept;
      const heard = d.on.swipe!(what);
      if (!heard) return;
      n.swiped++;
      // So that it is still there when the game is closed now.
      expect(kept).toBe(before + 1);
      expect(p.said.value!.what).toBe(what);
      const { line, crossed, waits } = s.agreed;
      const sides = waits ? ['swap'] : crossed ? ['swapped'] : [];
      expect(p.holds.value).toEqual([...(line === null ? [] : [line === NET ? 'up' : 'back']), ...sides]);
    });
  }
  expect(n.swiped).toBeGreaterThan(20);
  expect(n.shown).toBeGreaterThan(200);
  expect(n.deaf).toBeGreaterThan(20);
});

test('the big word for a swipe is there once, and not again when time goes on after my shot', () => {
  let shots = 0;
  let ball = -1;
  let hit = false;
  decisions(6, () => { hit = true; }, (p, d) => {
    if (hit) {
      shots++;
      expect(p.said.value).toBeNull();
    }
    hit = false;
    if (ball === p.session.since || d.t < p.session.since + 0.2) return;
    ball = p.session.since;
    if (d.on.swipe!('swap')) expect(p.said.value!.what).toBe('swap');
  });
  expect(shots).toBeGreaterThan(10);
});

test('a swipe while everybody walks to their places is a plan for the point', () => {
  let planned = 0;
  let point = -1;
  decisions(7, () => {}, (p) => {
    const { number } = p.session.save.open!;
    if (point === number) {
      if (p.session.rally!.shots > 1) expect(p.holds.value).toEqual(['up']);
      return;
    }
    point = number;
    p.phase.value = 'stakes';
    expect(p.holds.value).toEqual([]);
    expect(p.session.film!.strokes.length).toBeLessThan(2);
    expect((p as unknown as { director: Director }).director.on.swipe!('up')).toBe(true);
    planned++;
  });
  expect(planned).toBeGreaterThan(5);
});

test('whoever swipes at the lesson about it has done it, and time goes on', () => {
  let told = 0;
  change({ seen: settings.value.seen.filter((x) => x !== 'swipe') });
  decisions(8, () => {}, () => {}, (p, on) => {
    told++;
    expect(p.hint.value!.title).toBe('Swipe to move');
    expect(on.swipe!('up')).toBe(true);
    expect(p.phase.value).toBe('live');
    expect(p.said.value!.what).toBe('up');
    expect(p.holds.value).toEqual(['up']);
    expect(settings.value.seen).toContain('swipe');
  });
  expect(told).toBe(1);
});

test('letting the ball come on works, also when there is suddenly only one way left for somebody new', () => {
  let waited = 0;
  for (let seed = 1; seed <= 8; seed++) {
    change({ seen: ['aim', 'later', 'power'] });
    decisions(seed, (p) => {
      const { later } = p.decision.value!;
      if (!later.length) return;
      waited++;
      // From now on time only stands still for the easiest way.
      change({ seen: ['aim', 'later'] });
      p.letGo(later.at(-1)!);
      expect(p.phase.value).toBe('live');
      expect(p.session.moment().kind).toBe('run');
      change({ seen: ['aim', 'later', 'power'] });
    }, () => {}, undefined, true);
  }
  change({ seen: [] });
  expect(waited).toBeGreaterThan(10);
});

test('the lesson about spin waits for a shot that has slice, so it never comes up at a smash', () => {
  let smashed = 0;
  let told = 0;
  const title = (p: Play): string | undefined => p.hint.peek()?.title;
  const all = LESSON_IDS.filter((id) => id !== 'spin');
  change({ seen: all });
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    decisions(seed, (p) => {
      const d = p.decision.value!;
      if (d.picked || settings.value.seen.includes('spin')) return;
      const shots = shotsAt(d.ways);
      const other = shots.find((x) => ['bandeja', 'volley', 'ground'].includes(x));
      // The lesson comes with what stands ready, and waits until I have picked something.
      if (!shots.includes('smash') || !other || p.hint.value || d.choice.shot === 'smash' || !dialsOn(d.choice.shot)) return;
      p.pickShot('smash');
      expect(title(p)).not.toBe('Spin');
      p.setSpin(0.5);
      expect(title(p)).not.toBe('Spin');
      smashed++;
      if (smashed % 2) return;
      // Back to the list, and another one: there it is.
      p.unpick();
      p.pickShot(other);
      expect(title(p)).toBe('Spin');
      told++;
    });
    change({ seen: all });
  }
  change({ seen: [] });
  expect(smashed).toBeGreaterThan(5);
  expect(told).toBeGreaterThan(1);
});

test('a smash that can win the point stands ready hard, also after a look at another shot, and that one keeps its own power', () => {
  const n = { first: 0, tapped: 0 };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    decisions(seed, (p) => {
      const d = p.decision.value!;
      const way = d.ways.find((w) => w.shots.includes('smash'));
      const r = p.session.rally!;
      const hard = way && !d.picked ? punishes(r, way.kind) : null;
      if (!hard) return;
      const ready = { shot: hard.shot, power: hard.power, tx: hard.tx, ty: hard.ty };
      if (isSmash(d.choice.shot)) {
        n.first++;
        expect(d.choice).toMatchObject(ready);
        expect(p.power.value).toBe(hard.power);
      }
      n.tapped++;
      for (const other of way!.shots.filter((s) => s !== 'smash').slice(0, 2)) {
        p.pickShot('smash');
        expect(p.decision.value!.choice).toMatchObject(ready);
        expect(p.power.value).toBe(hard.power);
        p.unpick();
        p.pickShot(other);
        expect(powerOf(p.decision.value!.choice)).toBe(usualPower(r, other));
        expect(p.power.value).toBe(usualPower(r, other));
        p.unpick();
      }
    }, undefined, undefined, false, 0);
  }
  expect(n.first).toBeGreaterThan(3);
  expect(n.tapped).toBeGreaterThan(15);
});

test('the coach still owes me a hint when I play on before it is there', async () => {
  let answer: (a: Weighed | null) => void = () => {};
  const asked = vi.spyOn(lab, 'advise').mockImplementation(() => new Promise((done) => { answer = done; }));
  let play: Play | null = null;
  let thinking: Promise<void> | null = null;
  decisions(1, (p) => {
    if (play) return;
    play = p;
    thinking = p.askCoach();
    expect(p.coach.value).toBe('asking');
    answer({} as Weighed);
  });
  await thinking;
  expect(asked).toHaveBeenCalledTimes(1);
  expect(play!.coach.value).toBe('ready');
  expect(play!.session.save.hintUsed).toBe(false);
  asked.mockRestore();
});
