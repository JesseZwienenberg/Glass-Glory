/** Camera positions, fitted to the screen and to what the interface leaves free. */
import * as THREE from 'three';

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
interface Box { x: number; z0: number; z1: number; top?: number }
/** Parts of the screen that are covered, as a share of its height or width. */
interface Free { top: number; bottom: number; side: number }

const newShot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 });

/** Finds the camera that fits a piece of court into the free part of the screen. */
function fit(aspect: number, elevation: number, fov: number, box: Box, free: Free): Shot {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 500);
  const e = THREE.MathUtils.degToRad(elevation);
  const dir = new THREE.Vector3(0, Math.sin(e), Math.cos(e));
  const look = new THREE.Vector3(0, 0, (box.z0 + box.z1) / 2);
  const corners = [-1, 1].flatMap((s) => [new THREE.Vector3(s * box.x, 0, box.z0), new THREE.Vector3(s * box.x, 0, box.z1), new THREE.Vector3(s * box.x, box.top ?? 0, box.z0)]);
  const p = new THREE.Vector3();
  let dist = 30;
  const place = (): { w: number; lo: number; hi: number } => {
    cam.position.copy(look).addScaledVector(dir, dist);
    cam.up.set(0, 1, elevation > 80 ? -1 : 0);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    let w = 0;
    let lo = 9;
    let hi = -9;
    for (const c of corners) {
      p.copy(c).project(cam);
      w = Math.max(w, Math.abs(p.x));
      lo = Math.min(lo, p.y);
      hi = Math.max(hi, p.y);
    }
    return { w, lo, hi };
  };
  const top = 1 - 2 * free.top;
  const bottom = -1 + 2 * free.bottom;
  for (let i = 0; i < 60; i++) {
    const m = place();
    const need = Math.max(m.w / (1 - 2 * free.side), (m.hi - m.lo) / (top - bottom));
    dist *= 1 + (need - 1) * 0.6;
    const now = place();
    const off = (now.hi + now.lo) / 2 - (top + bottom) / 2;
    look.z -= off * dist * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (0.6 / Math.max(0.35, Math.sin(e)));
  }
  place();
  return { pos: cam.position.clone(), look: look.clone(), fov };
}

export interface Rig { live: Shot; decide: Shot; top: Shot; flat: Shot }

/** `head` and `foot` are the pixels the interface needs during a decision. */
export function rigFor(w: number, h: number, head: number, foot: number): Rig {
  const aspect = w / h;
  const free = { top: (head + 34) / h, bottom: (foot + 8) / h };
  return {
    live: fit(aspect, 40, 38, { x: 4.6, z0: -10, z1: 8.6, top: 2.5 }, { top: 0.2, bottom: 0.12, side: 0 }),
    decide: fit(aspect, 61, 38, { x: 5.15, z0: -10, z1: 9.9, top: 1.8 }, { ...free, side: 0.025 }),
    top: fit(aspect, 89.4, 14, { x: 5.2, z0: -10, z1: 10 }, { ...free, side: 0.03 }),
    flat: fit(aspect, 89.4, 14, { x: 5.2, z0: -10, z1: 10 }, { top: 0.16, bottom: 0.1, side: 0.03 }),
  };
}

/** The camera that chases a goal, with a little shake on hard balls. */
export class Chaser {
  readonly now = newShot();
  readonly goal = newShot();
  shake = 0;
  private clock = 0;

  /** `k` is how eagerly it follows; `cut` jumps. */
  update(camera: THREE.PerspectiveCamera, dt: number, k: number, cut: boolean, still: boolean): void {
    const { now, goal } = this;
    const s = cut ? 1 : 1 - Math.exp(-k * dt);
    now.pos.lerp(goal.pos, s);
    now.look.lerp(goal.look, s);
    now.fov += (goal.fov - now.fov) * s;
    this.clock += dt;
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const sh = still ? 0 : this.shake * this.shake * 0.1;
    camera.position.copy(now.pos);
    camera.position.x += Math.sin(this.clock * 71) * sh;
    camera.position.y += Math.sin(this.clock * 83 + 1) * sh;
    // Looking straight down needs another "up"; blend it by how steep we look.
    const steep = Math.max(0, Math.min(1, (now.pos.clone().sub(now.look).normalize().y - 0.94) / 0.055));
    camera.up.set(0, 1 - steep, -steep).normalize();
    camera.lookAt(now.look);
    camera.fov = now.fov;
    // From straight above, the roof and its lights are in the way: cut them off.
    camera.near = steep > 0.5 ? Math.max(0.3, now.pos.y - 5.5) : 0.3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
