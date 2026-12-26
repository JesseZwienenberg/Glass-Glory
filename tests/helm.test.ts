import { describe, expect, test } from 'vitest';
import { Helm, WALK, wayOut } from '../src/match/helm.ts';

const at = (x: number, y: number, vx = 0, vy = 0) => ({ x, y, vx, vy });

describe('my finger', () => {
  test('sends me as far as my half goes in that direction', () => {
    const [x, y] = wayOut(0, at(0, -5), 0, 1);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(-0.9);
    const [a, b] = wayOut(0, at(1, -5), Math.SQRT1_2, Math.SQRT1_2);
    expect(a).toBeCloseTo(4.4);
    expect(b).toBeCloseTo(-1.6);
    // The other pair has the other half.
    expect(wayOut(2, at(0, 5), 0, -1)[1]).toBeCloseTo(0.9);
  });

  test('lets me run along a wall instead of stopping at it', () => {
    const [x, y] = wayOut(0, at(4.4, -5), 0.8, -0.6);
    expect(x).toBeCloseTo(4.4);
    expect(y).toBeCloseTo(-9.4);
    // Straight into the corner there is nowhere left to go.
    expect(wayOut(0, at(4.4, -9.4), 0.8, -0.6)).toEqual([4.4, -9.4]);
  });

  test('says nothing new as long as nothing changes', () => {
    const helm = new Helm(0);
    expect(helm.next(1, 0.5, at(0, -5))).toBeNull();
    helm.set({ kind: 'push', x: 1, y: 0 });
    let told = 0;
    for (let i = 0; i < 60; i++) if (helm.next(1 + i / 60, 0.5, at(i / 20, -5))) told++;
    expect(told).toBe(1);
  });

  test('that is lifted leaves me where I am, and the next ball lets me go', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 1, y: 0 });
    helm.next(1, 0.5, at(0, -5));
    helm.set({ kind: 'off' });
    const [x, y] = helm.next(1.2, 0.5, at(0.5, -5, 4, 0))!;
    expect(x).toBeGreaterThan(0.5);
    expect(x).toBeLessThan(1.5);
    expect(y).toBe(-5);
    expect(helm.next(1.4, 0.5, at(0.9, -5))).toBeNull();
    expect(helm.next(2, 1.9, at(0.9, -5))).toBeNull();
    expect(helm.wish).toBeNull();
  });

  test('that is lifted while the ball comes to me sends me to the ball', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 1, y: 0 });
    helm.next(1, 0.5, at(0, -5), [-2, -7]);
    helm.set({ kind: 'off' });
    expect(helm.next(1.2, 0.5, at(0.5, -5, 4, 0), [-2, -7])).toEqual([-2, -7, 1]);
  });

  test('that is still there goes on steering during the next ball', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    helm.next(1, 0.5, at(0, -5));
    expect(helm.next(2, 1.9, at(0, -3))).not.toBeNull();
  });

  test('sends me to a place with a tap, until the next ball', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'to', x: 2, y: -12 });
    expect(helm.next(1, 0.5, at(0, -5))).toEqual([2, -9.4, 1]);
    expect(helm.goal).toMatchObject({ x: 2, y: -9.4 });
    helm.set({ kind: 'to', x: -1, y: -4 });
    expect(helm.next(1.1, 0.5, at(0, -5))).toEqual([-1, -4, 1]);
    expect(helm.next(2, 1.9, at(0, -5))).toBeNull();
    expect(helm.goal).toBeNull();
  });

  test('that only touches nothing changes nothing', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'off' });
    expect(helm.next(1, 0.5, at(0, -5))).toBeNull();
  });

  test('that pushes a stick a little is for a small step', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 1, y: 0, pace: 0.4 });
    expect(helm.next(1, 0.5, at(0, -5))![2]).toBe(0.4);
    helm.set({ kind: 'push', x: 1, y: 0, pace: 0.4 });
    expect(helm.next(1.1, 0.5, at(0.2, -5))).toBeNull();
    helm.set({ kind: 'push', x: 1, y: 0, pace: 1 });
    expect(helm.next(1.2, 0.5, at(0.4, -5))![2]).toBe(1);
  });

  test('that leaves the stick alone lets me walk where I belong, once for every ball', () => {
    const helm = new Helm(0);
    let asked = 0;
    const home = (): [number, number] => [++asked, -7];
    expect(helm.stroll(1, 0.5, at(0, -5), home)).toEqual([1, -7, WALK]);
    expect(helm.stroll(1.1, 0.5, at(0, -5), home)).toBeNull();
    helm.set({ kind: 'push', x: 0, y: 1 });
    expect(helm.stroll(1.2, 0.5, at(0, -5), home)![2]).toBe(1);
    helm.set({ kind: 'stay' });
    expect(helm.stroll(1.3, 0.5, at(0, -4), home)).toEqual([0, -4, 1]);
    // Let go, and I walk on. A new ball is a new place.
    helm.set({ kind: 'off' });
    expect(helm.stroll(1.4, 0.5, at(0, -4), home)).toEqual([2, -7, WALK]);
    expect(helm.stroll(1.5, 0.5, at(0, -4), home)).toBeNull();
    expect(helm.stroll(2, 1.9, at(0, -4), home)).toEqual([3, -7, WALK]);
    expect(asked).toBe(3);
  });
});
