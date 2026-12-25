/** What a visual style has to provide. Everything else is shared, so the three pages compare fairly. */
import type * as THREE from 'three';
import type { Figure, Look, Proportions } from './figure.ts';
import type { OverlayTheme } from './overlay.ts';
import type { PostOptions } from './post.ts';
import type { P3 } from './rally.ts';

export interface Env { scene: THREE.Scene; renderer: THREE.WebGLRenderer }
export interface Frame {
  t: number; dt: number; ball: P3; calm: number; top: number; cheer: number;
  camera: THREE.PerspectiveCamera;
  /** Seconds since the last glass hit and where it was. */
  glass: { age: number; p: P3 };
}
export interface StyleWorld {
  /** Adds one player to the scene. */
  player(f: Figure, who: number): void;
  ball: THREE.Object3D;
  update(f: Frame): void;
  /** 2 = everything, 1 = lighter, 0 = lightest. */
  quality(level: number): void;
}
export interface StyleDef {
  id: string; name: string; prev: string; next: string; index: number;
  proportions: Proportions;
  looks: [Look, Look, Look, Look];
  overlay: OverlayTheme;
  trail: { color: string; width: number; additive: boolean };
  flash: { color: string; additive: boolean };
  post: PostOptions | null;
  toneMapped: boolean;
  background: string;
  ballScale: number;
  build(env: Env): StyleWorld;
}
