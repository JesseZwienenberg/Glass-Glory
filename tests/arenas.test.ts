/** The arenas of the tour: every one on the list is there, a phone can draw it, and nothing stands where players and cameras come. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { COURTS } from '../src/data/courts.ts';
import { ARENAS } from '../src/view/venues/arenas.ts';
import { VENUES } from '../src/view/venues/index.ts';
import './on-disk.ts';
import './page.ts';

test('the list is complete, and every court has a place', () => {
  const tour = COURTS.filter((c) => c.tour);
  expect(tour).toHaveLength(28);
  expect(tour.map((c) => c.id).sort()).toEqual([...Object.keys(ARENAS), 'ahoy'].sort());
  expect(tour.map((c) => c.name)).toEqual(tour.map((c) => c.name).sort((a, b) => a.localeCompare(b, 'en')));
  expect(COURTS.map((c) => c.id).sort()).toEqual(Object.keys(VENUES).sort());
  for (const c of COURTS) expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
});

test('only the courts that have steel between their glass in real life have it here', () => {
  expect(COURTS.filter((c) => VENUES[c.id]().framed).map((c) => c.id).sort()).toEqual(['floodlight', 'plaza', 'tch']);
});

describe.each(Object.entries(ARENAS))('%s', (id, build) => {
  const venue = build();
  const meshes: THREE.Mesh[] = [];
  venue.group.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });

  test('a phone can draw it', () => {
    // The Ahoy has 47 meshes, and some 110 thousand triangles at both ends together.
    expect(meshes.length).toBeLessThan(70);
    expect(meshes.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0)).toBeLessThan(170e3);
    const maps = new Set(meshes.flatMap((m) => (m.material as THREE.MeshBasicMaterial).map ?? []).filter((t) => t instanceof THREE.CanvasTexture));
    expect([...maps].reduce((n, { image }) => n + image.width * image.height, 0)).toBeLessThan(4e6);
  });

  test('people sit where no player and no camera comes', () => {
    const crowds = meshes.filter((m) => m.geometry.hasAttribute('spot'));
    expect(crowds.length).toBeGreaterThan(0);
    for (const { geometry } of crowds) {
      const at = geometry.getAttribute('position');
      let close = 0;
      for (let i = 0; i < at.count; i++) if (Math.abs(at.getX(i)) < 13.5 && Math.abs(at.getZ(i)) < 14) close++;
      expect(close).toBe(0);
    }
  });

  test('has a sky when it is in the open air', () => {
    const { roof } = COURTS.find((c) => c.id === id)!;
    if (roof === 'never') expect(venue.day || venue.open).toBe(true);
    else expect(venue.open ?? false).toBe(false);
  });
});
