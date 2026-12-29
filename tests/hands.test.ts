import { describe, expect, test } from 'vitest';
import { holdOn, presses } from '../src/app/taps.ts';
import { Hands } from '../src/view/hands.ts';

/** A picture with fingers on it, and what they did to the camera. */
function picture() {
  const el = Object.assign(new EventTarget(), { setPointerCapture: () => {} });
  const did = { takes: 0, leaves: 0, x: 0, y: 0, zoom: 1 };
  const hands = new Hands({
    watching: () => true,
    takes: () => { did.takes++; },
    turn: (dx, dy) => { did.x += dx; did.y += dy; },
    zoom: (k) => { did.zoom *= k; },
    leaves: () => { did.leaves++; },
  });
  hands.on(el as unknown as HTMLElement);
  const tell = (name: string, id: number, x: number, y = 0): void => {
    el.dispatchEvent(Object.assign(new Event(name), { pointerId: id, clientX: x, clientY: y, isPrimary: id === 0 }));
  };
  return { hands, did, down: tell.bind(null, 'pointerdown'), move: tell.bind(null, 'pointermove'), up: tell.bind(null, 'pointerup') };
}

describe('fingers on a replay', () => {
  test('one that hardly moves is a tap, and one that moves turns the camera and is none', () => {
    const p = picture();
    p.down(0, 100);
    p.move(0, 105);
    expect([p.hands.dragged, p.hands.busy, p.did.takes]).toEqual([false, false, 0]);
    p.up(0, 105);
    expect(p.hands.dragged).toBe(false);
    p.down(0, 100);
    p.move(0, 120);
    p.move(0, 150);
    expect([p.did.x, p.did.takes, p.hands.busy]).toEqual([50, 1, true]);
    p.up(0, 150);
    // The click that a browser makes of it comes right after.
    expect([p.hands.dragged, p.hands.busy, p.did.leaves]).toEqual([true, false, 1]);
  });

  test('a pinch is never a tap, whichever finger moves and whichever leaves first', () => {
    for (const [first, second] of [[0, 1], [1, 0]] as const) for (const far of [0, 5, 18, 60]) {
      const p = picture();
      p.down(0, 100);
      p.down(1, 200);
      if (far) p.move(1, 200 + far);
      if (far) expect(p.did.zoom).toBeCloseTo((100 + far) / 100);
      // The click for a finger that leaves while the other one is there comes before we hear that it has left.
      expect(p.hands.dragged).toBe(true);
      p.up(first, 0);
      expect(p.hands.dragged).toBe(true);
      p.up(second, 0);
      expect([p.hands.dragged, p.hands.busy]).toEqual([true, false]);
    }
  });

  test('a finger that only rests there asks for nothing', () => {
    const p = picture();
    p.down(0, 100);
    expect(p.hands.busy).toBe(false);
    p.move(0, 130);
    expect(p.hands.busy).toBe(true);
    p.hands.clear();
    expect(p.hands.busy).toBe(false);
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
