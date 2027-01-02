/** The courts next door: turf, lines and net, and a whole cage around them, with glass and wire. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, glassRects, lines, meshRects, netTape, onWall, panes, allSteel, wireTexture, type Rect, type Wall } from '../court.ts';
import { world } from '../fx.ts';
import { BACK_FENCE } from '../../sim/court.ts';
import { endBit, partOf, type End } from '../solids.ts';
import { smooth } from '../space.ts';
import { onlyDirect, type Place, type Props } from './kit.ts';

/** A wall that makes way for a camera that stands behind it: part of a cage close beside our court. */
export interface Screen {
  /** On which side of our court it stands: -1 is x < 0, before the hall has turned. */
  side: -1 | 1;
  /** How far from the middle of our court it stands, in metres. */
  at: number;
  /** 0 is as it is, 1 is gone. */
  fade(gone: number): void;
}

/** How far a wall fades that the camera looks through: 1 is gone. */
const HINT = 0.75;
/** Somebody who runs beside our court: how far from the middle they get at the most, and where to look at them. In metres. */
const RUNS = 11.6;
const CHEST = 1;
/** How far a wall fades that stands `at` this far from the middle, for a camera that is so far `aside` and so `high`. For the few seconds of the film crew (`all`) it is gone. */
export function givesWay(at: number, aside: number, high: number, all = false): number {
  // Where it looks through the wall at them, or over it.
  const over = CHEST + ((high - CHEST) * (at - RUNS)) / Math.max(0.1, aside - RUNS);
  return (all ? 1 : HINT) * smooth((aside - at) / 0.6 + 1) * smooth(BACK_FENCE + 0.5 - over);
}

export interface NextDoor {
  x: number;
  z: number;
  /** It lies across: its short ends look at our long side. */
  turned?: boolean;
  /** How much light falls on it. */
  strength?: number;
}

/** Metres beside the middle of our court where cameras may stand. */
const FREE = 12.6;
const WALLS: Wall[] = ['far', 'near', 'left', 'right'];

/** A pane from close by and from far: a hint of light in it, and edges that shine. */
const paneTexture = (): THREE.CanvasTexture => canvasTexture(128, 192, (c) => {
  c.fillStyle = 'rgba(255,255,255,.075)';
  c.fillRect(0, 0, 128, 192);
  const sheen = c.createLinearGradient(0, 0, 128, 150);
  for (const [at, a] of [[0.2, 0], [0.42, 0.09], [0.5, 0.02], [0.58, 0.07], [0.8, 0]] as const) sheen.addColorStop(at, `rgba(255,255,255,${a})`);
  c.fillStyle = sheen;
  c.fillRect(0, 0, 128, 192);
  c.strokeStyle = 'rgba(255,255,255,.55)';
  c.lineWidth = 3.5;
  c.strokeRect(0, 0, 128, 192);
});

/** The panes of one kind around a court, each a geometry of its own. */
function sheets(rects: (wall: Wall) => Rect[], whole: boolean): THREE.BufferGeometry[] {
  return WALLS.flatMap((wall) => rects(wall).map((r) => {
    const g = panes([r], whole ? 0.02 : 0);
    // Glass has one picture for every pane, wire goes on by the metre.
    if (whole) g.setAttribute('uv', g.getAttribute('pane').clone());
    g.deleteAttribute('pane');
    const at = onWall(new THREE.Object3D(), wall);
    at.updateMatrix();
    return g.applyMatrix4(at.matrix);
  }));
}

/** The triangles of a cage in two: what stays, and what a camera may have to look through. */
function split(cage: THREE.BufferGeometry, free: (x: number, z: number) => boolean): [THREE.BufferGeometry | null, THREE.BufferGeometry | null] {
  const g = cage.toNonIndexed();
  const at = g.getAttribute('position');
  const [stay, go]: [number[], number[]] = [[], []];
  for (let i = 0; i < at.count; i += 3) {
    const x = (at.getX(i) + at.getX(i + 1) + at.getX(i + 2)) / 3;
    const z = (at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3;
    const to = free(x, z) ? go : stay;
    for (let j = i; j < i + 3; j++) to.push(at.getX(j), at.getY(j), at.getZ(j));
  }
  const made = [stay, go].map((all) => {
    if (!all.length) return null;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
    out.computeVertexNormals();
    return out;
  });
  return [made[0]!, made[1]!];
}

/** Puts these courts around ours. The result makes way for a camera, see `Venue.screens`. */
export function nextDoor(place: Place, lit: Props, glow: Props, courts: readonly NextDoor[], look: { turf: string; steel: string; wire: string; glass: string; framed?: boolean }): Screen[] {
  const pane = paneTexture();
  const wire = wireTexture(0.08, 0.075);
  const glassMat = (): THREE.Material => world(new THREE.MeshBasicMaterial({ map: pane, color: look.glass, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  const wireMat = (): THREE.Material => world(new THREE.MeshBasicMaterial({ map: wire, color: look.wire, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  const steelMat = (): THREE.Material => world(new THREE.MeshStandardMaterial({ color: look.steel, roughness: 0.88, transparent: true, envMapIntensity: 0.5 }));
  const parts = { glass: new Map<string, THREE.BufferGeometry[]>(), wire: new Map<string, THREE.BufferGeometry[]>(), steel: new Map<string, THREE.BufferGeometry[]>() };
  const keep = (kind: keyof typeof parts, key: string, g: THREE.BufferGeometry): void => {
    parts[kind].set(key, [...(parts[kind].get(key) ?? []), g]);
    // What a camera may have to look through is always drawn.
    place.solids.add(g, kind === 'steel' ? 'hard' : kind, undefined, key.startsWith('stay') ? endBit(Number(key.slice(5)) as End) : 0);
  };

  const closest = new Map<string, number>();
  for (const { x, z, turned, strength = 0.8 } of courts) {
    const there = <T extends THREE.BufferGeometry>(g: T, y = 0): T => (turned ? g.rotateY(Math.PI / 2) : g).translate(x, y, z) as T;
    const pool = (px: number, _y: number, pz: number): number => {
      const [across, along] = turned ? [pz - z, px - x] : [px - x, pz - z];
      return strength * (0.72 + 0.28 * Math.max(0, 1 - Math.hypot(across, (Math.abs(along) - 5) * 0.8) / 6));
    };
    // Everything of one court is in the same part of the place, or the half behind our own glass would be gone.
    const half = turned ? 5 : 10;
    const part = partOf(z - half, z + half);
    glow.whole(() => glow.add(there(new THREE.PlaneGeometry(10, 20, 6, 12).rotateX(-Math.PI / 2), -0.012), look.turf, pool).add(there(lines(0.09, 0)), '#dfe8f5', undefined, 0.75), part);
    lit.whole(() => lit.of('net', () => lit.add(there(new THREE.BoxGeometry(10, 0.84, 0.02), 0.45), '#1b2436')), part);
    glow.whole(() => glow.of('net', () => glow.add(there(netTape(0.08, 0.04)), '#e8edf5', undefined, 0.8)), part);

    const side = x < 0 ? -1 : 1;
    // No camera stands behind the glass of our own court there.
    const free = (px: number, pz: number): boolean => px * side < FREE && Math.abs(pz) < 10;
    const [stay, go] = split(there(allSteel(!!look.framed, 0.08)), free);
    if (stay) lit.whole(() => lit.add(stay, look.steel), part);
    if (go) keep('steel', String(side), go);
    for (const [kind, rects] of [['glass', glassRects], ['wire', meshRects]] as const) {
      for (const g of sheets(rects, kind === 'glass')) {
        there(g).computeBoundingBox();
        const { min, max } = g.boundingBox!;
        const gives = free((min.x + max.x) / 2, (min.z + max.z) / 2);
        keep(kind, gives ? String(side) : `stay ${part}`, g);
        if (gives) closest.set(String(side), Math.min(closest.get(String(side)) ?? Infinity, Math.abs(min.x), Math.abs(max.x)));
      }
    }
  }

  const screens = new Map<string, THREE.Mesh[]>();
  for (const [kind, material, order] of [['steel', steelMat, 1], ['wire', wireMat, 2], ['glass', glassMat, 3]] as const) {
    for (const [key, all] of parts[kind]) {
      const m = onlyDirect(new THREE.Mesh(mergeGeometries(all), material()));
      // Before the glass of our own court, which stands in front of it.
      m.renderOrder = order;
      if (key.startsWith('stay')) place.put(m, Number(key.slice(5)) * 100);
      else {
        place.put(m, 0);
        screens.set(key, [...(screens.get(key) ?? []), m]);
      }
    }
  }
  return [...screens].map(([key, meshes]) => ({
    side: key === '1' ? 1 : -1,
    at: closest.get(key)!,
    fade: (gone) => {
      for (const m of meshes) {
        m.visible = gone < 0.99;
        (m.material as THREE.Material).opacity = 1 - gone;
      }
    },
  }));
}
