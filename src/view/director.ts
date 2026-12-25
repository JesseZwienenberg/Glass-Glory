/**
 * Runs the picture: the clock of the film, the frozen moment, the camera, and what flies around
 * the ball. It draws what it is given and reports back; it never decides anything about the match.
 */
import * as THREE from 'three';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { ballAt, ballOn, finishOf, strokeAt, type Film, type Mark, type Stroke } from '../match/film.ts';
import { Chaser, rigFor, type Rig } from './camera.ts';
import type { Look } from './figure.ts';
import { glowTexture, Ribbon, shared } from './fx.ts';
import { buildHall, type Hall } from './hall.ts';
import { Overlay, type Layers } from './overlay.ts';
import { Post } from './post.ts';
import { clamp, smooth, toScene, type P3 } from './space.ts';
import { Troupe } from './troupe.ts';

export type Mode = 'parade' | 'film';

export interface Tag {
  /** Follows a player, or a fixed place on court. */
  seat?: number;
  at?: P3;
  text: string;
  note?: string;
  tone: 'us' | 'them' | 'target' | 'cut' | 'me';
  /** Shift in pixels, to keep tags apart. */
  dy?: number;
}

export interface Events {
  /** Time has come to a standstill for a decision. */
  freeze?: () => void;
  /** The ball is dead. */
  over?: () => void;
  /** The film has nothing more to show. */
  end?: () => void;
  hit?: (s: Stroke, slow: boolean) => void;
  mark?: (m: Mark, slow: boolean) => void;
  /** A running foot lands, with the speed of its owner. */
  step?: (x: number, y: number, speed: number, slow: boolean) => void;
  /** Dragging during a decision, in court coordinates. `done` is true on release. */
  drag?: (what: 'target' | 'spot', x: number, y: number, done: boolean) => void;
  rate?: (fps: number) => void;
  quality?: (level: number) => void;
}

export interface PlayOptions {
  from?: number;
  /** Film time at which to stop for a decision, or null to run to the end. */
  freezeAt?: number | null;
  /** Playing speed; highlights run a little faster. */
  speed?: number;
  /** Slow motion and the low camera for the deciding ball. */
  drama?: boolean;
  /** Seconds to stay after the ball is dead. */
  linger?: number;
  /** See `raise`. */
  lift?: number;
}

const BALL = 0.033;
const BALL_SCALE = 1.9;
const TRAIL = 26;
const FLASH = '#fff6c8';

export class Director {
  on: Events = {};
  mode: Mode = 'parade';
  /** The flat view from above. */
  flat = false;
  /** Less movement: no shake, no gliding camera, no slow motion zoom. */
  still = false;
  /** Pixels that the interface covers at the top and bottom during a decision. */
  insets = { top: 120, bottom: 300 };
  t = 0;
  level = 2;
  /** Fixed quality from the settings, or null for automatic. */
  fixed: number | null = null;
  /** Where I aimed with this stroke of the film: stays on the turf until the ball comes down. */
  target: { x: number; y: number; stroke: number } | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.3, 160);
  private readonly hall: Hall;
  private readonly post = new Post({ bloom: 0.55, threshold: 0.95, tilt: null, vignette: 0.55, grain: 0.02, exposure: 1.0, lift: '#0a1b44' });
  private readonly troupe = new Troupe();
  private readonly overlay = new Overlay();
  private readonly trail = new Ribbon(TRAIL, '#e6f23c', { fade: true, additive: true, opacity: 0.85, depthTest: true });
  private readonly flash: THREE.Sprite;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly aimed = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.37, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc21a', transparent: true, depthWrite: false }));
  private readonly chaser = new Chaser();
  private readonly tagBox: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  /** Size of the picture in CSS pixels. */
  private width = 1;
  private height = 1;
  private tags: { tag: Tag; el: HTMLElement }[] = [];
  private rig: Rig;
  private film: Film | null = null;
  private play: Required<Omit<PlayOptions, 'lift'>> = { from: 0, freezeAt: null, speed: 1, drama: false, linger: 1.6 };
  private frozen = false;
  private told = { over: false, end: false };
  private since = 9;
  private clock = 0;
  private calm = 0;
  private show = 0;
  private top = 0;
  private pan = 0;
  private cut = true;
  private running = false;
  private previous = 0;
  private readonly fps = { frames: 0, since: 0, slow: 0 };
  private lastDraw = 0;
  private touched = 0;

  constructor(canvas: HTMLCanvasElement, tagBox: HTMLElement) {
    this.tagBox = tagBox;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.scene.background = new THREE.Color('#050b16');
    this.camera.layers.enable(1);
    this.hall = buildHall(this.scene, this.renderer);
    this.trail.mesh.renderOrder = 12;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [1, 'rgba(255,255,255,0)']]), color: FLASH,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    }));
    this.flash.renderOrder = 13;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: FLASH, transparent: true, depthWrite: false }));
    this.ring.renderOrder = 4;
    this.scene.add(this.hall.ball, this.trail.mesh, this.flash, this.ring, this.aimed, this.overlay.group);
    this.aimed.renderOrder = 4;
    this.rig = rigFor(1, 2, 100, 300);
    this.resize();
    new ResizeObserver(this.resize).observe(canvas);
    this.listen(canvas);
  }

  cast(looks: readonly Look[], left: readonly boolean[]): void {
    this.troupe.cast(looks, left, (f) => this.hall.player(f));
    this.cut = true;
  }

  /** Starts a film, or goes on with the same one after a decision. */
  roll(film: Film, o: PlayOptions = {}): void {
    const same = this.film === film && this.mode === 'film' && o.from === undefined;
    this.play = { from: o.from ?? this.t, freezeAt: o.freezeAt ?? null, speed: o.speed ?? 1, drama: o.drama ?? false, linger: o.linger ?? 1.6 };
    this.film = film;
    this.mode = 'film';
    this.raise(o.lift ?? 0);
    this.told = { over: false, end: false };
    if (!same) {
      this.t = this.play.from;
      this.cut = true;
      this.since = 9;
    } else if (this.frozen) this.since = 0;
    this.frozen = false;
    this.layers(null);
  }

  /** One pair at the net, facing the camera. */
  parade(pair: 0 | 1, o: { mood?: number; lift?: number } = {}): void {
    this.mode = 'parade';
    this.posing = { pair, mood: o.mood ?? 0 };
    this.raise(o.lift ?? 0);
    this.film = null;
    this.frozen = false;
    this.clock = 0;
    this.pan = 0;
    this.cut = true;
    this.setTags([]);
    this.layers(null);
  }

  /** Moves the picture up by a share of the screen, away from what the interface covers. */
  raise(lift: number): void {
    if (lift === this.lift) return;
    this.lift = lift;
    this.offset();
  }
  private lift = 0;
  private posing: { pair: 0 | 1; mood: number } = { pair: 1, mood: 0 };

  private offset(): void {
    const w = this.width;
    const h = this.height;
    if (this.lift) this.camera.setViewOffset(w, h, 0, this.lift * h, w, h);
    else this.camera.clearViewOffset();
  }

  /** Decision layers, or null to take them off. */
  layers(l: Layers | null): void {
    if (l) this.overlay.set(l);
    this.showing = l !== null;
    this.touched = performance.now();
  }
  private showing = false;

  setTags(tags: readonly Tag[]): void {
    const same = tags.length === this.tags.length && tags.every((t, i) => t.tone === this.tags[i]!.tag.tone && t.seat === this.tags[i]!.tag.seat);
    if (!same) {
      this.tagBox.replaceChildren();
      this.tags = tags.map((tag) => {
        const el = document.createElement('div');
        el.className = `tag ${tag.tone}`;
        el.append(document.createElement('span'), document.createElement('small'));
        this.tagBox.append(el);
        return { tag, el };
      });
    }
    this.tags.forEach((x, i) => {
      x.tag = tags[i]!;
      x.el.children[0]!.textContent = x.tag.text;
      x.el.children[1]!.textContent = x.tag.note ?? '';
    });
    this.touched = performance.now();
  }

  setInsets(top: number, bottom: number): void {
    if (Math.abs(top - this.insets.top) < 2 && Math.abs(bottom - this.insets.bottom) < 2) return;
    this.insets = { top, bottom };
    this.fitCamera();
  }

  readonly resize = (): void => {
    const w = (this.width = Math.max(1, this.canvas.clientWidth));
    const h = (this.height = Math.max(1, this.canvas.clientHeight));
    const ratio = Math.min(window.devicePixelRatio, [1, 1.5, 2][this.level]!);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.post.size(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h;
    this.offset();
    this.fitCamera();
  };

  private fitCamera(): void {
    this.rig = rigFor(this.width, this.height, this.insets.top, this.insets.bottom);
    this.touched = performance.now();
  }

  setQuality(level: number): void {
    this.level = level;
    this.hall.quality(level);
    this.post.soft = level > 0;
    this.resize();
  }

  // --- Input -----------------------------------------------------------------------------------

  private listen(canvas: HTMLCanvasElement): void {
    const ray = new THREE.Raycaster();
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const ground = (e: PointerEvent): { x: number; y: number } | null => {
      ray.setFromCamera(new THREE.Vector2((e.offsetX / this.width) * 2 - 1, 1 - (e.offsetY / this.height) * 2), this.camera);
      const p = ray.ray.intersectPlane(floor, hit);
      return p ? { x: p.x, y: -p.z } : null;
    };
    let grab: { what: 'target' | 'spot'; at: { x: number; y: number }; from: { x: number; y: number }; now: { x: number; y: number }; moved: boolean } | null = null;
    let swipe: { x: number; pan: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (this.mode === 'parade') {
        swipe = { x: e.clientX, pan: this.pan };
        return;
      }
      const l = this.overlayLayers;
      const p = this.frozen && l ? ground(e) : null;
      if (!p || !l) return;
      const what = p.y > 0 && l.ellipse ? 'target' : 'spot';
      const from = what === 'target' ? { x: l.ellipse!.x, y: l.ellipse!.y } : { ...l.goal };
      grab = { what, at: p, from, now: from, moved: false };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (swipe) this.pan = clamp(swipe.pan - (e.clientX - swipe.x) * 0.012, -2.4, 2.4);
      if (!grab || !this.frozen) return;
      const p = ground(e);
      if (!p) return;
      if (Math.hypot(p.x - grab.at.x, p.y - grab.at.y) > 0.2) grab.moved = true;
      if (!grab.moved) return;
      // The grab point does not matter, so a thumb never hides what it moves.
      grab.now = { x: grab.from.x + p.x - grab.at.x, y: grab.from.y + p.y - grab.at.y };
      this.touched = performance.now();
      this.on.drag?.(grab.what, grab.now.x, grab.now.y, false);
    });
    const release = (): void => {
      if (grab && this.frozen) {
        const to = grab.moved ? grab.now : grab.at;
        this.on.drag?.(grab.what, to.x, to.y, true);
      }
      grab = null;
      swipe = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', () => {
      grab = null;
      swipe = null;
    });
  }

  private get overlayLayers(): Layers | null {
    return this.showing ? this.overlay.current : null;
  }

  // --- The clock -------------------------------------------------------------------------------

  /** Film time at which the deciding ball is hit, or infinity. */
  private get climax(): number {
    const f = this.film;
    if (!f?.over || !this.play.drama) return Infinity;
    const finish = finishOf(f);
    return finish === 'doubleFault' || finish === 'confusion' ? Infinity : f.strokes.at(-1)!.at;
  }

  private advance(dt: number): void {
    const f = this.film;
    if (!f || this.frozen) return;
    const { freezeAt, speed, linger } = this.play;
    let rate = speed;
    if (freezeAt !== null) rate = Math.min(rate, clamp((freezeAt - this.t) / 0.4, 0.05, 1));
    if (this.since < 1) rate = Math.min(rate, 0.06 + (this.since / 0.55) ** 2);
    const c = this.t - this.climax;
    if (!this.still && c > -0.4 && c < 1) rate = Math.min(rate, 0.3 + 0.7 * smooth(Math.abs(c - 0.1) / 0.85 - 0.2));
    const before = this.t;
    this.t += dt * rate;
    if (freezeAt !== null && this.t >= freezeAt) {
      this.t = freezeAt;
      this.frozen = true;
    }
    this.report(f, before, this.t, rate < 0.7);
    if (this.frozen) this.on.freeze?.();
    if (!f.over) return;
    if (!this.told.over && this.t >= f.over.at) {
      this.told.over = true;
      this.on.over?.();
    }
    if (!this.told.end && this.t >= f.over.at + linger) {
      this.told.end = true;
      this.on.end?.();
    }
  }

  /** Tells the sound what was touched between two moments. */
  private report(f: Film, a: number, b: number, slow: boolean): void {
    f.strokes.forEach((s, i) => {
      if (a < s.at && b >= s.at) {
        this.chaser.shake = Math.max(this.chaser.shake, clamp((s.speed - 17) / 16, 0, 1));
        this.on.hit?.(s, slow);
      }
      const until = f.strokes[i + 1]?.at ?? Infinity;
      for (const m of s.path.marks) {
        const t = s.at + m.t;
        if (a < t && b >= t && t < until) this.on.mark?.(m, slow);
      }
    });
  }

  // --- The picture -----------------------------------------------------------------------------

  /** One step of the picture. `dt` is time on the clock. */
  step(dt: number): void {
    this.clock += dt;
    this.since += dt;
    shared.uTime.value += dt;
    this.advance(dt);
    const quick = this.cut || this.still;
    const chase = (a: number, b: number, k: number): number => (quick ? b : a + (b - a) * (1 - Math.exp(-k * dt)));
    const deciding = this.frozen && this.showing;
    this.calm = chase(this.calm, this.frozen ? 1 : 0, this.frozen ? 5 : 9);
    this.show = chase(this.show, deciding ? 1 : 0, deciding ? 3.6 : 14);
    this.top = chase(this.top, this.flat && this.mode === 'film' ? 1 : 0, 6);
    shared.uCalm.value = this.calm;
    if (this.mode === 'parade') this.drawParade(dt);
    else if (this.film) this.drawFilm(this.film, dt);
    this.placeTags();
    this.cut = false;
  }

  private drawParade(dt: number): void {
    const { ball } = this.hall;
    ball.visible = this.trail.mesh.visible = this.flash.visible = this.ring.visible = this.aimed.visible = false;
    shared.uCheer.value = 0;
    const eye = { x: Math.sin(this.clock * 0.4) * 1.5 + this.pan, y: 1.7, z: 10 };
    if (this.troupe.actors.length) this.troupe.parade(this.posing.pair, this.posing.mood, this.clock, dt, eye);
    const pan = this.pan + (this.still ? 0 : Math.sin(this.clock * 0.35) * 0.5);
    const { goal } = this.chaser;
    goal.pos.set(pan * 1.6, 1.5, 10.2);
    goal.look.set(pan * 0.2, 1.05, 2.5);
    goal.fov = 40;
    this.chaser.update(this.camera, dt, 5, this.cut, this.still);
    this.overlay.update(0, this.camera.position, 0);
    this.hall.update({ ball: eye, calm: 0, top: 0, camera: this.camera, glass: { age: 9, p: eye } });
  }

  private drawFilm(f: Film, dt: number): void {
    const { t } = this;
    const [, bx, by, bz] = ballAt(f, t);
    const ball = toScene(bx, by, bz);
    this.troupe.update(f, t, dt, ball, this.on.step);
    const i = strokeAt(f, t);
    const s = f.strokes[i];
    const age = s ? t - s.at : 9;

    // The ball grows a little in the high camera, so it never gets lost.
    const { ball: mesh } = this.hall;
    mesh.visible = true;
    mesh.position.set(ball.x, Math.max(ball.y, BALL * BALL_SCALE), ball.z);
    mesh.scale.setScalar(BALL_SCALE * (1 + 0.5 * this.calm + 0.4 * this.top));
    this.drawTrail(s ?? null, age);

    // Flashes where the ball touches racket, turf and glass.
    const k = clamp(1 - age / 0.16, 0, 1);
    this.flash.visible = k > 0;
    if (s && k > 0) {
      const p = toScene(s.contact.x, s.contact.y, s.contact.z);
      this.flash.position.set(p.x, p.y, p.z);
      this.flash.scale.setScalar(0.35 + (1 - k) * (0.6 + s.speed * 0.025));
      this.flash.material.opacity = k * 0.9;
    }
    let turf: Mark | undefined;
    let glass: Mark | undefined;
    for (const m of s?.path.marks ?? []) {
      if (m.t > age) break;
      if (m.on === 'turf') turf = m;
      if (m.on === 'glass') glass = m;
    }
    const q = turf ? clamp((age - turf.t) / 0.5, 0, 1) : 1;
    this.ring.visible = q < 1;
    if (turf && q < 1) {
      this.ring.position.set(turf.x, 0.03, -turf.y);
      this.ring.scale.setScalar(0.12 + 0.5 * Math.sqrt(q));
      this.ring.material.opacity = (1 - q) * 0.9;
    }

    const { target } = this;
    const down = s?.path.marks[0]?.t ?? Infinity;
    const fade = clamp(1 - (age - down) / 0.7, 0, 1);
    this.aimed.visible = target !== null && target.stroke === i && !this.frozen && fade > 0;
    if (target && this.aimed.visible) {
      this.aimed.position.set(target.x, 0.028, -target.y);
      this.aimed.material.opacity = 0.85 * fade;
    }

    const won = f.over ? t - f.over.at : -1;
    shared.uCheer.value = f.over ? clamp((won - 0.1) * 2.2, 0, 1) * clamp((3.2 - won) * 0.8, 0.15, 1) * (this.play.drama ? 1 : 0.5) : 0;
    this.aim(f, ball);
    const k2 = this.frozen ? 3.4 : this.since < 1.2 ? 7 : 5.5;
    this.chaser.update(this.camera, dt, k2, this.cut, this.still);
    this.overlay.update(this.show, this.camera.position, this.still ? 1 : 0.5 + 0.5 * Math.sin(this.clock * 3));
    this.hall.update({
      ball, calm: this.calm, top: this.top, camera: this.camera,
      glass: { age: glass ? age - glass.t : 9, p: glass ? toScene(glass.x, glass.y, glass.z) : ball },
    });
  }

  private drawTrail(s: Stroke | null, age: number): void {
    const { mesh } = this.trail;
    mesh.visible = s !== null && !this.frozen && age < s.path.dead + 1.2;
    if (!s || !mesh.visible) return;
    const span = Math.min(0.42, Math.max(0.001, age + 0.05));
    const points = Array.from({ length: TRAIL }, (_, i) => {
      const [, x, y, z] = ballOn(s.path, Math.max(0, age - span * (1 - i / (TRAIL - 1))));
      return new THREE.Vector3(x, Math.max(0.04, z), -y);
    });
    this.trail.set(points, this.camera.position, 0.16, true);
  }

  /** Points the camera: behind our side, higher when time stands still, low for a winner. */
  private aim(f: Film, ball: P3): void {
    const { goal } = this.chaser;
    const { rig } = this;
    const base = this.flat ? (this.frozen ? rig.top : rig.flat) : this.frozen ? rig.decide : rig.live;
    goal.pos.copy(base.pos);
    goal.look.copy(base.look);
    goal.fov = base.fov;
    if (this.flat || this.frozen) return;
    goal.pos.x += clamp(ball.x, -5, 5) * 0.35;
    goal.look.x += clamp(ball.x, -5, 5) * 0.22;
    goal.look.y += 0.5;
    const last = f.strokes.at(-1);
    if (this.still || !last || this.climax === Infinity || teamOf(last.hitter) !== 0 || f.over?.winner !== 0) return;
    // Our own winner: the camera drops in behind the one who hits it.
    const c = this.t - last.at;
    const above = last.contact.kind === Kind.Overhead || last.contact.kind === Kind.High;
    const hero = smooth((c + 1.0) / 0.4) * (1 - smooth((c - (above ? 1.05 : 0.75)) / 0.6));
    if (hero <= 0) return;
    const z = -last.contact.y;
    const x = last.contact.x;
    goal.pos.lerp(new THREE.Vector3(x * 0.25, 1.5, Math.min(z + 6, 12.5)), hero);
    goal.look.lerp(new THREE.Vector3(x * 0.7, above ? 2.1 : 1.1, z - 2.5), hero);
    goal.fov += (47 - goal.fov) * hero;
  }

  private placeTags(): void {
    const w = this.width;
    const h = this.height;
    const v = new THREE.Vector3();
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    // The target goes first; names make room for it.
    for (const { tag, el } of [...this.tags].sort((a, b) => Number(b.tag.at !== undefined) - Number(a.tag.at !== undefined))) {
      if (tag.seat !== undefined) v.copy(this.troupe.at(tag.seat)).setY(this.troupe.top(tag.seat));
      else v.set(tag.at!.x, tag.at!.y, tag.at!.z);
      v.project(this.camera);
      const on = this.mode === 'parade' ? smooth(this.clock * 2 - 0.6) : this.show;
      const half = el.offsetWidth / 2 + 4;
      const x = clamp(((v.x + 1) / 2) * w, half, w - half);
      const wish = ((1 - v.y) / 2) * h + (tag.dy ?? 0);
      const box = { x, w: el.offsetWidth + 4, h: el.offsetHeight + 2 };
      const near = placed.filter((o) => Math.abs(o.x - x) < (o.w + box.w) / 2);
      const free = (at: number): boolean => near.every((o) => at - box.h >= o.y - 0.5 || at <= o.y - o.h + 0.5);
      // Out of the way over the shortest distance, up or down.
      const y = [wish, ...near.flatMap((o) => [o.y - o.h, o.y + box.h])].sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish)).find(free) ?? wish;
      placed.push({ ...box, y });
      el.style.opacity = on.toFixed(2);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  draw(): void {
    this.renderer.info.reset();
    this.post.render(this.renderer, this.scene, this.camera, 0);
  }

  // --- The loop --------------------------------------------------------------------------------

  start(): void {
    if (this.running) return;
    this.running = true;
    this.setQuality(this.fixed ?? this.level);
    this.previous = performance.now();
    this.fps.since = this.previous;
    requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
  }

  private readonly loop = (now: number): void => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    // A frozen court hardly changes: after a moment it is drawn less often, to save the battery.
    const resting = this.frozen && now - this.touched > 1800;
    if (resting && now - this.lastDraw < 90) return;
    const dt = Math.min(0.05, (now - this.previous) / 1000);
    this.previous = now;
    this.lastDraw = now;
    this.step(resting ? Math.min(0.1, dt * 2) : dt);
    this.draw();
    this.measure(now, resting);
  };

  /** Steps down when the phone cannot keep up. */
  private measure(now: number, resting: boolean): void {
    const f = this.fps;
    if (resting) {
      f.frames = 0;
      f.since = now;
      return;
    }
    f.frames++;
    if (now - f.since < 1000) return;
    const rate = (f.frames * 1000) / (now - f.since);
    f.frames = 0;
    f.since = now;
    this.on.rate?.(rate);
    if (this.fixed !== null || document.hidden) return;
    f.slow = rate < 46 ? f.slow + 1 : Math.max(0, f.slow - 1);
    if (f.slow < 3 || this.level === 0) return;
    f.slow = 0;
    this.setQuality(this.level - 1);
    this.on.quality?.(this.level);
  }

  /** What one whole picture costs, mirrors and glow included. */
  info(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }
}
