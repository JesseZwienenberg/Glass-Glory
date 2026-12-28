import { expect, test, vi } from 'vitest';
import { bodyIn } from '../src/app/career.ts';
import { castFor, setDirector } from '../src/app/state.ts';
import { botLineUp } from '../src/career/bot.ts';
import { matchDayOf } from '../src/career/day.ts';
import { applyEffects } from '../src/career/effects.ts';
import { buy, personalise } from '../src/career/rackets.ts';
import { mySeat, prepareMatch } from '../src/team/day.ts';
import type { Director } from '../src/view/director.ts';
import type { Look } from '../src/view/figure.ts';
import { start } from './career/helpers.ts';
import './on-disk.ts';

const heard = vi.hoisted(() => {
  // The settings ask the browser for this as soon as they are read.
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
  return { kinds: [] as readonly string[] };
});
vi.mock('../src/audio/sound.ts', () => ({ setRackets: (kinds: readonly string[]) => { heard.kinds = kinds; } }));

test('the racket in my bag is the one you see and hear on court', () => {
  let seen: readonly Look[] = [];
  setDirector({ on: {}, evening: () => {}, cast: (looks: readonly Look[]) => { seen = looks; } } as unknown as Director);
  for (const [model, kind] of [['brick', 'power'], ['faithful', 'control'], ['bread', 'allround']] as const) {
    let c = buy(applyEffects(start(), [{ kind: 'vouchers', by: 100 }]), model);
    c = { ...personalise(c, model, { paint: '#59e0ff' }), phase: 'matchDay' };
    const day = matchDayOf(c);
    const lineUp = botLineUp(day);
    const { match, seat } = mySeat(day, lineUp);
    const { setup } = prepareMatch(day, lineUp, match);
    castFor(setup, seat, bodyIn(c, setup.pairs.flatMap((p) => p.players)[seat]));
    expect(heard.kinds[seat]).toBe(kind);
    expect(seen[seat]).toMatchObject({ shape: kind, racketFace: '#59e0ff' });
    expect(heard.kinds).toEqual(seen.map((x) => x.shape));
  }
});
