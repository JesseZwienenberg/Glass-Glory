import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { VALID } from '../src/view/post.ts';

const files = (readdirSync('src/view', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => [f, readFileSync(`src/view/${f}`, 'utf8')] as const);

// A power of something below zero is not a number on a phone, though our own computers mostly make something of it. What a triangle hands on can be
// just below zero at its edge. Every player had a white, flickering light around the head because of that.
describe('what the graphics card calculates', () => {
  test('is never a power of something that can be below zero', () => {
    const found = files.flatMap(([f, text]) => [...text.matchAll(/(?<![\w.])pow\((.{0,40})/g)].map((m) => ({ f, of: m[1]! })));
    expect(found.length).toBeGreaterThan(3);
    for (const { f, of } of found) expect({ f, of, safe: /^(max\(0\.0, |clamp\(|abs\(|vec3\(dim\))/.test(of) }).toEqual({ f, of, safe: true });
    // The light on skin is cut off before it is used.
    const dims = files.flatMap(([, text]) => [...text.matchAll(/float dim = (.*?);/g)].map((m) => m[1]!));
    expect(dims).toEqual(['gl_FrontFacing ? clamp(vStuff.x, 0.004, 1.0) : 0.45']);
  });

  test('and one bad point never gets into the glow', () => {
    const most = Number(/uvec3\((0x\w+)u\)\)\);/.exec(VALID)![1]);
    const valid = (x: number): boolean => (new Uint32Array(new Float32Array([x]).buffer)[0]! & 0x7fffffff) < most;
    expect([0, -0.01, 1, 7].every(valid)).toBe(true);
    expect([NaN, -NaN, Infinity, -Infinity, 65504, 100].some(valid)).toBe(false);
    // Everything that reads the picture of the court looks at it with this first.
    const post = files.find(([f]) => f === 'post.ts')![1];
    const reads = [...post.matchAll(/vec3 (\w) = (?:texture2D|texelFetch)\(map, (?!vUv\).rgb \*).*\n?.*valid\(\1\)/g)];
    expect(reads.length).toBe(3);
  });
});
