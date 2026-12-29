import { describe, expect, test } from 'vitest';
import { holdOn, presses } from '../src/app/taps.ts';
import { Hands } from '../src/view/hands.ts';

/** A picture with fingers on it, and what they did to the camera. */
function picture() {
  const el = Object.assign(new EventTarget(), { setPointerCapture: () => {} });
  const did = { takes: 0, x: 0, y: 0, zoom: 1 };
  const hands = new Hands({
    watching: () => true,
    takes: () => { did.takes++; },
    turn: (dx, dy) => { did.x += dx; did.y += dy; },
    zoom: (k) => { did.zoom *= k; },
  });
  hands.on(el as unknown as HTMLElement);
  const tell = (name: string, id: number, x: number, y = 0): void => {
    el.dispatchEvent(Object.assign(new Event(name), { pointerId: id, clientX: x, clientY: y, isPrimary: id === 0 }));
  };
  return { hands, did, down: tell.bind(null, 'pointerdown'), move: tell.bind(null, 'pointermove'), up: tell.bind(null, 'pointerup') };
}

describe('fingers on a replay', () => {
  test('one that hardly moves asks for nothing, and one that moves turns the camera', () => {
    const p = picture();
    p.down(0, 100);
    p.move(0, 105);
    p.up(0, 105);
    expect([p.did.takes, p.did.x]).toEqual([0, 0]);
    p.down(0, 100);
    p.move(0, 120);
    p.move(0, 150);
    p.up(0, 150);
    expect([p.did.takes, p.did.x]).toEqual([1, 50]);
    // The next one has to move as well before it counts.
    p.down(0, 100);
    p.move(0, 106);
    expect([p.did.takes, p.did.x]).toEqual([1, 50]);
  });

  test('two of them bring it closer, whichever finger moves and whichever leaves first', () => {
    for (const [first, second] of [[0, 1], [1, 0]] as const) for (const far of [5, 18, 60]) {
      const p = picture();
      p.down(0, 100);
      p.down(1, 200);
      p.move(1, 200 + far);
      expect(p.did.zoom).toBeCloseTo((100 + far) / 100);
      p.up(first, 0);
      p.up(second, 0);
      expect(p.did.takes).toBe(1);
    }
  });

  test('what was on the screen before this replay has nothing to do with it', () => {
    const p = picture();
    p.down(0, 100);
    p.hands.clear();
    p.move(0, 200);
    expect([p.did.takes, p.did.x]).toEqual([0, 0]);
  });
});

test('a button is pressed by the thumb that comes for it, and not by the one that a pinch started with', () => {
  const finger = (at: number, x: number) => ({ on: null, x, y: 0, at, alone: false, held: false });
  // One thumb turns the camera, and the other one taps a button.
  const [turns, taps] = [finger(0, 0), finger(1000, 300)];
  holdOn([turns, taps], turns, 80, 0);
  expect(presses(taps, 303, 0, 1090)).toBe(true);
  // The thumb is on a button, and the other finger pinches.
  const [thumb, pinches] = [finger(0, 300), finger(60, 100)];
  holdOn([thumb, pinches], pinches, 60, 0);
  expect(presses(thumb, 302, 0, 500)).toBe(false);
  // A quick press while another finger comes down counts.
  expect(presses(thumb, 302, 0, 110)).toBe(true);
  // One that slips away from its button never presses it, and one that is alone gets its click from the browser.
  expect(presses(taps, 340, 0, 1090)).toBe(false);
  expect(presses({ ...taps, alone: true }, 300, 0, 1090)).toBe(false);
});
