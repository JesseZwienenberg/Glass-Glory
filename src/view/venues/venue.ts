/** What a place to play has to say about itself. The court, the glass and the net are the same everywhere, see `hall.ts`. */
import type * as THREE from 'three';
import type { Grade } from '../post.ts';
import type { Evening } from '../weather.ts';
import type { Solids } from '../solids.ts';
import type { Screen } from './next-door.ts';

type Spot = readonly [number, number, number];

export interface Venue {
  /** Everything around the court. Belongs on layer 1, or it shows in the mirrors too. */
  group: THREE.Group;
  /**
   * What stands behind the far glass, and what stands behind our own: both part of `group`, and only the one we look at is drawn. When
   * the pairs change ends the whole place turns around, and then the second one is what we see. Behind us the cameras need the room.
   */
  ends: readonly [THREE.Object3D, THREE.Object3D];
  /** The lamps over the court, part of `group`. The ones closest to us go away when the camera has to see the floor beside the court. */
  heads: readonly THREE.Object3D[];
  /** Everything that a ball bounces off. `Place` collects it while the place is built. */
  solids: Solids;
  /** Walls of the courts next door that a camera may have to look through. */
  screens?: readonly Screen[];
  turf: THREE.Texture;
  /** `glow` keeps the lines white where the light is weak. */
  line: { color: string; emissive: string; glow: number };
  /** Posts and rails, the wire between them, and the tint of the glass. */
  steel: { color: string; metalness: number; roughness: number };
  wire: { color: string; opacity: number; near: number };
  glass: string;
  /** Steel posts between the panes of glass and at its corners, as older courts have. Without this the glass stands by itself. */
  framed?: boolean;
  tape: { emissive: string; glow: number };
  /** What is printed on the net, seen from either side: the picture is 10 metres wide and as high as the net. Without it the net is plain. */
  print?: THREE.Texture;
  /** The posts of the net, when they have a colour of their own. */
  posts?: string;
  /** The frames around the gates beside the net, when they have a colour of their own. */
  gates?: string;
  /** Who sits at the ends is a flat picture, of which only the edge can be seen from straight above. So from there our own end is not drawn. */
  flat?: boolean;
  background: string;
  fog: string;
  /** What colour its light is known for. */
  accent?: string;
  /** Three lamps, brightest first, and the light from all around: from above, from below, how much. */
  lamps: readonly [Lamp, Lamp, Lamp];
  around: readonly [string, string, number];
  /** What shines in steel, rackets and glass: lamps in a room with a floor. */
  room: { walls: string; floor: string; lamp: readonly [number, number, number]; at: readonly Spot[]; strength: number };
  /** Every light that gives a shadow, four at most, the colour of the floor where none of them shines, and how far a shadow goes towards that, from 0 to 1. */
  shadows: { from: readonly Spot[]; color: string; dark: number };
  grade: Grade;
  /** The colour that the world drains to when time stands still. */
  chill: readonly [number, number, number];
  /** The open air: a sky by day, and the first lamp is the sun. */
  day?: boolean;
  /** The open air at night: there is always a sky, also when the weather doesn't matter. */
  open?: boolean;
  /** Two colours of what there is to see along the horizon by day, when that isn't a wood in autumn. */
  horizon?: readonly [string, string];
  /** Shadows that lie on the court as long as the sun shines. */
  shade?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** `hide` is 1 when nothing may stand in the way of the court. `eye` is where the camera is, with ourselves always at z > 0. */
  update?(hide: number, eye: THREE.Vector3): void;
  /** We look at the other end from now on, or at the first one again. */
  turn?(swapped: boolean): void;
  evening?(e: Evening): void;
}

export interface Lamp { at: Spot; color: string; strength: number }
