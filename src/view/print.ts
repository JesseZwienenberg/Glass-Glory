/** What is printed on a shirt, as a picture: the front on the left half, the back on the right. */
import * as THREE from 'three';
import { NAME, type Mark } from '../data/outfits.ts';
import type { Look } from './figure.ts';

const SIZE = 512;

function put(ctx: CanvasRenderingContext2D, m: Mark, wearer: string): void {
  ctx.fillStyle = m.fill;
  if ('path' in m) {
    const [x, y, times] = m.at ?? [0, 0, 1];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(times, times);
    ctx.fill(new Path2D(m.path));
    ctx.restore();
    return;
  }
  ctx.font = `800 ${m.size}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(m.text.replace(NAME, wearer), m.x, m.y, m.width);
}

/** The shirt is under it in its own colour, so the edge of the print can't be seen. */
export function printTexture({ shirt, print, wearer = '' }: Look): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2 * SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = shirt;
  ctx.fillRect(0, 0, 2 * SIZE, SIZE);
  [print!.front, print!.back].forEach((marks, i) => {
    ctx.setTransform(SIZE / 100, 0, 0, SIZE / 100, i * SIZE, 0);
    for (const m of marks) put(ctx, m, wearer);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
