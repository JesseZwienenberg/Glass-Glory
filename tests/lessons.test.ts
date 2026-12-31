import { expect, test } from 'vitest';
import { HELP, shotLine } from '../src/content/help.ts';
import { newCareer } from '../src/career/create.ts';
import { careerTrial, finishTrial, trialMate } from '../src/career/trial.ts';
import { ELSEWHERE, LESSONS, STOPS, lessonFor } from '../src/match/lessons.ts';
import { plainChoice, waysOf } from '../src/match/options.ts';
import { startChoice } from '../src/match/read.ts';
import { Session, newSave } from '../src/match/session.ts';
import { renew } from '../src/save/file.ts';
import { Kind } from '../src/sim/contact.ts';
import { SHOT_SPECS } from '../src/sim/shots.ts';
import type { Shot, Side, Style } from '../src/sim/types.ts';

const styles: Style[] = ['counterpuncher', 'wall', 'netHunter', 'lobber', 'bomber', 'magician', 'exTennis', 'allRounder'];
const career = (seed: number) => newCareer(seed, { name: 'Robin', side: (seed % 2 ? 'left' : 'right') as Side, style: styles[seed % 8]! });

/** Plays the trial with what the screen starts with (somebody new gets a ball that is too easy for them, until they have been told), and notes at which decision every lesson came. */
function evening(seed: number): { s: Session; told: string[] } {
  const { made, seat } = careerTrial(career(seed));
  const s = new Session(newSave(made.setup, seat, made.state));
  const told: string[] = [];
  s.simple = true;
  for (;;) {
    s.skip();
    if (s.over) return { s, told };
    s.begin();
    for (let m = s.moment(); m.kind !== 'done'; m = s.moment()) {
      if (m.kind === 'run') {
        s.run();
        continue;
      }
      const rally = s.rally!;
      const [now, ...later] = rally.contacts[Kind.Serve]!.ok ? [] : s.chances();
      const ways = now?.ways ?? waysOf(rally);
      const choice = (told.includes('danger') ? startChoice : plainChoice)(rally, ways.map((w) => w.contact));
      const l = lessonFor({ rally, ways, choice, later: later.length > 0, quiz: false }, told);
      if (l) told.push(l.id);
      s.simple = !told.includes('power');
      s.play(choice);
    }
    s.finish();
  }
}

const evenings = Array.from({ length: 80 }, (_, i) => evening(i + 1));

test('the trial starts with my own serve, and is one tiebreak to ten', () => {
  for (const { s } of evenings) {
    expect(s.save.keys[0]!.number).toBe(0);
    expect(s.save.keys[0]!.steps[0]!.hitter).toBe(s.me);
    expect(s.score.sets).toHaveLength(1);
    expect(Math.max(...s.score.sets[0]!)).toBeGreaterThanOrEqual(10);
  }
});

test('the first lessons always come first, whatever the engine does with the rally', () => {
  const first = evenings.map(({ told }) => told.filter((id) => id !== 'danger'));
  for (const ids of first) expect(ids.slice(0, 3)).toEqual(['serve', 'aim', 'shot']);
  // A ball that is tapped out has no power to choose: one in 80 evenings has one right there, and hears about the partner before it.
  for (const ids of first) expect(ids.slice(0, 5)).toContain('power');
  expect(first.filter((ids) => ids[3] === 'power').length).toBeGreaterThan(75);
});

test('almost everything is told in one evening, and it is winnable without knowing anything', () => {
  // Over 320 evenings the rarest one, the lob, is told in two out of three.
  for (const id of ['danger', 'later', 'mate', 'lob', 'open', 'them']) expect(evenings.filter((e) => e.told.includes(id)).length, id).toBeGreaterThan(44);
  expect(evenings.filter((e) => e.s.score.winner === 0).length).toBeGreaterThan(44);
});

test('a career with a running trial survives saving, and forgets it afterwards', () => {
  const c = career(3);
  const { made, seat } = careerTrial(c);
  const s = new Session(newSave(made.setup, seat, made.state));
  s.skip();
  s.begin();
  const entry = { version: 1, at: 1, data: JSON.parse(JSON.stringify({ ...c, trial: { live: s.save } })) };
  const now = renew('career-1', entry);
  if (typeof now === 'string') throw new Error(now);
  expect(now.data).toEqual(entry.data);
  const { career: after, line } = finishTrial({ ...c, trial: { live: s.save } }, null);
  expect(after).toEqual(c);
  expect(line).toContain(trialMate(c).player.name.split(' ')[0]);
});

test('a lesson fits on the screen, and help stays short', () => {
  expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  for (const l of LESSONS) expect(Math.max(l.text.length, l.tried?.length ?? 0), l.id).toBeLessThan(100);
  // Time stands still for these, and nothing else is on the screen.
  for (const { text } of Object.values(STOPS)) expect(text.length, text).toBeLessThan(125);
  for (const text of Object.values(ELSEWHERE)) expect(text.length, text).toBeLessThan(100);
  for (const s of Object.keys(SHOT_SPECS) as Shot[]) expect(shotLine(s).length, s).toBeLessThan(100);
  for (const [topic, h] of Object.entries(HELP)) for (const e of h.entries) expect(e.text.length, `${topic}, ${e.name}`).toBeLessThan(170);
});
