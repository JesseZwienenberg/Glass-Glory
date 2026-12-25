import { describe, expect, test } from 'vitest';
import { arrange, type Label, type Rect } from '../src/view/tags.ts';

const room: Rect = { x0: 0, y0: 80, x1: 412, y1: 540 };
const person = (x: number, y: number): Rect => ({ x0: x - 9, y0: y - 40, x1: x + 9, y1: y });
const label = (of: Rect, w = 70, h = 40): Label => ({ w, h, of, was: null });
const covers = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

describe('names on court', () => {
  test('go above a player who stands alone', () => {
    const [p] = arrange([label(person(200, 300))], [person(200, 300)], room);
    expect(p!.side).toBe('above');
    expect(p!.y + 40).toBeLessThanOrEqual(260);
  });

  test('never cover a player, the target or each other when there is room', () => {
    const people = [person(150, 210), person(262, 205), person(140, 420), person(290, 400)];
    const target: Rect = { x0: 170, y0: 120, x1: 240, y1: 170 };
    const labels = [label(target, 66, 24), ...people.map((p) => label(p))];
    const at = arrange(labels, [...people, target], room);
    const boxes = at.map((p, i) => ({ x0: p.x, y0: p.y, x1: p.x + labels[i]!.w, y1: p.y + labels[i]!.h }));
    boxes.forEach((b, i) => {
      for (const o of [...people, target, ...boxes.slice(0, i)]) expect(covers(b, o)).toBe(0);
    });
  });

  test('stay on the screen and out of the interface', () => {
    for (const at of [person(5, 90), person(408, 100), person(200, 85), person(10, 539)]) {
      const [p] = arrange([label(at, 100, 50)], [at], room);
      expect(p!.x).toBeGreaterThanOrEqual(room.x0);
      expect(p!.x + 100).toBeLessThanOrEqual(room.x1);
      expect(p!.y).toBeGreaterThanOrEqual(room.y0);
      expect(p!.y + 50).toBeLessThanOrEqual(room.y1);
    }
  });
});
