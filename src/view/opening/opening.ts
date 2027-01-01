/**
 * Films what there is to see before a match (`src/match/intro.ts` says what comes): puts everybody in place, moves the camera, and says when the next take starts.
 * The bodies are those of the players on court. For a take that is not on the court they go to another scene, and back again.
 */
import * as THREE from 'three';
import type { Nation } from '../../players/known.ts';
import type { Take } from '../../match/intro.ts';
import { FAR } from '../camera.ts';
import { B } from '../figure.ts';
import { shared } from '../fx.ts';
import type { Hall } from '../hall.ts';
import type { Cue, SwingKind } from '../motion.ts';
import type { Post } from '../post.ts';
import type { Troupe } from '../troupe.ts';
import { baseYaw, clamp, mix, smooth, wrap, type P2, type P3 } from '../space.ts';
import { claps, films, holdsUp, juggles, lifts, points, poses, reaches, salutes, thanks, tosses, waves } from './acts.ts';
import { EXTRAS, Extra } from './extras.ts';
import { Fans, STAND, STUDIO, Scenery, Sign, Studio, TUNNEL, Tunnel, spot } from './sets.ts';

export interface Showing {
  takes: readonly Take[];
  tour: boolean;
  /** The name of the tournament, as it is on the signs. */
  event: string;
  /** Whom the people in the stands came for: their flag, and the name on a banner. */
  flag: Nation | null;
  cheers: string;
}
/** `seats`: who stands left in it, and who right. */
export interface Portrait { picture: HTMLCanvasElement; seats: readonly [number, number] }
export interface Cues {
  /** This take starts. `walkers`: who walks in, from left to right. */
  take: (i: number, walkers: readonly number[]) => void;
  /** The pictures of both pairs, for the board. */
  portraits: (pairs: readonly [Portrait, Portrait]) => void;
  /** Somebody takes a photo. */
  flash: () => void;
  /** The coin goes up. */
  coin: () => void;
  end: () => void;
}
/** What the director lends out. */
export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  hall: Hall;
  troupe: Troupe;
  post: Post;
  /** Less movement. */
  still: boolean;
  aspect: () => number;
}

interface View { pos: THREE.Vector3; look: THREE.Vector3; /** Metres across an upright picture where it looks. One that lies down shows as much from top to bottom, and more on both sides. */ wide: number }
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const view = (pos: readonly [number, number, number], look: readonly [number, number, number], wide: number): View => ({ pos: V(...pos), look: V(...look), wide });

/** Seconds from the start of the photo to the flash, and that the picture stands still after it. */
export const PHOTO = { at: 1.5, holds: 1.15 } as const;
/** From when on the coin is in the air, and how long. */
const COIN = { at: 0.9, flies: 0.85 } as const;
/** From this shape on a picture doesn't show less from top to bottom any more when it gets wider. */
const SQUARE = 1.05;
/** Metres per second of somebody who walks in. */
const WALKS = 1.15;
const FLAT = new THREE.Vector3(0, 1, 0);

export class Opening {
  /** Which take it is, and since when. */
  private i = -1;
  private t = 0;
  private clock = 0;
  private done = false;
  private starts = true;
  private flashed = false;
  private sign: Sign | null = null;
  private tunnel: Tunnel | null = null;
  private fans: Fans | null = null;
  private studio: Studio | null = null;
  private umpire: Extra | null = null;
  private child: Extra | null = null;
  private filmer: Extra | null = null;
  private ball: THREE.Mesh | null = null;
  private phone: THREE.Group | null = null;
  private readonly coin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 20), new THREE.MeshStandardMaterial({ color: '#f0c860', metalness: 0.7, roughness: 0.25, emissive: '#c89a30', emissiveIntensity: 0.5 }));
  private readonly spots = [0, 1, 2].map(spot);
  /** Whose portraits have been taken. */
  private taken: unknown = null;
  /** What is filmed now. */
  private now: THREE.Scene;
  private bright = 1;

  private readonly stage: Stage;
  private readonly o: Showing;
  private readonly on: Cues;
  /** What still has to be made, one thing in every picture, while there is little to see. */
  private readonly work: (() => void)[] = [];

  constructor(stage: Stage, o: Showing, on: Cues) {
    this.stage = stage;
    this.o = o;
    this.on = on;
    this.now = stage.scene;
    const has = (...s: Take['sight'][]): boolean => o.takes.some((t) => s.includes(t.sight));
    const { hall } = stage;
    const enter = (f: Parameters<Hall['player']>[0]): ReturnType<Hall['player']> => hall.player(f);
    const accent = this.accent();
    if (has('sign')) this.sign = new Sign();
    if (o.tour && has('walk')) this.work.push(
      () => { this.tunnel = new Tunnel(accent, o.event); },
      () => { this.child = new Extra(EXTRAS.child, enter, 0.75); },
      () => { this.ball = bigBall(); this.tunnel!.add(this.ball); for (const s of this.spots) this.tunnel!.add(s); },
    );
    if (has('fans')) this.work.push(() => { this.fans = new Fans(accent, o.event, o.flag, o.cheers, Math.round(1000 * o.takes[0]!.mood)); });
    if (o.takes.some((t) => t.sight === 'fans' && t.way === 1)) this.work.push(() => { this.filmer = new Extra(EXTRAS.fan, enter); this.phone = phone(); this.fans!.add(this.phone); });
    if (has('toss')) this.work.push(() => { this.umpire = new Extra(EXTRAS.umpire, enter); });
    this.coin.layers.enable(1);
    this.coin.visible = false;
    stage.scene.add(this.coin);
  }

  /** The light of the place, in a clear colour: white light is no light for a tunnel. */
  private accent(): THREE.Color {
    const c = new THREE.Color(this.stage.hall.accent);
    const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
    return hsl.s < 0.3 || hsl.l > 0.93 ? new THREE.Color('#4d6bff') : c.setHSL(hsl.h, Math.max(0.75, hsl.s), clamp(hsl.l, 0.45, 0.6));
  }

  get scene(): THREE.Scene {
    return this.now;
  }

  /** `behind`: so much later than `dt` says it is already, so that a slow phone shows fewer pictures and not a longer clip. */
  step(dt: number, behind = 0): void {
    const { takes } = this.o;
    this.clock += dt;
    const next = this.i < 0 || (this.t += dt + behind) >= takes[this.i]!.long;
    if (next && this.i < takes.length - 1) {
      // Whatever isn't ready by now has to be made at once.
      if (this.i >= 0 || takes[0]!.sight !== 'sign') while (this.work.length) this.work.shift()!();
      this.i++;
      this.t = 0;
      this.starts = true;
      this.flashed = false;
      const { sight, pair, flip } = takes[this.i]!;
      this.on.take(this.i, sight === 'walk' ? this.beside(pair!, flip) : []);
    } else if (next && !this.done) {
      this.done = true;
      this.on.end();
    }
    if (!this.starts) this.work.shift()?.();
    const take = takes[this.i]!;
    this.bright = 1;
    shared.uCheer.value = 0;
    this.coin.visible = false;
    for (const e of [this.umpire, this.child, this.filmer]) if (e) e.entry.group.visible = false;
    this.stage.hall.ball.visible = false;
    for (const a of this.stage.troupe.actors) a.entry.group.visible = false;
    this.film(take, dt);
    this.stage.post.light(this.bright, this.stage.hall.grade);
    this.starts = false;
  }

  private film(take: Take, dt: number): void {
    // On the court, unless the take says otherwise: everybody has to be there in its first picture already.
    this.now = this.stage.scene;
    switch (take.sight) {
      case 'sign': return this.filmSign(take);
      case 'place': return this.filmPlace(take);
      case 'board': return this.filmBoard(take);
      case 'walk': return this.o.tour ? this.filmTunnel(take, dt) : this.filmStroll(take, dt);
      case 'fans': return this.filmFans(take, dt);
      case 'photo': return this.filmPhoto(take, dt);
      case 'toss': return this.filmToss(take, dt);
      case 'face': return this.filmFace(take, dt);
      case 'warms': return this.filmWarming(take, dt);
      case 'hello': return this.filmHello(take, dt);
    }
  }

  // ---- The camera

  /** From one view to another in the time that this take has, or a part of it. Every take has a little of a hand in it. */
  private shoot(from: View, to: View, k: number, shake = 1): void {
    const { camera, still } = this.stage;
    const u = still ? 0.5 + 0.2 * (k - 0.5) : k;
    const wide = mix(from.wide, to.wide, u);
    const pos = from.pos.clone().lerp(to.pos, u);
    const look = from.look.clone().lerp(to.look, u);
    const far = pos.distanceTo(look);
    const s = still ? 0 : 0.0022 * shake * far;
    look.x += s * (Math.sin(1.7 * this.clock) + 0.5 * Math.sin(3.9 * this.clock + 1));
    look.y += s * (Math.sin(1.3 * this.clock + 2) + 0.5 * Math.sin(4.3 * this.clock));
    camera.position.copy(pos);
    camera.up.copy(FLAT);
    camera.lookAt(look);
    camera.fov = clamp(2 * THREE.MathUtils.radToDeg(Math.atan(wide / 2 / Math.min(SQUARE, this.stage.aspect()) / far)), 6, 82);
    camera.near = 0.12;
    camera.far = FAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** The picture lies down, so it shows less from top to bottom. */
  private get lies(): boolean {
    return this.stage.aspect() > SQUARE;
  }

  /** Nothing of the court is in the picture. */
  private elsewhere(set: Scenery, strength = 1): void {
    this.now = set.scene;
    set.scene.environment = this.stage.scene.environment;
    set.scene.environmentIntensity = strength * this.stage.scene.environmentIntensity;
  }

  private onTheCourt(): void {
    this.now = this.stage.scene;
    const ball = this.stage.hall.ball.visible ? this.stage.hall.ball.position : V(0, 1.2, 0);
    this.stage.hall.net(null);
    this.stage.hall.update({ ball, calm: 0, top: 0, camera: this.stage.camera, glass: { age: 9, p: ball }, beside: 0, roams: true, crew: false });
  }

  // ---- The people

  /** One of the four, here and now. `yaw`: which way they look, 0 is along z. */
  private puts(seat: number, at: P2, yaw: number, real: number, does: Partial<Cue> = {}): void {
    const { troupe } = this.stage;
    const a = troupe.actors[seat];
    if (!a) return;
    const { group } = a.entry;
    if (group.parent !== this.now) this.now.add(group);
    group.visible = true;
    const eye = this.stage.camera.position;
    troupe.act(seat, { ...at, front: wrap(yaw - baseYaw(seat)), ball: { x: eye.x, y: eye.y, z: eye.z }, them: { x: eye.x, z: eye.z }, joy: 0.25, ...does }, this.clock, real, this.starts);
  }
  private from(x: number, z: number): number {
    const eye = this.stage.camera.position;
    return Math.atan2(eye.x - x, eye.z - z);
  }
  private extra(e: Extra | null): Extra | null {
    if (!e) return null;
    if (e.entry.group.parent !== this.now) this.now.add(e.entry.group);
    e.entry.group.visible = true;
    return e;
  }
  /** Uses their left hand for the racket. */
  private left(seat: number): boolean {
    return this.stage.troupe.actors[seat]?.puppet.left ?? false;
  }
  /** Who of a pair stands left in the picture when they look at us, and who right: so that the free hand of at least one of them is next to the other. */
  private beside(pair: 0 | 1, swaps: boolean): readonly [number, number] {
    const both: [number, number] = [2 * pair, 2 * pair + 1];
    const [a, b] = both.map((s) => this.left(s)) as [boolean, boolean];
    return (a && !b) || (a === b && swaps) ? [both[1], both[0]] : both;
  }

  /** They walk along z towards us, side by side. */
  private strides(x: number, z0: number, drift = 0): { at: P2; does: Partial<Cue> } {
    const v = { x: drift, z: WALKS };
    return { at: { x: x + v.x * this.t, z: z0 + v.z * this.t }, does: { vx: v.x, vz: v.z, path: (u) => ({ x: v.x * u, z: v.z * u }), strolls: true, relaxed: false, carry: 1, keen: false, front: undefined } };
  }

  // ---- What is filmed

  private filmSign({ way, flip, long }: Take): void {
    this.elsewhere(this.sign!, 1.3);
    const { flower } = this.sign!;
    const k = this.t / long;
    const s = flip ? -1 : 1;
    // It comes close, goes around itself and finds its place above the words.
    const lands = smooth((k - 0.3) / 0.34);
    const from = [V(s * 1.6, 3.4, -26), V(-s * 4, -7, -8), V(s * 2.4, 1.5, 7.2)][way]!;
    const close = V(0, 0.25, [2.2, 1.2, 0.5][way]);
    const place = V(0, 1.02, 0);
    const near = 1 - (1 - clamp(k / 0.34, 0, 1)) ** 2.4;
    flower.position.copy(from).lerp(close, near).lerp(place, lands);
    const spins = [7.6, 5.4, 9.2][way]!;
    flower.rotation.set(0.16 * (1 - lands) * s, s * spins * (1 - smooth(k / 0.8)) + 0.12 * Math.sin(this.clock * 1.1), (1 - near) * 1.7 * s);
    flower.scale.setScalar(mix(1, 0.74, lands));
    this.bright = smooth(k / 0.08);
    const wide = this.lies ? 4.3 : 3.3;
    this.shoot(view([0, 0, 8], [0, 0, 0], wide), view([0, 0, 7.6], [0, 0, 0], wide), k, 0);
  }

  private filmPlace({ way, flip, long }: Take): void {
    const k = this.t / long;
    const s = flip ? -1 : 1;
    const e = smooth(0.5 + (k - 0.5) * 0.92);
    const { tour } = this.o;
    const [a, b] = tour
      ? [
        [view([s * 13, 9.6, 19], [0, 1.6, -3], 17), view([s * 5, 6.6, 18], [0, 1.2, -4], 15)],
        [view([s * 8.6, 4.2, 9.5], [-s * 3, 2.6, -9], 13), view([s * 8.2, 2.6, 2], [-s * 2, 2.4, -11], 13)],
        [view([0, 15, 15], [0, 0, -1], 17), view([0, 5.2, 15.5], [0, 2.4, -8], 13)],
        [view([s * 2.4, 1.2, 8.4], [-s * 1.5, 4.4, -12], 11), view([-s * 1.4, 1.9, 5.4], [-s * 0.4, 2.8, -13], 12)],
      ][way]!
      : [
        [view([s * 7.4, 3.4, 12.6], [0, 0.9, -1], 12), view([s * 4.6, 2.6, 13], [0, 0.9, -2], 11.5)],
        [view([s * 3.4, 1.5, 8.6], [-s * 1.6, 1.5, -8], 8.5), view([s * 1.2, 1.55, 6.6], [-s * 0.6, 1.5, -9], 8.5)],
        [view([0, 6.6, 15], [0, 0, -1], 13), view([s * 0.8, 3.2, 13.6], [0, 1, -3], 11.5)],
        [view([s * 4.1, 0.5, 1.5], [0, 0.95, -4.2], 6), view([s * 3.6, 1.3, 2.6], [-s * 0.4, 1.2, -6], 7.5)],
      ][way]!;
    this.shoot(a!, b!, e);
    // Now and then the lights still go on.
    if (way === 3 && tour) this.bright = mix(0.06, 1, smooth((this.t - 0.25) / 0.12) * 0.5 + smooth((this.t - 0.7) / 0.14) * 0.5);
    shared.uCheer.value = tour ? 0.3 * smooth((k - 0.3) / 0.3) : 0;
    this.onTheCourt();
  }

  private filmBoard({ way, flip, long }: Take): void {
    const { troupe } = this.stage;
    if (this.taken !== troupe.actors[0]?.figure) this.portraits();
    const k = this.t / long;
    const s = flip ? -1 : 1;
    const turn = s * (way ? 0.5 : -0.3) + s * 0.16 * k;
    const r = this.o.tour ? 8.3 : 7.4;
    this.shoot(view([r * Math.sin(turn), 2.3, r * Math.cos(turn)], [-4 * Math.sin(turn), 2.9, -6 * Math.cos(turn)], 9.5), view([r * Math.sin(turn), 2.5, r * Math.cos(turn)], [-4 * Math.sin(turn), 2.7, -6 * Math.cos(turn)], 8.8), k, 0);
    this.bright = this.o.tour ? 0.4 : 0.62;
    this.onTheCourt();
  }

  /** Takes the picture of both pairs in front of a grey wall, on the canvas where nobody can see it, and puts everything back. */
  private portraits(): void {
    const { renderer, troupe, camera, hall, post } = this.stage;
    if (troupe.actors.length < 4) return;
    this.studio ??= new Studio();
    const [was, started] = [this.now, this.starts];
    const mood = this.o.takes[this.i]!.mood;
    this.elsewhere(this.studio);
    for (const a of troupe.actors) a.entry.group.visible = false;
    const pictures = ([0, 1] as const).map((pair): Portrait => {
      const [a, b] = this.beside(pair, (Math.floor(mood * 8) >> pair) % 2 === 1);
      const tops = [a, b].map((s) => troupe.actors[s]!.figure.dims.crownY);
      const top = Math.max(...tops);
      const [wide, shape] = [0.98, 0.72];
      // The same crop for everybody: a hand above the tallest head, down to the chest.
      const middle = top + 0.07 - (wide * shape) / 2;
      const shot = view([0, middle, STUDIO + 4.4], [0, middle, STUDIO], wide);
      this.shoot(shot, shot, 0.5, 0);
      for (const [i, seat] of [a, b].entries()) {
        const side = i ? 1 : -1;
        const turned = -side * 0.13;
        // A few moments, so that clothes hang and a smile is there.
        for (let n = 0; n < 8; n++) {
          this.starts = n === 0;
          this.puts(seat, { x: side * 0.225, z: STUDIO - (i === Number(mood > 0.5) ? 0.12 : 0) }, turned, 0.12, { out: true, joy: 0.3 + 0.35 * ((mood * 10 + seat * 0.37) % 1), ball: { x: 0, y: middle + 0.1, z: STUDIO + 4.4 }, acts: { act: { r: [-0.24, 0.9, 0.12], d: [0, -1, 0.1], l: [0.24, 0.9, 0.08] }, much: 1 } });
        }
      }
      post.grade({ ...hall.grade, bloom: 0.12, vignette: 0, exposure: 0.92 });
      post.render(renderer, this.now, camera, 0);
      for (const s of [a, b]) troupe.actors[s]!.entry.group.visible = false;
      const from = renderer.domElement;
      const el = document.createElement('canvas');
      const w = from.width * Math.min(1, SQUARE / this.stage.aspect());
      const h = w * shape;
      el.width = Math.round(Math.min(720, w));
      el.height = Math.round(el.width * shape);
      el.getContext('2d')!.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, el.width, el.height);
      return { picture: el, seats: [a, b] };
    }) as [Portrait, Portrait];
    post.grade(hall.grade);
    this.now = was;
    this.starts = started;
    this.taken = troupe.actors[0]!.figure;
    this.on.portraits(pictures);
  }

  private filmTunnel({ way, flip, mood, pair, long }: Take, dt: number): void {
    const tunnel = this.tunnel!;
    this.elsewhere(tunnel);
    tunnel.update(this.clock);
    const k = this.t / long;
    const s = flip ? -1 : 1;
    const from = TUNNEL - 3.9;
    const z = from + WALKS * this.t;
    const [a, b] = ([
      // Backwards in front of them, from low, and with a look up at the name.
      [view([0, 1.5, TUNNEL + 3.4], [0, 1.5, from], 2.9), view([0, 1.45, TUNNEL + 4.4], [0, 1.45, from + WALKS * long], 2.5)],
      [view([s * 0.9, 0.55, TUNNEL + 2.9], [0, 1.75, from], 3.1), view([s * 0.5, 0.7, TUNNEL + 3.9], [0, 1.4, from + WALKS * long], 2.5)],
      [this.lies ? view([s * 0.5, 2, TUNNEL + 4.2], [0, 2.05, TUNNEL - 2.2], 4.6) : view([s * 0.5, 2.3, TUNNEL + 4.2], [0, 2.9, TUNNEL - 2.2], 3.1), view([s * 0.2, 1.6, TUNNEL + 4.4], [0, 1.45, from + WALKS * long], 2.6)],
    ] as const)[way]!;
    this.shoot(a, b, smooth(0.5 + (k - 0.5) * 0.9), 1.6);
    const seats = this.beside(pair!, flip);
    const greets = [[waves, salutes], [lifts, waves], [salutes, claps], [waves, lifts], [claps, salutes]][Math.floor(mood * 4.999)]!;
    seats.forEach((seat, i) => {
      const x = (i ? 1 : -1) * 0.66;
      const { at, does } = this.strides(x, from - 0.12 * i);
      const since = this.t - 0.25 - 0.45 * i;
      this.puts(seat, at, 0, dt, { ...does, out: true, joy: 0.35, acts: { act: greets[i]!(this.t + 0.3 * i), much: smooth(since / 0.45) } });
      this.spots[i]!.position.set(at.x, 0.012, at.z);
      this.spots[i]!.visible = true;
    });
    const child = this.extra(this.child);
    if (child && this.ball) {
      const { at, does } = this.strides(0, from + 0.34);
      child.act({ ...does, ...at, out: true, joy: 0.2, acts: { act: holdsUp(0.2), much: 1 } }, this.clock, dt, this.starts);
      this.ball.position.copy(child.hands().middle).z += 0.03;
      this.ball.rotation.set(0.05 * Math.sin(this.clock * 6), 0, 0);
      this.spots[2]!.position.set(0, 0.012, at.z);
    }
    shared.uCheer.value = 1;
    shared.uBall.value.set(0, 1, z + 1);
  }

  private filmStroll({ way, flip, mood, pair, long }: Take, dt: number): void {
    const s = flip ? -1 : 1;
    const k = this.t / long;
    const z0 = -5.4;
    const end = z0 + WALKS * long;
    const [a, b] = ([
      [view([0.3 * s, 1.45, 3], [0, 1.2, z0], 2.9), view([0.1 * s, 1.45, 3.1], [0, 1.25, end], 2.3)],
      [view([2.9 * s, 1.25, 1.4], [0.3 * s, 1.15, z0], 3.2), view([2.4 * s, 1.35, 2], [0.1 * s, 1.2, end], 2.6)],
      [view([-1.8 * s, 0.6, 2.2], [0, 1.25, z0], 3.1), view([-1.2 * s, 0.9, 2.6], [0, 1.2, end], 2.6)],
    ] as const)[way]!;
    this.shoot(a, b, k, 2);
    this.beside(pair!, flip).forEach((seat, i) => {
      const side = i ? 1 : -1;
      const { at, does } = this.strides(side * 0.46, z0 - 0.15 * i);
      // They talk on the way, and one of them sees the camera.
      const sees = smooth((this.t - 1.1 - 0.5 * i) / 0.4);
      const act = i === Math.round(mood) ? { act: points(this.t), much: smooth((this.t - 1.35) / 0.35) } : null;
      this.puts(seat, at, 0, dt, { ...does, joy: 0.3 + 0.3 * sees, acts: act });
    });
    this.onTheCourt();
  }

  private filmFans({ way, flip, long }: Take, dt: number): void {
    const fans = this.fans!;
    this.elsewhere(fans);
    const k = this.t / long;
    const s = flip ? -1 : 1;
    // Not everybody claps at the same time.
    shared.uCheer.value = way === 1 ? 0.15 : 0.26 + 0.1 * Math.sin(3 * this.t);
    fans.update(this.clock);
    const { z } = STAND;
    if (way === 1 && this.filmer && this.phone) {
      // Somebody in front films it all, seen from the side.
      const at = { x: 0, z: z + 2.3 };
      this.shoot(view([-s * 1.5, 1.72, z + 3.1], [s * 0.03, 1.6, z + 2.56], 0.98), view([-s * 1.4, 1.7, z + 3.3], [s * 0.05, 1.6, z + 2.58], 0.9), k, 2);
      const her = this.extra(this.filmer)!;
      her.act({ ...at, front: 0.05, out: true, joy: 0.3, ball: { x: 0.1, y: 1.6, z: z + 12 }, acts: { act: films(this.clock), much: 1 } }, this.clock, dt, this.starts);
      const hand = her.hands().left;
      this.phone.position.set(hand.x - 0.02, hand.y + 0.05, hand.z - 0.035);
      this.phone.visible = true;
      return;
    }
    if (this.phone) this.phone.visible = false;
    const [a, b] = way === 0 ? [view([s * 0.6, 2.2, z + 7.4], [s * 0.1, 1.5, z - 1.2], 3.4), view([s * 0.1, 2.2, z + 7], [0, 1.5, z - 1.2], 3.1)]
      : [view([-s * 2, 1.5, z + 6.4], [-s * 0.6, 1.35, z - 0.9], 3.1), view([s * 1.1, 1.55, z + 6.4], [s * 0.5, 1.4, z - 0.9], 3.1)];
    this.shoot(a, b, k, 2);
  }

  /** All four at the net beside the post, each pair on their own side of it, as for the photographers. */
  private filmPhoto({ way, flip, mood }: Take, dt: number): void {
    const s = flip ? -1 : 1;
    // After the flash the picture stands still for a moment, and only then they let go of each other.
    const after = this.t - PHOTO.at;
    const held = after > 0 && after < PHOTO.holds;
    const real = held ? 0 : dt;
    const since = Math.max(0, after - PHOTO.holds);
    const k = Math.min(this.t, PHOTO.at) / PHOTO.at;
    const x = s * 3.5;
    const [a, b] = ([
      [view([x - s * 6.1, 1.55, 1.5], [x, 1.16, -0.05], 2.95), view([x - s * 5.8, 1.5, 1.25], [x, 1.14, -0.06], 2.6)],
      [view([x - s * 5.2, 1.2, 0.95], [x, 1.2, -0.04], 2.75), view([x - s * 5.4, 1.25, 1.1], [x, 1.16, -0.06], 2.55)],
      [view([x - s * 5.6, 2, 2.4], [x, 1.1, -0.05], 3.1), view([x - s * 5.5, 1.6, 1.6], [x, 1.14, -0.06], 2.6)],
    ] as const)[way]!;
    this.shoot(a, b, smooth(k) + 0.25 * since, held ? 0 : 1);
    // From left to right in the picture: the far pair first when we look to the right.
    for (const pair of [0, 1] as const) {
      const near = pair === 0 ? 1 : -1;
      const order = this.beside(pair, ((Math.floor(mood * 4) >> pair) & 1) === 1);
      const [p, q] = order.map((seat) => this.stage.troupe.actors[seat]?.figure.dims);
      if (!p || !q) continue;
      const apart = 0.44 * Math.max(0.94, (p.s + q.s) / 2);
      const middle = { x, z: near * (0.32 + apart / 2) };
      const yaw = this.from(middle.x, middle.z);
      const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
      // The free hand of a right-hander is the left one: to the right in the picture.
      const hugs = order.map((seat, i) => (this.left(seat) ? 1 : 0) === i);
      order.forEach((seat, i) => {
        // `order` goes from left to right in the picture. Whoever has an arm around the other stands a little in front, so that the hand on that shoulder can be seen.
        const right = ((i ? 1 : -1) * apart) / 2;
        const ahead = hugs[0] === hugs[1] ? 0 : hugs[i] ? 0.05 : -0.05;
        const at = { x: middle.x + right * fz + ahead * fx, z: middle.z - right * fx + ahead * fz };
        const mate = this.stage.troupe.actors[order[i ? 0 : 1]!]!.figure.dims;
        const me = this.stage.troupe.actors[seat]!.figure.dims;
        const around = hugs[i]!;
        const act = poses((mood * 7 + seat * 0.31) % 1, around ? { far: apart / me.s, high: mate.shoulderY / (me.shoulderY / 1.42) } : null);
        const lets = smooth((since - 0.1 * i) / 0.5);
        this.puts(seat, at, this.from(at.x, at.z), real, { joy: 0.7 + 0.3 * ((mood * 5 + seat * 0.27) % 1), acts: { act: thanks(act, this.clock, around ? lets : 0), much: 1 } });
      });
    }
    if (after >= 0 && !this.flashed) {
      this.flashed = true;
      this.on.flash();
    }
    shared.uCheer.value = this.o.tour ? 1 : 0;
    this.onTheCourt();
  }

  private filmToss({ way, flip, mood, long }: Take, dt: number): void {
    const s = flip ? -1 : 1;
    const k = this.t / long;
    const [a, b] = ([
      // Between the two of them, and from the side along the net.
      [view([s * 1.9, 1.95, 3.9], [s * 1.6, 1.25, -0.4], 2.7), view([s * 1.72, 1.85, 3.7], [s * 1.62, 1.25, -0.4], 2.4)],
      [view([-s * 2.6, 1.3, 2], [s * 1.6, 1.3, 0], 2.7), view([-s * 2.1, 1.4, 1.6], [s * 1.6, 1.3, 0], 2.3)],
    ] as const)[way]!;
    this.shoot(a, b, k, 1.6);
    const center = { x: s * 1.6, z: 0 };
    const places: readonly P2[] = [{ x: s * 1.15, z: 1.05 }, { x: s * 2.2, z: 1.12 }, { x: s * 1, z: -1 }, { x: s * 2.35, z: -1.05 }];
    const u = this.t - COIN.at;
    const up = clamp(u / COIN.flies, 0, 1);
    const high = 1.25 + 4 * 0.75 * up * (1 - up);
    const judge = { x: s * 1.62, z: -0.62 };
    const at: P3 = { x: judge.x, y: high, z: judge.z + 0.42 };
    places.forEach((p, seat) => {
      const yaw = Math.atan2(center.x - p.x, center.z - p.z);
      this.puts(seat, p, yaw, dt, { joy: 0.15 + 0.2 * mood, ball: at, idle: false });
    });
    const umpire = this.extra(this.umpire);
    if (umpire) {
      umpire.act({ ...judge, front: 0, joy: 0.1, ball: at, acts: { act: tosses(u), much: 1 } }, this.clock, dt, this.starts);
      const hand = umpire.hands().left;
      this.coin.visible = true;
      this.coin.position.set(mix(hand.x, at.x, smooth(up * 4)), u < 0 || up >= 1 ? hand.y + 0.03 : Math.max(hand.y + 0.03, high), mix(hand.z, at.z, smooth(up * 4)));
      this.coin.rotation.set(u > 0 && up < 1 ? 26 * u : 0, 0, 0);
      if (u >= 0 && !this.flashed) {
        this.flashed = true;
        this.on.coin();
      }
    }
    this.onTheCourt();
  }

  private filmFace({ way, flip, mood, seat = 0, long }: Take, dt: number): void {
    const a = this.stage.troupe.actors[seat];
    if (!a) return;
    const s = flip ? -1 : 1;
    const k = this.t / long;
    const high = a.figure.dims.eyeY;
    const at = { x: s * 0.6, z: -1.9 };
    // From far away with a long lens, so that what is behind them comes close.
    const [from, to] = ([
      [view([0, high + 0.02, 4.6], [at.x, high - 0.05, at.z], 0.62), view([0.1 * s, high + 0.02, 4.4], [at.x, high - 0.03, at.z], 0.52)],
      [view([-s * 3.4, high - 0.2, 2.6], [at.x, high - 0.06, at.z], 0.72), view([-s * 2.8, high - 0.15, 3], [at.x, high - 0.04, at.z], 0.58)],
      [view([s * 0.2, 1, 4.2], [at.x, high - 0.3, at.z], 1.15), view([s * 0.3, 1.2, 4.2], [at.x, high - 0.2, at.z], 0.95)],
    ] as const)[way]!;
    this.shoot(from, to, smooth(k), 1.4);
    const cam = this.from(at.x, at.z);
    // They look somewhere else first, and then at us.
    const turned = way === 1 ? (1 - smooth((this.t - 0.45) / 0.5)) * 0.9 * s : 0;
    const eye = this.stage.camera.position;
    const ball = turned > 0.3 || turned < -0.3 ? { x: at.x + 6 * Math.sin(cam + 2 * turned), y: 1.7, z: at.z + 6 * Math.cos(cam + 2 * turned) } : { x: eye.x, y: eye.y, z: eye.z };
    this.puts(seat, at, cam + 0.35 * s * (mood - 0.5) + turned, dt, { ball, joy: mix(0.1, 0.5, mood) * smooth(this.t / 0.7), ...(way === 2 ? { acts: { act: { r: [-0.1, 1.12, 0.3], d: [0.15, 0.98, 0.05], face: [0, 0, 1] }, much: 1 } } : {}) });
    this.onTheCourt();
  }

  private filmWarming({ way, flip, mood, seat = 0, long }: Take, dt: number): void {
    const s = flip ? -1 : 1;
    const k = this.t / long;
    const at = { x: s * 0.5, z: seat < 2 ? -2.2 : -2.6 };
    const a = this.stage.troupe.actors[seat];
    if (!a) return;
    this.shoot(view([-s * 1.4, 1, 3.4], [at.x, 1.15, at.z], 2.4), view([-s * 0.6, 1.25, 3.2], [at.x, 1.2, at.z], 1.9), smooth(k), 1.8);
    const cam = this.from(at.x, at.z);
    const m = a.puppet.left ? -1 : 1;
    const { hall } = this.stage;
    if (way === 1) {
      // A ball on the racket, again and again.
      const each = 0.52;
      const u = (this.t / each) % 1;
      const hop = 4 * u * (1 - u);
      const racket = new THREE.Vector3(0, a.figure.dims.sweet, 0).applyMatrix4(a.figure.bones[B.racket]!.matrixWorld);
      const ball = { x: racket.x, y: racket.y + 0.05 + 0.34 * hop, z: racket.z };
      this.puts(seat, at, cam - 0.25 * m, dt, { ball: { ...ball, y: Math.max(1, ball.y) }, joy: 0.2, acts: { act: juggles(-Math.cos(2 * Math.PI * u)), much: 1 } });
      if (!this.starts) {
        hall.ball.visible = true;
        hall.ball.scale.setScalar(1.15);
        hall.ball.position.set(ball.x, ball.y, ball.z);
      }
    } else if (way === 0) {
      const kinds: readonly SwingKind[] = ['overhead', 'fh', 'vibora', 'bh'];
      const kind = kinds[Math.floor(mood * 3.999)]!;
      const side = (kind === 'bh' ? 0.62 : kind === 'fh' ? -0.72 : -0.3) * m;
      const [sin, cos] = [Math.sin(cam), Math.cos(cam)];
      const high = kind === 'overhead' || kind === 'vibora' ? 2.35 : 0.95;
      const swings = [1, 2.5].map((u) => ({ t: this.clock - this.t + u, kind, at: { x: at.x + side * cos + 0.3 * sin, y: high, z: at.z - side * sin + 0.3 * cos } }));
      this.puts(seat, at, cam, dt, { swings, joy: 0.1 });
    } else {
      const w = Math.sin(this.t * 2.6);
      this.puts(seat, at, cam + 0.15 * s, dt, { joy: 0.25, acts: { act: { tilt: 0.3 * w, twist: 0.4 * Math.sin(this.t * 2.6 + 1), nod: 0.08, r: [-0.34, 1.34, 0.12], d: [0.72, 0.68, -0.1], l: [0.34, 1.34, 0.12], bow: [1, 0.1, -0.2] }, much: smooth(this.t / 0.3 + 0.4) } });
    }
    this.onTheCourt();
  }

  /** Four rackets touch over the net. */
  private filmHello({ way, flip, long }: Take, dt: number): void {
    const s = flip ? -1 : 1;
    const k = this.t / long;
    this.shoot(...(way ? [view([-s * 4.6, 1.3, 2.3], [0, 1.15, 0], 3), view([-s * 4.1, 1.35, 1.9], [0, 1.15, 0], 2.5)] as const : [view([-s * 3.9, 2.3, 1.2], [0, 1.1, 0], 2.9), view([-s * 3.9, 1.7, 1.5], [0, 1.15, 0], 2.5)] as const), smooth(k), 1.5);
    const meet = smooth((this.t - 0.35) / 0.5) * (1 - smooth((this.t - long + 0.55) / 0.5));
    const tap = Math.sin((this.t - 0.85) * 12) * Math.exp(-3 * Math.max(0, this.t - 0.85)) * Number(this.t > 0.85);
    for (let seat = 0; seat < 4; seat++) {
      const near = seat < 2 ? 1 : -1;
      const at = { x: s * ((seat % 2 ? 0.42 : -0.42) + near * 0.06), z: near * 0.92 };
      const yaw = Math.atan2(-0.6 * at.x, -at.z);
      const other = this.stage.troupe.actors[seat < 2 ? seat + 2 : seat - 2]!.figure.dims.eyeY;
      this.puts(seat, at, yaw, dt, { joy: 0.5, ball: { x: at.x, y: other, z: -at.z }, acts: { act: reaches(meet, tap), much: 1 } });
    }
    this.onTheCourt();
  }

  /** Brings everybody back to the court, and throws away what was made. */
  close(): void {
    const { scene, troupe, post, hall } = this.stage;
    for (const a of troupe.actors) {
      if (a.entry.group.parent && a.entry.group.parent !== scene) scene.add(a.entry.group);
      a.entry.group.visible = true;
    }
    for (const e of [this.umpire, this.child, this.filmer]) e?.entry.leave();
    for (const s of [this.sign, this.tunnel, this.fans, this.studio]) s?.dispose();
    scene.remove(this.coin);
    this.coin.geometry.dispose();
    this.coin.material.dispose();
    hall.ball.visible = true;
    shared.uCheer.value = 0;
    post.grade(hall.grade);
  }
}

/** A ball for a child to carry in. */
function bigBall(): THREE.Mesh {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 256];
  const p = c.getContext('2d')!;
  p.fillStyle = '#d8e629';
  p.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) {
    p.fillStyle = i % 2 ? 'rgba(255,255,160,.22)' : 'rgba(120,135,0,.16)';
    p.fillRect((i * 97.3) % 512, (i * 41.9) % 256, 2, 2);
  }
  p.strokeStyle = '#f7f8ea';
  p.lineWidth = 9;
  p.beginPath();
  for (let x = 0; x <= 512; x += 8) p.lineTo(x, 128 + 74 * Math.sin((x / 512) * 4 * Math.PI));
  p.stroke();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(0.175, 32, 20), new THREE.MeshStandardMaterial({ map, roughness: 0.95, emissive: '#aebd10', emissiveIntensity: 0.12 }));
}

function phone(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.158, 0.01), new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.4, metalness: 0.5 }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.148).rotateY(Math.PI).translate(0, 0, -0.006), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.35, 1.7), fog: false }));
  g.add(body, screen);
  return g;
}
