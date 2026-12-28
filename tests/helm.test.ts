import { describe, expect, test } from 'vitest';
import { Helm, WALK, type Way, wayOut } from '../src/match/helm.ts';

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

  test('lets me run along a wall, as fast as I push that way', () => {
    const [x, y, share] = wayOut(0, at(4.4, -5), 0.8, -0.6);
    expect(x).toBeCloseTo(4.4);
    expect(y).toBeCloseTo(-9.4);
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.6);
    expect(wayOut(0, at(4.4, -5), 0.1, -0.99)[2]).toBeGreaterThan(0.95);
    // Away from it is a run like any other.
    expect(wayOut(0, at(4.4, -5), -0.8, -0.6)[2]).toBe(1);
    // Straight into the corner there is nowhere left to go.
    expect(wayOut(0, at(4.4, -9.4), 0.8, -0.6)).toEqual([4.4, -9.4, 0]);
  });

  test('keeps me where I am at the net when I push on', () => {
    for (const degrees of [-20, -10, 0, 3, 20]) {
      const helm = new Helm(0);
      const a = (degrees * Math.PI) / 180;
      helm.set({ kind: 'push', x: Math.sin(a), y: Math.cos(a) });
      const me = at(-2, -4, 0, 0);
      let told = 0;
      // A runner who does what they are told, with legs that need a moment to get going.
      let to = helm.next(1, 0.5, me)!;
      let there = NaN;
      for (let i = 1; i < 240; i++) {
        const [dx, dy] = [to[0] - me.x, to[1] - me.y];
        const far = Math.hypot(dx, dy);
        const speed = Math.min(4.5 * to[2], far * 8);
        me.vx += ((far > 0.01 ? (dx / far) * speed : 0) - me.vx) * 0.2;
        me.vy += ((far > 0.01 ? (dy / far) * speed : 0) - me.vy) * 0.2;
        me.x += me.vx / 60;
        me.y += me.vy / 60;
        const next = helm.next(1 + i / 60, 0.5, me);
        if (next) told++;
        to = next ?? to;
        if (me.y > -1 && Number.isNaN(there)) there = me.x;
      }
      expect(me.y).toBeCloseTo(-0.9, 0);
      expect(Math.abs(me.x - there)).toBeLessThan(0.4);
      expect(told).toBeLessThan(4);
    }
  });

  test('that points almost exactly along the net or the glass takes me along it at full speed', () => {
    for (const hair of [-0.03, -0.015, -0.001, 0, 0.001, 0.015, 0.03]) {
      const [x, , atNet] = wayOut(0, at(-2, -0.9), 1, hair);
      expect(x).toBeCloseTo(4.4);
      expect(atNet).toBeGreaterThan(0.95);
      const [, y, atGlass] = wayOut(0, at(4.4, -5), hair, -1);
      expect(y).toBeCloseTo(-9.4);
      expect(atGlass).toBeGreaterThan(0.95);
    }
  });

  test('that trembles between staying at the net and going along it stays', () => {
    const helm = new Helm(0);
    let told = 0;
    for (let i = 0; i < 60; i++) {
      const a = ((i % 2 ? 23 : 26) * Math.PI) / 180;
      helm.set({ kind: 'push', x: Math.sin(a), y: Math.cos(a) });
      if (helm.next(1 + i / 10, 0.5, at(-2, -0.9))) told++;
    }
    expect(told).toBeLessThan(3);
    helm.set({ kind: 'push', x: Math.SQRT1_2, y: Math.SQRT1_2 });
    expect(helm.next(8, 0.5, at(-2, -0.9))![0]).toBeCloseTo(4.4);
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
    const own = (): Way => [++asked, -7, WALK];
    expect(helm.stroll(1, 0.5, at(0, -5), own)).toEqual([1, -7, WALK]);
    expect(helm.stroll(1.1, 0.5, at(0, -5), own)).toBeNull();
    helm.set({ kind: 'push', x: 0, y: 1 });
    expect(helm.stroll(1.2, 0.5, at(0, -5), own)![2]).toBe(1);
    helm.set({ kind: 'stay' });
    expect(helm.stroll(1.3, 0.5, at(0, -4), own)).toEqual([0, -4, 1]);
    // Let go, and I walk on. A new ball is a new place.
    helm.set({ kind: 'off' });
    expect(helm.stroll(1.4, 0.5, at(0, -4), own)).toEqual([2, -7, WALK]);
    expect(helm.stroll(1.5, 0.5, at(0, -4), own)).toBeNull();
    expect(helm.stroll(2, 1.9, at(0, -4), own)).toEqual([3, -7, WALK]);
    expect(asked).toBe(3);
  });
});

describe('my finger, when the ball is mine', () => {
  // A volley to my right, and the same ball off the glass behind me.
  const volley = { x: 1, y: -3, ballX: 1.6, ballY: -2.6, comfort: 0.6 };
  const glass = { x: 0.8, y: -7.5, ballX: 1.4, ballY: -7.2, comfort: 0.6 };
  const own = (): Way => [volley.x, volley.y, 1];
  const fly = (helm: Helm, t: number, me = at(-1, -3)): Way | null => helm.stroll(t, 0.5, me, own, null, [volley, glass]);

  test('that goes on pushing what it pushed before their hit does not send me past it', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    helm.stroll(0.3, 0, at(-1, -4), own);
    expect(fly(helm, 0.51)).toEqual([1, -3, 1]);
    // A trembling thumb is still the same push, and before a quarter of a second nobody has seen anything.
    helm.set({ kind: 'push', x: 0.3, y: 0.95 });
    expect(fly(helm, 0.6)).toBeNull();
    helm.set({ kind: 'push', x: -0.2, y: 0.98 });
    for (let t = 0.7; t < 1.4; t += 0.05) expect(fly(helm, t)).toBeNull();
    expect(helm.fetches).toMatchObject({ x: 1, y: -3 });
  });

  test('that rests in the middle does not stop me either', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'stay' });
    expect(fly(helm, 0.51)).toEqual([1, -3, 1]);
  });

  test('that says something new counts again', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    fly(helm, 0.51);
    helm.set({ kind: 'push', x: -1, y: 0 });
    const [x, y] = fly(helm, 0.9)!;
    expect(x).toBeLessThan(-4);
    expect(y).toBeCloseTo(-3);
    expect(helm.fetches).toBeNull();
    // Let go, and I get it after all.
    helm.set({ kind: 'off' });
    expect(fly(helm, 1)).toEqual([1, -3, 1]);
  });

  test('that pushes more or less to a place where I can take it sends me exactly there', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    fly(helm, 0.51);
    // Back: that is the ball off the glass.
    helm.set({ kind: 'push', x: 0.1, y: -0.99 });
    expect(fly(helm, 0.9)).toEqual([0.8, -7.5, 1]);
    // There I wait, also with a thumb that goes on pushing or lets go.
    expect(fly(helm, 1.2, at(0.8, -7.4))).toBeNull();
    helm.set({ kind: 'off' });
    expect(fly(helm, 1.3, at(0.8, -7.5))).toEqual([0.8, -7.5, 1]);
    // Until it turns.
    helm.set({ kind: 'push', x: 0, y: 1 });
    expect(fly(helm, 1.4, at(0.8, -7.5))).toEqual([1, -3, 1]);
  });

  test('that already held back waits for a ball that is as good there, and only then', () => {
    const back = (comfort: number, x = 0): Helm => {
      const helm = new Helm(0);
      helm.set({ kind: 'push', x, y: -1 });
      helm.stroll(0.51, 0.5, at(-1, -3), own, null, [volley, { ...glass, comfort }]);
      return helm;
    };
    expect(back(0.5).fetches).toMatchObject({ x: 0.8, y: -7.5 });
    expect(back(0.3).fetches).toMatchObject({ x: 1, y: -3 });
    expect(back(0.6, -2).fetches).toMatchObject({ x: 1, y: -3 });
    // What it held before is only looked at once: halfway to the volley it doesn't send me back.
    const helm = back(0.3);
    expect(fly(helm, 0.9, at(0, -3))).toBeNull();
    expect(helm.fetches).toMatchObject({ x: 1, y: -3 });
  });

  test('that ran away from it and stops leaves me there', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    fly(helm, 0.51);
    helm.set({ kind: 'push', x: -1, y: 0 });
    fly(helm, 0.9);
    helm.set({ kind: 'stay' });
    expect(fly(helm, 1, at(-2, -3))).toEqual([-2, -3, 1]);
    expect(fly(helm, 1.2, at(-2, -3))).toBeNull();
    helm.set({ kind: 'off' });
    expect(fly(helm, 1.3, at(-2, -3))).toEqual([1, -3, 1]);
  });

  test('that comes late, when I am there already, does not send me past it', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'push', x: 0, y: 1 });
    fly(helm, 0.51);
    helm.set({ kind: 'push', x: 1, y: 0 });
    expect(fly(helm, 1, at(1, -3))).toBeNull();
    expect(helm.fetches).toMatchObject({ x: 1, y: -3 });
  });

  test('that taps near it means that place, and a tap from before is over', () => {
    const helm = new Helm(0);
    helm.set({ kind: 'to', x: -4, y: -8 });
    helm.next(0.3, 0, at(-1, -3));
    expect(fly(helm, 0.51)).toEqual([1, -3, 1]);
    helm.set({ kind: 'to', x: 1.5, y: -6.9 });
    expect(fly(helm, 0.9)).toEqual([0.8, -7.5, 1]);
    helm.set({ kind: 'to', x: -4, y: -8 });
    expect(fly(helm, 1)).toEqual([-4, -8, 1]);
  });
});
