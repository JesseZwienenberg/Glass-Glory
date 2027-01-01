import { describe, expect, test } from 'vitest';
import { BackPile, LAYER } from '../src/app/back.ts';

/** A browser with nothing but a history. `press` is the back button of the phone. */
function phone(start = 0) {
  let at = start;
  let left = false;
  const pile = new BackPile({ add: (n) => { at += n; }, drop: (n) => { at -= n; pile.arrived(at); } }, start);
  const said: string[] = [];
  return {
    pile, said,
    open: (name: string, layer: (typeof LAYER)[keyof typeof LAYER]) => {
      const off = pile.add(() => { said.push(name); off(); }, layer);
      pile.settle();
      return off;
    },
    press: () => {
      if (at === 0) left = true;
      else pile.arrived(--at);
      pile.settle();
    },
    at: () => at,
    left: () => left,
  };
}

describe('the back button of the phone', () => {
  test('leaves the topmost thing first, and the game last', () => {
    const p = phone();
    p.open('career', LAYER.screen);
    p.open('slip', LAYER.slip);
    p.press();
    p.press();
    expect(p.said).toEqual(['slip', 'career']);
    expect(p.left()).toBe(false);
    p.press();
    expect(p.left()).toBe(true);
  });

  test('goes by layer when things appear in one go, inner parts first', () => {
    const p = phone();
    p.open('page', LAYER.page);
    p.open('screen', LAYER.screen);
    p.press();
    expect(p.said).toEqual(['page']);
  });

  test('Escape on a computer leaves the same thing, but never the page', () => {
    const p = phone();
    const escape = () => { p.pile.leave(); p.pile.settle(); };
    p.open('career', LAYER.screen);
    p.open('slip', LAYER.slip);
    escape();
    expect(p.at()).toBe(1);
    escape();
    escape();
    expect(p.said).toEqual(['slip', 'career']);
    expect(p.at()).toBe(0);
    expect(p.left()).toBe(false);
  });

  test('what was closed by hand is not in the way any more', () => {
    const p = phone();
    p.open('career', LAYER.screen);
    const off = p.open('slip', LAYER.slip);
    expect(p.at()).toBe(2);
    off();
    p.pile.settle();
    expect(p.at()).toBe(1);
    expect(p.said).toEqual([]);
    p.press();
    expect(p.said).toEqual(['career']);
  });

  test('a page that was loaded again halfway starts at the bottom', () => {
    const p = phone(2);
    p.pile.settle();
    expect(p.at()).toBe(0);
    p.press();
    expect(p.left()).toBe(true);
  });
});
