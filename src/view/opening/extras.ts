/** People who are only there before a match: the umpire, the child with the big ball, and somebody who films it all. */
import * as THREE from 'three';
import { B, buildFigure, type Figure, type Look } from '../figure.ts';
import type { Entry } from '../hall.ts';
import { KINDS } from '../manner.ts';
import { Puppet, type Cue } from '../motion.ts';
import { perform } from '../troupe.ts';

const look = (o: Partial<Look>): Look => ({
  name: '', height: 1.9, girth: 0.95, shoulders: 1, belly: 0.1, hair: 'crop', shirt: '#14161b', trim: '#14161b', shorts: '#1a1d24', socks: '#ffffff', shoes: '#ffffff',
  racket: '#000000', racketFace: '#000000', stoop: 0.03, stance: 1, ...o,
});
export const EXTRAS = {
  umpire: look({ face: 'm16', shirt: '#0e1118', trim: '#c9a552', collar: '#c9a552', shorts: '#0e1118', socks: '#14161b', shoes: '#14161b' }),
  child: look({ face: 'w02', woman: true, hair: 'ponytail', height: 1.7, girth: 0.82, shoulders: 0.84, belly: 0, shirt: '#e9e2d2', trim: '#e9e2d2', shorts: '#e9e2d2', cap: '#a8324a' }),
  fan: look({ face: 'w05', woman: true, hair: 'bun', height: 1.8, girth: 0.9, shoulders: 0.88, shirt: '#cdd3de', trim: '#cdd3de' }),
};

/** Somebody without a racket, of any size. Places are those of the scene. */
export class Extra {
  readonly figure: Figure;
  readonly entry: Entry;
  private readonly puppet = new Puppet(2, false);
  private readonly cue = {} as Cue;
  private readonly size: number;

  constructor(l: Look, enter: (f: Figure) => Entry, size = 1) {
    this.figure = buildFigure(l, false);
    this.puppet.manner = KINDS.easy;
    this.size = size;
    this.entry = enter(this.figure);
    this.entry.group.scale.setScalar(size);
    this.entry.group.visible = false;
  }

  act(does: Partial<Cue> & { x: number; z: number }, clock: number, real: number, starts: boolean): void {
    const k = 1 / this.size;
    const { path, ball } = does;
    perform(this.figure, this.puppet, this.cue, {
      ...does, x: k * does.x, z: k * does.z, vx: k * (does.vx ?? 0), vz: k * (does.vz ?? 0), them: { x: 0, z: 0 }, ball: ball ? { x: k * ball.x, y: k * ball.y, z: k * ball.z } : { x: 0, y: 1.6, z: 200 },
      ...(path ? { path: (u: number) => { const p = path(u); return { x: k * p.x, z: k * p.z }; } } : {}),
    }, clock, real, starts);
    // All of the racket is in one point, inside the hand.
    const racket = this.figure.bones[B.racket]!.matrixWorld;
    const at = new THREE.Vector3().setFromMatrixPosition(this.figure.bones[B.handR]!.matrixWorld);
    racket.makeScale(1e-5, 1e-5, 1e-5).setPosition(at);
    this.figure.drape.rest();
  }

  /** Halfway between both hands, and the left one alone. */
  hands(): { middle: THREE.Vector3; left: THREE.Vector3 } {
    const [l, r] = [B.handL, B.handR].map((b) => palmOf(this.figure, b).multiplyScalar(this.size)) as [THREE.Vector3, THREE.Vector3];
    return { middle: l.clone().add(r).multiplyScalar(0.5), left: l };
  }
}

/** The middle of an open hand. */
export function palmOf(f: Figure, hand: number): THREE.Vector3 {
  const e = f.bones[hand]!.matrixWorld.elements;
  const k = f.dims.palm / (Math.hypot(e[4]!, e[5]!, e[6]!) || 1);
  return new THREE.Vector3(e[12]! - e[4]! * k, e[13]! - e[5]! * k, e[14]! - e[6]! * k);
}
