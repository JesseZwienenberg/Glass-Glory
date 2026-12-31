/** Rotterdam Ahoy: a full arena that a phone can draw, and boards that leave whoever is thinking alone. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { shared } from '../src/view/fx.ts';
import { BENCH } from '../src/view/venues/kit.ts';
import { ahoy } from '../src/view/venues/ahoy.ts';
import { SHEET } from '../src/view/venues/stands.ts';
import './on-disk.ts';
import './page.ts';

const venue = ahoy();
const meshes: THREE.Mesh[] = [];
venue.group.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
const crowds = meshes.filter((m) => m.geometry.hasAttribute('spot'));
const eye = new THREE.Vector3(0, 14, 18);
const boards = (): number[] => meshes.map((m) => (m.material as THREE.MeshBasicMaterial).map).filter((t) => t?.wrapT === THREE.RepeatWrapping).map((t) => t!.offset.y);

describe('Rotterdam Ahoy', () => {
  test('is full, with two triangles for everybody', () => {
    const people = crowds.reduce((n, m) => n + m.geometry.getAttribute('spot').count / 4, 0);
    expect(people).toBeGreaterThan(3500);
    expect(crowds.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBe(2 * people);
    expect(crowds.length).toBeLessThan(4);
    for (const m of crowds) {
      const [at, spot] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('spot')];
      for (let i = 0; i < at.count; i++) {
        expect(Math.floor(spot.getW(i))).toBeLessThan(SHEET.people);
        // Nobody sits where cameras and players come.
        expect(Math.abs(at.getX(i)) > 13.5 || Math.abs(at.getZ(i)) > 14).toBe(true);
      }
    }
  });

  test('the picture of the people is laid out as the stands expect', () => {
    const file = readFileSync(new URL('../src/view/bodies/stand.webp', import.meta.url));
    expect(file.toString('latin1', 12, 16)).toBe('VP8 ');
    const rows = Math.ceil((SHEET.people * 2 * SHEET.turns.length) / SHEET.row);
    expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]).toEqual([SHEET.row * SHEET.wide * SHEET.px, 2 * rows * SHEET.tall * SHEET.px].map(Math.round));
  });

  test('the boards change while the ball is in play, and never while time stands still', () => {
    const run = (hide: number, seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        shared.uTime.value += 0.1;
        venue.update!(hide, eye);
      }
    };
    run(0, 1);
    const first = boards();
    expect(first.length).toBeGreaterThan(4);
    run(1, 60);
    expect(boards()).toEqual(first);
    run(0, 16);
    expect(boards()).not.toEqual(first);
  });

  test('the board at our feet is not in the way of a low camera, and is on our side at both ends', () => {
    const low = meshes.filter((m) => m.geometry.boundingBox === null && m.parent !== venue.group && m.parent?.parent === venue.group && !venue.ends.includes(m.parent as THREE.Group));
    venue.update!(0, eye);
    const seen = low.filter((m) => m.visible).length;
    venue.update!(0, new THREE.Vector3(0, 1.8, 12));
    expect(low.filter((m) => m.visible).length).toBe(seen - 2);
    for (const swapped of [false, true]) {
      venue.turn!(swapped);
      venue.group.rotation.y = swapped ? Math.PI : 0;
      venue.group.updateMatrixWorld(true);
      const board = meshes.find((m) => (m.material as THREE.MeshBasicMaterial).map?.wrapT === THREE.RepeatWrapping && m.parent?.parent === venue.group && !venue.ends.includes(m.parent as THREE.Group))!;
      expect(new THREE.Box3().setFromObject(board).min.z).toBeGreaterThan(10);
    }
  });

  test('no name on the floor lies under a bench', () => {
    const names = meshes.filter((m) => m.position.y === -0.012);
    expect(names).toHaveLength(6);
    for (const m of names) {
      const b = new THREE.Box3().setFromObject(m);
      for (const x of [-BENCH.x, BENCH.x]) for (const z of [-BENCH.z, BENCH.z]) {
        expect(b.min.x > x + 0.25 || b.max.x < x - 0.25 || b.min.z > z + 1.25 || b.max.z < z - 1.25).toBe(true);
      }
    }
  });

  test('what hangs in more than one place is in memory once', () => {
    const maps = new Set(meshes.flatMap((m) => (m.material as THREE.MeshBasicMaterial).map ?? []).filter((t) => t instanceof THREE.CanvasTexture));
    const points = [...maps].reduce((n, { image }) => n + image.width * image.height, 0);
    expect(maps.size).toBeGreaterThan(10);
    expect(points).toBeLessThan(4e6);
  });
});
