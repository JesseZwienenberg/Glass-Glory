/**
 * Runs the picture: the clock of the film, the frozen moment, the camera, and what flies around
 * the ball. It draws what it is given and reports back; it never decides anything about the match.
 */
import * as THREE from 'three';
import { HOME_COURT, courtFor, type CourtId } from '../data/courts.ts';
import { GATE, HALF_WIDTH, teamOf } from '../sim/court.ts';
import { isOutside } from '../sim/movement.ts';
import { End } from '../sim/physics.ts';
import { intoNet, netSpot } from '../sim/shots.ts';
import type { Shout } from '../sim/formation.ts';
import { inPlay } from '../match/loose.ts';
import { downAfter, ballAt, ballOn, strokeAt, touchesOf, type Film, type Mark, type Path, type Stroke } from '../match/film.ts';
import type { Moment, Rerun } from '../match/replay.ts';
import { Restraint, TRICK_TEXT } from '../match/tricks.ts';
import { Chaser, FAR, eyesAt, headAt, inSight, lobAt, lookAside, lookRound, lookUp, pairAt, makeRoom, rigFor, roomFor, swing, swingTo, waiting, type Rig, type Room, type Shot } from './camera.ts';
import { closes, outOf, pauseAfter, pauseTo } from './between.ts';
import { knocks, shifted } from './bring.ts';
import { SLOW, paceOf, partAfter, rerun, scenesOf, widened, type Plain, type Scene } from './cinema.ts';
import { landsAt } from './dive.ts';
import { tumblesAt } from './tumble.ts';
import { LONG, doesFinger, overNet, pointed, swiped, tapped, type Spot, type Track } from './finger.ts';
import { fiveOf } from './five.ts';
import type { Look } from './figure.ts';
import { glowTexture, Ribbon, shared } from './fx.ts';
import { Guide, type Marks } from './guide.ts';
import { buildHall, type Hall } from './hall.ts';
import { STILL, TAPPED, offNet, type Dent } from './netting.ts';
import { follow } from './follow.ts';
import { Hands } from './hands.ts';
import { Opening, type Cues, type Showing } from './opening/opening.ts';
import { Orbit, type Scenery } from './orbit.ts';
import { Overlay, type Layers } from './overlay.ts';
import { Post } from './post.ts';
import { surround } from './solids.ts';
import { clamp, mix, smooth, toScene, type P3 } from './space.ts';
import { arrange, type Placed, type Rect, type Side } from './tags.ts';
import type { Take } from './trailer.ts';
import { Troupe, type Tapped } from './troupe.ts';
import { INDOORS, type Evening } from './weather.ts';

/** How far down the picture the crown of whoever is looked at in a row is, as a share of its height, when it isn't raised. */
export const CROWN = 0.33;
/** One pair poses, a point is played, or there is something to see before a match. */
export type Mode = 'parade' | 'film' | 'opening';
/** Where I look from. */
/** From behind and high, from behind as low as on television, behind my head, from above, and through my own eyes. */
export const VIEWS = ['behind', 'tv', 'head', 'above', 'eyes'] as const;
export type View = (typeof VIEWS)[number];
/** Who films a replay: a film crew that comes close, one of those views as in the rally, or a camera that I turn around the court myself. */
export type Watch = 'film' | View | 'free';

export interface Tag {
  /** Follows a player, or a fixed place on court. */
  seat?: number;
  at?: P3;
  text: string;
  note?: string;
  /** What this player is about to do to me. */
  warning?: string;
  tone: 'us' | 'them' | 'target' | 'note' | 'open' | 'weak';
  /** Room to keep free around a fixed place, in metres on the floor. */
  size?: number;
}

export interface Events {
  /** Time has come to a standstill for a decision. */
  freeze?: () => void;
  /** The ball is dead. */
  over?: () => void;
  /** The same moment, for whoever only listens: how that point went. Not in a replay. */
  point?: (f: Film) => void;
  /** The film has nothing more to show. A replay only says so when it runs `once`, and otherwise it starts over. */
  end?: () => void;
  /** The replay starts to show this, or null for what lies in between and comes by as it was. `last`: nothing special comes after it, and `end`: nothing at all. `first`: it starts here, or starts over. */
  again?: (m: Moment | null, last: boolean, end: boolean, first: boolean) => void;
  /** A finger starts to turn the camera of a replay: from now on `watch` is 'free'. */
  takes?: () => void;
  hit?: (s: Stroke, slow: boolean) => void;
  mark?: (m: Mark, slow: boolean) => void;
  /** A serve that clipped the tape comes down in the box, so it is played again. */
  let?: () => void;
  /** Somebody hits a trick shot in a point that matters. */
  trick?: (s: Stroke) => void;
  /** The ball is on its way to this seat, or to nobody (-1). */
  next?: (seat: number) => void;
  /** A running foot lands, with the speed of its owner. */
  step?: (x: number, y: number, speed: number, slow: boolean) => void;
  /** Somebody who dived or fell lands on the floor, in court coordinates. */
  fall?: (x: number, y: number, slow: boolean) => void;
  /** The hands of two partners meet, in court coordinates. */
  clap?: (x: number, y: number) => void;
  /** Between two points somebody hits the ball to the server, from here and this fast. */
  feed?: (seat: number, x: number, y: number, speed: number) => void;
  /** A finger taps on the court while the film runs. */
  tap?: () => void;
  /** The target is dragged during a decision, in court coordinates. `done` is true on release. */
  drag?: (x: number, y: number, done: boolean) => void;
  /** The browser has taken a finger away that had put down a target where there was none. */
  undrag?: () => void;
  /** A finger swipes while the film runs. Returns whether that counts. */
  swipe?: (what: Shout) => boolean;
  rate?: (fps: number) => void;
  quality?: (level: number) => void;
}

/** A point that is still being played: it goes along with the clock, and says when that stops. */
export interface Live {
  /** Film time at which something happens next. */
  readonly due: number;
  /** Film time at which time is going to stand still, as far as is known now, or null. */
  readonly pause: number | null;
  /** The clock has come to `t`. True when it has to stand still. */
  tick: (t: number) => boolean;
  /** The clock is about to go on from `t`. */
  drive: (t: number) => void;
}

export interface PlayOptions {
  from?: number;
  /** Film time at which to stop, or null to run to the end. */
  freezeAt?: number | null;
  /** Instead of that: a point that is made while it is being watched. */
  live?: Live | null;
  /** Playing speed. */
  speed?: number;
  /** Whether it is for real: the hall cheers, and somebody may show off. */
  drama?: boolean;
  /** With drama: whether they may do that in this point. */
  tricks?: boolean;
  /** Seconds to stay after the ball is dead. */
  linger?: number;
  /** Film time from which I have a say. What comes before that may have happened already, and then no stick waits for a thumb yet. */
  opens?: number;
  /** See `raise`. */
  lift?: number;
  /** The picture is mine although nobody waits for me: with the views that belong to one player. */
  mine?: boolean;
}

const BALL = 0.033;
const BALL_SCALE = 1.9;
const TRAIL = 26;
const FLASH = '#fff6c8';
/** Seconds of film between two decisions below which the camera stays where it is, and time wastes none on stopping and starting. */
const HOP = 1.2;
/** Seconds of film in which time comes to a standstill, and seconds on the clock in which it gets going again: just enough to see that it does. */
const STOPS = 0.1;
const STARTS = 0.16;
/** Pixels that a thumb has to move on the stick before the camera goes along, and how far it pulls the middle of it along. */
const DEAD = 9;
const STICK = 52;
/** Pixels that are drawn at most, unless one for each of the window is more: about those of a screen of 2560 by 1600. */
const MOST_PIXELS = 4.1e6;
/** How far apart two people of a row stand, in metres. */
const APART = { wide: 0.85, upright: 0.43 } as const;
/** Pixels from the right and the bottom of the screen to the middle of the stick when nobody touches it, and around that in which a thumb takes it. One that lands `beside` it can still swipe up or down. */
const STICK_HOME = { x: 78, y: 92, near: 76, beside: 100 };
/** Seconds that a swipe can still be seen after it has counted. */
const STREAK = 0.35;
/** How far the stick is tilted, from -1 to 1: with some rest in the middle, and gentle around it, so a thumb can also look a little aside. */
const tilted = (d: number): number => Math.sign(d) * clamp((Math.abs(d) - DEAD) / (STICK - DEAD), 0, 1) ** 1.4;
/** How quickly the camera goes along with it, and comes back when it is let go. */
const TURNING = 3.2;
/** Metres in front of me from which a place to stand for a lob would leave the picture of a low camera at the bottom. */
const BEHIND_ME = 1.6;
/** Degrees per second: how fast a low camera swings after a ball into the side fence, at most. */
const HEAD_SPEED = 220;
/** And how fast it turns to my partner after a point. */
const LOOK_SPEED = 100;
/** Degrees that the camera behind my head turns at the most to keep me in the picture when I am outside the court. */
const OUTSIDE = 60;
/** Seconds that a low camera looks ahead of a ball into the side fence, because it is always a little late. */
const AHEAD = 0.12;
/**
 * In a replay a low view turns to every stroke: at most so many degrees per second, so many seconds early (and it stays with a stroke
 * as long), and until it is so far from the middle, 1 being the edge. It never turns further from the net than `most`, and after the
 * last stroke than `past`: a winner that passes me would spin me around, and what is there to see is that it is gone.
 */
const BACK = { speed: 150, early: 0.2, edge: 0.4, most: 100, past: 70 } as const;
/** The same for whoever wants less movement. */
const BACK_STILL = { speed: 75, early: 0.4, edge: 0.6, most: 70, past: 50 } as const;
/** Seconds in which the picture goes dark before the pairs change ends or the match skips ahead, and in which it comes back. */
const DIP = { ends: 0.3, skips: 0.15, back: 0.4 } as const;
/** How dark it gets when a replay starts over: enough to see that it does, and no flash every few seconds. */
const BLINK = 0.6;
/** Seconds that a walk to the next point may take at most. Whoever has further to go walks faster. */
const APPROACH = 3;
/** The same when somebody still has to bring the ball to the server on the way. */
const BRINGS = 3;
/** How hard it sounds when they hit a ball that lies on the floor, in metres per second. */
const KNOCKS = 9;
/** How far from the middle of a low view the net is when I aim at it from their side: 1 is the edge. */
const TO_NET = 0.3;
/** From this height the place where I hit a ball has to be in the picture of the view from behind my head, in metres. */
const OVER_ME = 1.7;
/** What has to stay in it of myself. */
const CHEST = 1.3;
/** And how much of the circle around my target, in metres. */
const AROUND_IT = 0.8;
/** Seconds that a low camera still looks at my own side glass after the ball has touched it, and that it takes to come back from there. */
const OFF_GLASS = 0.08;
const GLIDES = 0.9;
/** Where a ball meets my own side glass first of all. */
const ownSide = (path: Path): Path['marks'][number] | null => {
  const first = path.marks[0];
  return first?.on === 'glass' && first.y < 0 && Math.abs(first.x) > HALF_WIDTH - 0.1 ? first : null;
};
/** The camera goes along with somebody beside the court by this many metres at most. The free floor ends at 6, and whoever runs out before the tap takes the ball almost there. */
const FURTHEST = 6.5;
/** And by this many to my side when I am there and the ball leaves over the other one. */
const OTHER_SIDE = 2;
/** Metres inside the gate in which somebody who comes back in still counts as outside. */
const IN_THE_GATE = 0.6;
/** Below this speed, in metres per second, a bounce leaves a fainter ring on the floor. */
const RINGS = 4;
/** From when on the ball of this film lies still because somebody stops it: then it touches nothing any more. */
const stopped = (f: Film): number => (f.over && pauseAfter(f)?.bring?.rests) ?? Infinity;
/** Pixels to swipe from the middle to the furthest angle: slowly, because it takes only a few degrees to see depth. */
const SWIPE = 300;
/** How much bigger the ring for my target is while there is no shot that goes with it. */
const WISH = 1.8;
/** How far the sign for turning goes along, in pixels. */
const SLIDE = 38;
/** Milliseconds after time has stopped in which a finger was still busy with the rally. */
const BUSY = 350;

/** Seconds on the clock in which the front page goes dark at the end of a moment, and how near something may come to its cameras, in metres. */
const FADES = 0.22;
const CLOSE_UP = 0.1;
/** Seconds of film that everybody has been moving for when a take starts, so that hair, clothes and feet have settled. */
const SETTLES = 0.7;

const straight = (): Record<View, number> => ({ behind: 0, tv: 0, head: 0, above: 0, eyes: 0 });

/** Where this ball has hit the net, for as long as the net still moves. */
function dentOf(s: Stroke, age: number): Dent | null {
  const m = s.path.marks.findLast((q) => q.on === 'net' && q.t <= age);
  if (!m || age - m.t > STILL) return null;
  // On the tape it is on neither side, and takes it along the way that it goes.
  const from = m.tape ? s.contact.y : ballOn(s.path, m.t)[2];
  return { x: m.x, y: m.z, speed: m.tape ? m.tape.off : m.speed, side: -Math.sign(from) || 1, age: age - m.t };
}

/** And where a racket was tapped into it. */
function tapDent(tap: Tapped | null, t: number): Dent | null {
  return tap && t >= tap.t && t - tap.t <= STILL ? { x: tap.at.x, y: tap.at.y, speed: TAPPED, side: Math.sign(tap.at.z), age: t - tap.t } : null;
}

export class Director {
  on: Events = {};
  mode: Mode = 'parade';
  view: View = 'behind';
  /** The seat that the views 'head' and 'eyes' belong to. */
  me = 0;
  /** Less movement: no shake, no gliding camera, no slow motion zoom. */
  still = false;
  /** Nothing of the court can be seen, so nothing is drawn. */
  covered = false;
  /** Pixels that the interface covers at the top and bottom during a decision. */
  insets = { top: 90, bottom: 240, left: 0, right: 0 };
  /** A wide window, and how many pixels on its left are a menu. */
  private shape = { wide: false, column: 0 };
  /** What the interface shows over the court. */
  taken: readonly Rect[] = [];
  t = 0;
  level = 2;
  /** Fixed quality from the settings, or null for automatic. */
  fixed: number | null = null;
  /** Where I aimed with this stroke of the film: stays on the turf until the ball comes down. */
  target: { x: number; y: number; stroke: number } | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.3, FAR);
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
  /** Of the picture, in pixels of the page. */
  width = 1;
  height = 1;
  private tags: { tag: Tag; el: HTMLElement; side: Side | null }[] = [];
  private rig: Rig;
  private film: Film | null = null;
  private play: Required<Omit<PlayOptions, 'lift'>> = { from: 0, freezeAt: null, live: null, speed: 1, drama: false, tricks: true, linger: 1.6, opens: 0, mine: false };
  private frozen = false;
  /** The last moment of this film at which time stood still. */
  private halted = -Infinity;
  /** On the way from one decision to the next. */
  private hop = false;
  private told = { over: false, end: false };
  /** There is a replay to come: nobody has to see them walk off the court first. Until the next film. */
  brief = false;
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
  /** A finger is moving the target. */
  private dragging = false;
  /** A finger is turning the camera. */
  private turning = false;
  /** Whether a finger at the bottom of the picture may do that. */
  turnable = true;
  /** The sign that shows where. */
  private readonly turner = document.createElement('div');
  /** When a rally stopped for me, on the clock of the browser. */
  private stopped = -Infinity;
  /** The finger that swipes: its way so far, and what that called out and when, on our own clock. One finger calls one thing. */
  private stroke: { id: number; track: Track[]; what: Shout | null; at: number; up: boolean; beside: boolean } | null = null;
  private readonly streak = document.createElement('div');
  /** The finger on the stick for the camera: where it went down, or where it pulled the middle to, and where it is now from there. */
  private peek: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private readonly eye = document.createElement('div');
  /** How far that has turned the camera by now: to the right and up, from -1 to 1. */
  private readonly gaze = { x: 0, y: 0 };
  /** What lies on the floor while the film runs, or null. */
  marks: Marks | null = null;
  private readonly guide = new Guide();
  private guiding = 0;
  private feet = [{ x: 0, y: 0 }, { x: 0, y: 0 }] as const;
  /** How far each view is turned, from -1 (seen from the left) to 1. */
  private turns: Record<View, number> = straight();
  /** The replay: all of its parts, which one of them is shown now, and that one. */
  private reel: readonly (Scene | Plain)[] = [];
  private nth = -1;
  private part: Scene | Plain | null = null;
  /** That part, when it is a moment with a camera of its own. */
  private get filming(): Scene | null {
    return this.watching === 'film' && this.part?.shoot ? this.part : null;
  }
  private watching: Watch = 'film';
  private readonly orbit = new Orbit();
  /** Whoever watches lets the film or the replay stand still. Until the next one starts. */
  paused = false;
  /** The replay runs slowly from beginning to end. */
  slowly = false;
  /** The replay comes by once and then it has ended. Until the next one starts. */
  once = false;
  private readonly hands = new Hands({
    watching: () => this.part !== null,
    takes: () => {
      if (this.watching !== 'free') {
        // From where the camera is now, so nothing jumps.
        this.orbit.take(this.chaser.now, new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), this.scenery(this.film!), this.camera.aspect);
        this.watching = 'free';
      }
      this.on.takes?.();
    },
    turn: (dx, dy) => {
      this.wake();
      this.orbit.turn(dx, dy);
    },
    zoom: (k) => this.orbit.zoom(k),
  });
  /** How many strokes of this film have been looked at for tricks. */
  private known = 0;
  private readonly restraint = new Restraint();
  /** The film that they walk to from where they are now, without a cut. */
  private onward: Film | null = null;
  /** How dark the picture is, from 0 to 1, and what follows when nothing can be seen any more. */
  private dark = 0;
  private leaving: (() => void) | null = null;
  private readonly veil = document.createElement('div');
  /** Says which trick it was. */
  private readonly banner = document.createElement('p');

  constructor(canvas: HTMLCanvasElement, tagBox: HTMLElement, court: CourtId = HOME_COURT) {
    this.court = court;
    this.tagBox = tagBox;
    this.banner.className = 'flourish';
    this.banner.append(document.createElement('strong'), document.createElement('span'));
    this.streak.className = 'streak';
    this.streak.append(document.createElement('i'));
    this.eye.className = 'stick';
    this.eye.append(document.createElement('i'));
    this.turner.className = 'turner';
    this.turner.append(document.createElement('i'));
    this.veil.className = 'veil';
    this.tagBox.append(this.veil, this.banner, this.turner, this.streak, this.eye);
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.camera.layers.enable(1);
    this.hall = buildHall(this.scene, this.renderer);
    this.evening();
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [1, 'rgba(255,255,255,0)']]), color: FLASH,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    }));
    this.flash.renderOrder = 13;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: FLASH, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 4;
    this.scene.add(this.hall.ball, this.trail.mesh, this.trail.start, this.flash, this.ring, this.aimed, this.overlay.group, this.guide.mesh);
    this.aimed.renderOrder = 4;
    this.rig = rigFor(1, 2, 100, 300);
    this.resize();
    new ResizeObserver(this.resize).observe(canvas);
    this.listen(canvas);
  }

  /** Somebody else in one seat, for a parade: in a match everybody comes on court together. */
  replace(seat: number, look: Look, left: boolean): void {
    this.troupe.replace(seat, look, left, (f) => this.hall.player(f));
    this.names[seat] = look.name;
  }

  cast(looks: readonly Look[], left: readonly boolean[]): void {
    this.troupe.cast(looks, left, (f) => this.hall.player(f));
    this.turns = straight();
    this.restraint.reset();
    this.names = looks.map((l) => l.name);
    this.cut = true;
  }
  private names: string[] = [];

  /** In what weather it is played, and with that also where. The wind on court comes with every film. */
  evening(e: Evening & { windX: number; windY: number } = { ...INDOORS, windX: 0, windY: 0 }): void {
    this.sky = e;
    this.settle();
    this.hall.weather.wind(e.windX, -e.windY);
  }

  /** The court I like to play on. */
  place(court: CourtId): void {
    if (court === this.court) return;
    this.court = court;
    this.settle();
    this.touched = performance.now();
  }
  private court: CourtId;
  private sky: Evening = INDOORS;

  private settle(): void {
    this.hall.evening(this.sky, courtFor(this.court, this.sky.indoor));
    this.post.grade(this.hall.grade);
    this.trail.solid(this.hall.day);
  }

  /**
   * Lets everybody walk to where this film starts, and says how many seconds before it that takes: at least `least`. When the point before
   * it has just been in the picture, they come from where they are now. Otherwise the picture comes back when they are nearly there.
   */
  approach(film: Film, least: number, follows: boolean): number {
    const { troupe } = this;
    const on = follows && this.flows;
    const now = on ? troupe.steps() : null;
    const places = troupe.places(film);
    const bring = on ? pauseAfter(this.film!)?.bring : null;
    const was = bring ? shifted(bring, -this.t) : null;
    const [so, most] = [(hurry: number) => pauseTo(places, now, film, hurry, was), was ? BRINGS : APPROACH];
    let pause = so(1);
    let needs = troupe.needs(film, pause.walk, pause.bring);
    if (needs > most) {
      pause = so(needs / most);
      needs = troupe.needs(film, pause.walk, pause.bring);
    }
    const takes = Math.max(least, needs);
    troupe.enter(film, pause.walk.starting(-takes), -takes, on, pause.bring && shifted(pause.bring, -takes));
    this.onward = on ? film : null;
    return takes;
  }

  /** Whether they can walk on to the next point from where they are now. Not after a replay, and not while somebody is still outside: the way back in is too long. */
  get flows(): boolean {
    const f = this.mode === 'film' ? this.film : null;
    return !!f?.next && !f.next.change && !this.part && this.t > fiveOf(f)!.at && !this.troupe.steps().some((p) => isOutside(p.x));
  }

  /** Shows something else, through the dark: everybody is somewhere else then, and nobody should see them jump. `held`: until then the film stands still. */
  skip(then: () => void, held = false): void {
    if (((this.mode === 'film' && this.film) || this.opening) && !this.covered) {
      this.leaving = then;
      this.held = held;
    } else then();
  }
  private held = false;

  /** Films what comes before a match with whoever is on court, until something else starts. It comes out of the dark. */
  open(showing: Showing, on: Cues): void {
    this.untone();
    this.closeOpening();
    const { renderer, scene, camera, hall, troupe, post } = this;
    this.mode = 'opening';
    this.film = null;
    this.onward = null;
    this.leaving = null;
    this.held = false;
    this.part = null;
    this.reel = [];
    this.marks = null;
    this.frozen = false;
    this.paused = false;
    this.calm = this.top = 0;
    this.dark = 1;
    this.raise(0);
    this.setTags([]);
    this.layers(null);
    this.banner.classList.remove('on');
    hall.turn(false);
    this.trail.mesh.visible = this.trail.start.visible = this.flash.visible = this.ring.visible = this.aimed.visible = false;
    this.overlay.update(0, camera.position);
    const { ball } = hall;
    ball.scale.setScalar(1);
    this.opening = new Opening({ renderer, scene, camera, hall, troupe, post, still: this.still, aspect: () => camera.aspect }, showing, on);
  }
  private opening: Opening | null = null;
  /** Seconds that the last picture took longer than a step may be: a clip with music can't wait for a slow phone. */
  private behind = 0;
  private closeOpening(): void {
    this.opening?.close();
    this.opening = null;
    this.cut = true;
  }

  /** Starts a film, or goes on with the same one after a decision. */
  roll(film: Film, o: PlayOptions = {}): void {
    this.known = 0;
    this.load(film, o);
    this.plan(film);
  }

  /**
   * The highlights behind the front page: these takes of one point, once, with the look of a film. The next film or anything else that is shown ends that. `make` gets
   * width by height of the picture.
   */
  trailer(film: Film, make: (aspect: number) => readonly Take[]): void {
    this.load(film, { from: 0 });
    this.takes = make(this.camera.aspect);
    this.once = true;
    this.watching = 'film';
    this.view = 'behind';
    this.tone();
    const { from } = this.takes[0]!;
    for (let t = Math.max(0, from - SETTLES); t < from; t += 0.05) {
      const [, x, y, z] = ballAt(film, t);
      this.troupe.update(film, t, 0.05, toScene(x, y, z));
    }
    this.begin([...this.takes]);
  }

  /** Nothing can be seen until something is shown. */
  blackout(): void {
    this.covered = true;
    this.leaving = null;
    this.dark = 1;
    this.veil.style.opacity = '1';
  }

  /** The takes of the front page while they are shown, and how much of their look this phone had to give up: first what is out of focus, then all of it. */
  private takes: readonly Take[] | null = null;
  private plainer = 0;
  private get take(): Take | null {
    return this.takes?.find((q) => q === this.part) ?? null;
  }

  private tone(): void {
    this.post.cinema(this.takes !== null && this.level > 0 && this.plainer < 2);
    this.post.blurs = this.level > 1 && this.plainer < 1;
  }

  /** Everything else has the look of the game. */
  private untone(): void {
    if (!this.takes) return;
    this.takes = null;
    this.tone();
  }

  private load(film: Film, o: PlayOptions): void {
    this.untone();
    const same = this.film === film && this.mode === 'film' && o.from === undefined;
    if (this.opening) this.closeOpening();
    const jumps = this.mode === 'film' && this.film !== null && this.onward !== film && !(o.freezeAt ?? null);
    this.hall.weather.wind(film.wind.x, -film.wind.y);
    this.play = { from: o.from ?? this.t, freezeAt: o.freezeAt ?? null, live: o.live ?? null, speed: o.speed ?? 1, drama: o.drama ?? false, tricks: o.tricks ?? true, linger: o.linger ?? 1.6, opens: o.opens ?? 0, mine: o.mine ?? false };
    this.film = film;
    this.surround(film);
    this.mode = 'film';
    this.leaving = null;
    this.held = false;
    this.asks = o.lift ?? 0;
    this.raise(this.shape.wide ? 0 : this.asks);
    this.told = { over: false, end: false };
    this.brief = false;
    this.once = false;
    this.part = null;
    this.reel = [];
    this.paused = false;
    if (!same) {
      this.t = this.play.from;
      this.halted = -Infinity;
      this.cut = this.onward !== film;
      this.since = 9;
      this.onward = null;
      if (this.hall.turn(film.swapped) || jumps) this.dark = 1;
    } else if (this.frozen) this.since = 0;
    const next = this.pause;
    this.hop = same && next !== null && next - this.t < HOP;
    this.frozen = false;
    this.layers(null);
  }

  /** Shows these moments of a film that is over again, slowly and from close by, over and over until something else comes, or only `once`. */
  replay(film: Film, moments: readonly Moment[], lift = 0, once = false): void {
    this.load(film, { from: 0, lift });
    this.once = once;
    this.begin(widened(film, scenesOf(film, moments, this.camera.aspect, this.still)));
  }

  /** The same for whoever asked for it: everything from stroke `from` on, with the ordinary camera in between. */
  rerun(film: Film, { moments, from }: Rerun, lift = 0): void {
    this.load(film, { from: 0, lift });
    this.begin(rerun(film, moments, from, this.camera.aspect, this.still));
  }

  private begin(parts: (Scene | Plain)[]): void {
    this.reel = parts;
    this.nth = -1;
    this.hands.clear();
    this.waits = null;
    this.turnTo(this.following);
  }

  /** Who films the replay. The film goes on from where it is. */
  get watch(): Watch {
    return this.watching;
  }
  set watch(watch: Watch) {
    if (watch === this.watching) return;
    this.watching = watch;
    this.cut = true;
  }

  /** Puts the free camera back to where it starts, or a view that is turned back to straight ahead. */
  reset(): void {
    if (this.watching === 'free') this.orbit.reset();
    else this.turns[this.shown] = 0;
    this.wake();
  }

  /** Lets a ball that nobody gets bounce off whatever stands around this court. */
  private surround(film: Film): void {
    surround(film, this.hall.around(film.swapped, true), this.t);
  }

  private scenery(film: Film): Scenery {
    return { film, t: this.t };
  }

  /** Somebody is busy with the picture, so it is drawn as often as it can be, also when it stands still. */
  wake(): void {
    this.touched = performance.now();
  }

  /** Which part of the replay comes next. It starts over when that is not further on. */
  private get following(): number {
    return partAfter(this.reel, this.nth, this.watching === 'film');
  }

  /** This is the last part, and nothing comes after it. */
  private get finishes(): boolean {
    return this.once && this.following <= this.nth;
  }

  private turnTo(i: number): void {
    const part = this.reel[i]!;
    const first = this.nth < 0 || i <= this.nth;
    const goesOn = !first && this.part?.to === part.from;
    const again = first && this.nth >= 0;
    this.nth = i;
    this.part = part;
    if (first) this.orbit.settle();
    // When no time goes by in between it is a cut and no more. Otherwise it goes through the dark.
    if (!goesOn) {
      this.t = part.from;
      // In a trailer one picture simply follows the other.
      if (first || !this.takes) this.dark = Math.max(this.dark, again ? BLINK : 1);
    }
    this.cut ||= !goesOn || this.watching === 'film';
    const rest = this.reel.slice(i + 1);
    this.on.again?.(part.shoot ? part.moment : part.of ?? null, !rest.some((s) => s.shoot), rest.length === 0, first);
  }

  /** There is room for a trick in the next point: they are kept rare. */
  get daring(): boolean {
    return this.restraint.room;
  }

  /** Film time at which time is going to stand still, or null. */
  private get pause(): number | null {
    const { live, freezeAt } = this.play;
    return live ? live.pause : freezeAt;
  }

  /** One pair at the net, facing the camera, or `all` four: the second pair behind the first. */
  parade(pair: 0 | 1, o: { mood?: number; lift?: number; solo?: boolean; near?: boolean; all?: boolean; row?: readonly (number | null)[] } = {}): void {
    this.untone();
    if (this.opening) this.closeOpening();
    this.mode = 'parade';
    this.posing = { pair, mood: o.mood ?? 0, solo: o.solo ?? false, near: o.near ?? false, all: o.all ?? false, row: o.row ? [...o.row] : null, apart: this.shape.wide ? APART.wide : APART.upright };
    this.goes = o.row ?? null;
    this.hall.turn(false);
    this.onward = null;
    this.leaving = null;
    this.dark = 0;
    this.asks = o.lift ?? 0;
    this.raise(this.shape.wide ? 0 : this.asks);
    this.film = null;
    this.part = null;
    this.reel = [];
    this.banner.classList.remove('on');
    this.marks = null;
    this.frozen = false;
    this.clock = 0;
    this.pan = 0;
    this.cut = true;
    this.setTags([]);
    this.layers(null);
  }

  /** Moves the picture up by a share of the screen, away from what the interface covers. In a wide window films and parades don't ask for it: a menu beside the court covers nothing at the bottom. */
  raise(lift: number): void {
    if (lift === this.lift) return;
    this.lift = lift;
    this.offset();
  }
  private lift = 0;
  /** And what the film or the parade of now asks for when the window is not wide. */
  private asks = 0;
  private posing: { pair: 0 | 1; mood: number; solo: boolean; near: boolean; all: boolean; row: (number | null)[] | null; apart: number } = { pair: 1, mood: 0, solo: false, near: false, all: false, row: null, apart: APART.upright };
  /** Where everybody in the row is going. */
  private goes: readonly (number | null)[] | null = null;
  /** How far a finger has pulled the row aside, in places. */
  pull = 0;

  /** The row moves to other places. Whoever was not in it comes from the side, and somebody in the middle is there at once when nobody goes past. */
  row(to: readonly (number | null)[]): void {
    const now = this.posing.row;
    if (!now) return;
    const went = to.flatMap((at, i) => (at !== null && now[i] != null ? [now[i]! - at] : []))[0] ?? 0;
    to.forEach((at, i) => { now[i] = at === null ? null : now[i] ?? (at ? 1.7 * at : went); });
    this.goes = to;
  }

  /** Where somebody is on the screen, from the crown to the feet, in pixels. */
  seenAt(seat: number): { x: number; top: number; feet: number } {
    const at = this.troupe.at(seat);
    const on = (y: number): THREE.Vector3 => new THREE.Vector3(at.x, y, at.z).project(this.camera);
    const [high, low] = [on(this.troupe.top(seat)), on(0)];
    return { x: ((high.x + 1) / 2) * this.width, top: ((1 - high.y) / 2) * this.height, feet: ((1 - low.y) / 2) * this.height };
  }

  /**
   * A small picture of somebody's face, in the light of this court. It has to be there already: see `faceThere` and `fetchHeads`. The whole picture is drawn for it once, with nobody
   * else in it, and right after that the next one of the court is drawn, so nobody sees that.
   */
  portrait(look: Look, left: boolean, ground: string, wide: number, tall: number): HTMLCanvasElement {
    const one = new Troupe();
    one.loose = false;
    one.cast([look], [left], (f) => this.hall.player(f));
    const eye = { x: 0.1, y: 1.75, z: 10 };
    for (const t of [0, 0.5, 1]) one.parade(0, 0, t, t ? 0.5 : 0, eye, { solo: true, near: true });
    const [own] = one.actors;
    const away = this.scene.children.filter((x) => x !== own!.entry.group && x.visible && !(x instanceof THREE.Light));
    for (const x of away) x.visible = false;
    const was = (this.scene.background as THREE.Color).getHex();
    (this.scene.background as THREE.Color).set(ground);
    const { crownY, eyeY } = own!.figure.dims;
    const camera = new THREE.PerspectiveCamera(20, this.width / this.height, 0.3, 30);
    camera.layers.enable(1);
    // The head fills the picture from a little above the crown to the collar.
    const high = (crownY - eyeY) * 3.3;
    const shown = Math.min(1, (this.width / this.height) * (tall / wide));
    camera.position.set(0, eyeY + 0.02, 2.9 + high / shown / 2 / Math.tan(THREE.MathUtils.degToRad(10)));
    camera.lookAt(0, crownY + 0.05 - high / 2, 2.9);
    camera.updateMatrixWorld();
    this.post.render(this.renderer, this.scene, camera, 0);
    const out = document.createElement('canvas');
    [out.width, out.height] = [wide, tall];
    const from = this.renderer.domElement;
    const h = from.height * shown;
    const w = (h * wide) / tall;
    const pen = out.getContext('2d')!;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, wide, tall);
    for (const x of away) x.visible = true;
    (this.scene.background as THREE.Color).setHex(was);
    own!.entry.leave();
    if (!this.covered) this.draw();
    return out;
  }

  private offset(): void {
    const w = this.width;
    const h = this.height;
    const up = this.lift * h;
    if (up || this.slid) this.camera.setViewOffset(w, h, -this.slid, up, w, h);
    else this.camera.clearViewOffset();
  }

  /** How far the picture has moved to the right, in pixels, out of the way of what stands on the left of a wide window. */
  private slid = 0;
  /** And how far the view of now asks for while I aim. */
  private clears = 0;

  private slide(dt: number): void {
    const to = Math.max(this.shape.column / 2, this.mode === 'film' && this.frozen && this.showing ? this.clears : 0);
    if (to === this.slid) return;
    const now = this.cut || Math.abs(to - this.slid) < 0.5 ? to : mix(this.slid, to, 1 - Math.exp(-6 * dt));
    this.slid = now;
    this.offset();
  }

  /** The window is wide or not, and a menu takes so many pixels on the left of it. */
  fitInto(wide: boolean, column: number): void {
    if (wide === this.shape.wide && column === this.shape.column) return;
    // A phone that turns on its side and back: on a menu they stand where they would have stood from the start.
    if (wide !== this.shape.wide) {
      this.lift = wide ? 0 : this.asks;
      this.posing.apart = wide ? APART.wide : APART.upright;
    }
    this.shape = { wide, column };
    this.slid = column / 2;
    this.offset();
    this.fitCamera();
  }

  /** Decision layers, or null to take them off. */
  layers(l: Layers | null): void {
    if (l) this.overlay.set(this.upTo(l));
    this.showing = l !== null;
    this.touched = performance.now();
  }
  /** No line goes on through what stands around this court. It does go past the lamps over it: whoever runs outside may still get to a ball there. */
  private upTo(l: Layers): Layers {
    const around = this.hall.around(this.film?.swapped ?? false, false);
    return { ...l, path: l.path && { ...l.path, dead: inPlay(l.path, around) }, beyond: l.beyond && l.incoming ? Math.min(l.beyond, inPlay(l.incoming, around)) : l.beyond };
  }
  private showing = false;
  private tagsStay = false;

  /** Tags show while time stands still. `always` is for who only watches. */
  setTags(tags: readonly Tag[], always = false): void {
    this.tagsStay = always;
    const same = tags.length === this.tags.length && tags.every((t, i) => t.tone === this.tags[i]!.tag.tone && t.seat === this.tags[i]!.tag.seat);
    if (!same) {
      for (const x of this.tags) x.el.remove();
      this.tags = tags.map((tag) => {
        const el = document.createElement('div');
        el.className = `tag ${tag.tone}`;
        el.append(document.createElement('span'), document.createElement('small'), document.createElement('em'));
        this.tagBox.append(el);
        return { tag, el, side: null };
      });
    }
    this.tags.forEach((x, i) => {
      x.tag = tags[i]!;
      x.el.children[0]!.textContent = x.tag.text;
      x.el.children[1]!.textContent = x.tag.note ?? '';
      x.el.children[2]!.textContent = x.tag.warning ?? '';
    });
    this.touched = performance.now();
  }

  /** Turns this view back to where it looks straight ahead. */
  straighten(): void {
    this.turns[this.shown] = 0;
    this.touched = performance.now();
  }

  setInsets(top: number, bottom: number, taken: readonly Rect[] = [], left = 0, right = 0): void {
    this.taken = taken;
    const was = this.insets;
    if (Math.abs(top - was.top) < 2 && Math.abs(bottom - was.bottom) < 2 && Math.abs(left - was.left) < 2 && Math.abs(right - was.right) < 2) return;
    this.insets = { top, bottom, left, right };
    this.fitCamera();
  }

  readonly resize = (): void => {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    // The phone is turned: where a finger was says nothing any more, and it would be taken for a swipe or move the target.
    if (w > h !== this.width > this.height) this.drop();
    this.width = w;
    this.height = h;
    // A large window on a sharp screen has many times the pixels of a phone.
    const ratio = Math.min(window.devicePixelRatio, [1, 1.5, 2][this.level]!, Math.max(1, Math.sqrt(MOST_PIXELS / (w * h))));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.post.size(Math.floor(w * ratio), Math.floor(h * ratio));
    this.camera.aspect = w / h;
    this.offset();
    this.fitCamera();
    // A new size empties the picture, and beside a menu the last one stays in sight.
    if (this.covered && this.shape.wide) this.draw();
  };

  private fitCamera(): void {
    this.rig = rigFor(this.width, this.height, this.insets.top, this.insets.bottom, this.shape.wide ? { column: this.shape.column, left: this.insets.left, right: this.insets.right } : null);
    this.touched = performance.now();
  }

  setQuality(level: number): void {
    this.level = level;
    this.hall.quality(level);
    this.post.soft = level > 0;
    this.troupe.loose = level > 0;
    this.tone();
    this.resize();
  }

  // --- Input -----------------------------------------------------------------------------------

  /** Forgets the fingers that are on the screen, and what they were busy with. */
  private drop: () => void = () => {};

  private listen(canvas: HTMLCanvasElement): void {
    const under = (e: PointerEvent): [number, number] => [(e.offsetX / this.width) * 2 - 1, 1 - (e.offsetY / this.height) * 2];
    // Seen from eye height a pixel up is metres away, so there the finger sets the pace.
    let pressed = { x: 0, y: 0 };
    /** The finger that aims or turns the camera. */
    let finger = -1;
    const fromEyes = (e: PointerEvent, from: Spot): Spot => {
      const { elements: m } = this.camera.matrixWorld;
      const flat = Math.hypot(m[8]!, m[10]!);
      const ahead = { x: -m[8]! / flat, z: -m[10]! / flat };
      const away = (from.x - m[12]!) * ahead.x + (-from.y - m[14]!) * ahead.z;
      const metre = (Math.max(1, away) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 2) / this.height;
      const side = (e.clientX - pressed.x) * metre;
      const up = (pressed.y - e.clientY) * 0.06;
      return { x: from.x + side * m[0]! + up * ahead.x, y: from.y - side * m[2]! - up * ahead.z };
    };
    /** How many pixels a finger is away from a circle on the floor. */
    const offBy = (e: PointerEvent, at: Spot, radius: number): number => {
      const pixel = (x: number): THREE.Vector3 => {
        const p = new THREE.Vector3(x, 0, -at.y).project(this.camera);
        return p.set(((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height, p.z);
      };
      const c = pixel(at.x);
      return !(c.z <= 1) ? Infinity : Math.hypot(e.offsetX - c.x, e.offsetY - c.y) - Math.abs(pixel(at.x + radius).x - c.x);
    };
    /** `tap` is where a touch without a move puts the target, and `was` where it goes back to when the browser takes the finger away. */
    let grab: { turns: boolean; tap: Spot | null; was: Spot | null; from: Spot; at: Spot | null; now: Spot; moved: boolean; turn: number } | null = null;
    let swipe: { x: number; pan: number } | null = null;
    const letGo = (): void => {
      finger = -1;
      grab = null;
      swipe = null;
      this.dragging = this.turning = false;
    };
    /** The finger was taken away from me: the target goes back to where it was. */
    const takeBack = (): void => {
      if (grab?.moved && !grab.turns && this.frozen) {
        if (grab.was) this.on.drag?.(grab.was.x, grab.was.y, false);
        else this.on.undrag?.();
      }
      letGo();
    };
    /** The thumb on the stick has moved. */
    const drag = (s: { x: number; y: number; dx: number; dy: number }, e: PointerEvent): void => {
      s.dx = e.offsetX - s.x;
      s.dy = e.offsetY - s.y;
      const long = Math.hypot(s.dx, s.dy);
      // The middle comes along, so turning back is always a short way.
      if (long <= STICK) return;
      s.x += s.dx * (1 - STICK / long);
      s.y += s.dy * (1 - STICK / long);
      s.dx *= STICK / long;
      s.dy *= STICK / long;
    };
    /** The rally runs, and this finger looks around or swipes. */
    const busy = (e: PointerEvent): boolean => {
      if (this.peek?.id === e.pointerId) {
        drag(this.peek, e);
        return true;
      }
      const s = this.stroke;
      if (!s || s.up || s.id !== e.pointerId) return false;
      s.track.push({ x: e.offsetX, y: e.offsetY, t: e.timeStamp });
      if (s.what !== null || !this.listens) return true;
      const what = swiped(s.track);
      const { x, y } = s.track[0]!;
      if (s.beside && (what === null || what === 'swap')) {
        // This thumb was looking for the stick.
        if (Math.hypot(e.offsetX - x, e.offsetY - y) < LONG || this.peek || this.frozen) return true;
        this.stroke = null;
        this.peek = { id: e.pointerId, x, y, dx: 0, dy: 0 };
        drag(this.peek, e);
      } else if (what && this.on.swipe!(what)) Object.assign(s, { what, at: this.clock });
      return true;
    };
    /** A finger comes down while the rally runs: on the stick it looks around, and anywhere else it is about to swipe. */
    const begin = (e: PointerEvent): boolean => {
      if (!this.listens) return false;
      canvas.setPointerCapture(e.pointerId);
      const { offsetX: x, offsetY: y } = e;
      const off = this.frozen ? Infinity : Math.hypot(x - this.width + STICK_HOME.x, y - this.height + STICK_HOME.y);
      if (off < STICK_HOME.near) this.peek ??= { id: e.pointerId, x, y, dx: 0, dy: 0 };
      else this.stroke = { id: e.pointerId, track: [{ x, y, t: e.timeStamp }], what: null, at: 0, up: false, beside: off < STICK_HOME.beside };
      return true;
    };
    this.hands.on(canvas);
    canvas.addEventListener('pointerdown', (e) => {
      if (this.part) return;
      // The first finger on the screen: whatever we still think is there has gone without telling.
      if (e.isPrimary) {
        letGo();
        this.peek = null;
      }
      if (begin(e)) return;
      if (finger >= 0 || (this.frozen && performance.now() - this.stopped < BUSY)) return;
      finger = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      pressed = { x: e.clientX, y: e.clientY };
      if (this.mode === 'parade') {
        swipe = { x: e.clientX, pan: this.pan };
        return;
      }
      const l = this.frozen && this.on.drag ? this.overlayLayers : null;
      const target = l?.ellipse ?? l?.wish ?? null;
      const aims = target !== null || l?.wish === null;
      const at = aims ? pointed(this.camera, ...under(e)) : null;
      const off = target ? offBy(e, target, Math.min(1, l!.ellipse?.long ?? 0)) : aims ? Infinity : null;
      const does = doesFinger(off, at, e.offsetY, this.height, this.insets.bottom);
      if (does === 'nothing' || (does === 'turn' && !this.turnable)) return;
      const tap = does !== 'turn' && overNet(at) ? at : null;
      const was = target && { x: target.x, y: target.y };
      const from = does === 'bring' ? at! : was ?? { x: 0, y: 0 };
      grab = { turns: does === 'turn', tap, was, from, at, now: from, moved: does === 'bring', turn: this.turns[this.shown] };
      if (does !== 'bring') return;
      this.dragging = true;
      this.on.drag!(from.x, from.y, false);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (busy(e) || e.pointerId !== finger) return;
      if (swipe) this.pan = clamp(swipe.pan - (e.clientX - swipe.x) * 0.012, -2.4, 2.4);
      if (!grab) return;
      this.touched = performance.now();
      if (grab.turns) {
        const dx = e.clientX - pressed.x;
        if (Math.hypot(dx, e.clientY - pressed.y) > 8) grab.moved = true;
        if (!grab.moved) return;
        this.turning = true;
        const { shown } = this;
        const turn = clamp(grab.turn + (this.way * dx) / SWIPE, -1, 1);
        this.turns[shown] = Math.abs(turn) < 0.06 ? 0 : turn;
        return;
      }
      if (!this.frozen) return;
      // The grab point does not matter, so a thumb never hides what it moves.
      const p = this.low ? null : pointed(this.camera, ...under(e));
      if (this.low) grab.now = fromEyes(e, grab.from);
      else if (p && grab.at) grab.now = { x: grab.from.x + p.x - grab.at.x, y: grab.from.y + p.y - grab.at.y };
      if (Math.hypot(grab.now.x - grab.from.x, grab.now.y - grab.from.y) > 0.2) grab.moved = true;
      if (!grab.moved) return;
      this.dragging = true;
      this.on.drag?.(grab.now.x, grab.now.y, false);
    });
    // Otherwise the browser takes a quick drag for a throw, and the tap that follows only stops that: "Play" would do nothing.
    canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    /** A finger that was busy with the rally is gone. */
    const lift = (e: PointerEvent): boolean => {
      const { peek, stroke } = this;
      if (peek?.id === e.pointerId) this.peek = null;
      else if (stroke?.id === e.pointerId && !stroke.up) stroke.up = true;
      else return false;
      return true;
    };
    canvas.addEventListener('pointerup', (e) => {
      // A quick finger is gone before it has told all of its way.
      busy(e);
      const s = this.stroke;
      const taps = s !== null && !s.up && s.id === e.pointerId && s.what === null && this.listens && tapped(s.track);
      const lifts = lift(e);
      if (taps) this.on.tap?.();
      if (lifts || e.pointerId !== finger) return;
      if (grab && this.frozen) {
        if (!grab.moved) {
          if (grab.tap) this.on.drag?.(grab.tap.x, grab.tap.y, true);
        } else if (!grab.turns) this.on.drag?.(grab.now.x, grab.now.y, true);
      }
      letGo();
    });
    canvas.addEventListener('pointercancel', (e) => {
      if (!lift(e) && e.pointerId === finger) takeBack();
    });
    this.drop = () => {
      takeBack();
      this.peek = this.stroke = null;
      this.hands.clear();
    };
  }

  /** Time stands still to tell about swiping, so a finger may do that right away. */
  invites = false;
  /** A rally runs, and I have a say in it. */
  private get listens(): boolean {
    return this.mode === 'film' && (!this.frozen || this.invites) && this.play.live !== null && this.on.swipe !== undefined;
  }

  private get overlayLayers(): Layers | null {
    return this.showing ? this.overlay.current : null;
  }

  // --- The clock -------------------------------------------------------------------------------

  private advance(dt: number): void {
    const f = this.film;
    if (!f || this.frozen || this.held) return;
    if (this.part) {
      this.repeat(f, this.part, dt);
      return;
    }
    if (this.paused) return;
    const { live, speed, linger } = this.play;
    live?.drive(this.t);
    this.plan(f);
    const freezeAt = this.pause;
    // The speed of a rally is for the ball. What they do before and after it is as quick as in real life, or quicker when the rally is.
    const serve = f.strokes[0]?.at ?? Infinity;
    let rate = mix(speed, Math.max(1, speed), smooth(Math.max((serve - this.t) / 0.3, f.over ? (this.t - f.over.at - 0.2) / 0.6 : 0)));
    if (freezeAt !== null) rate = Math.min(rate, speed * clamp((freezeAt - this.t) / STOPS, 0.3, 1));
    if (this.since < STARTS) rate = Math.min(rate, speed * (0.1 + 0.9 * (this.since / STARTS) ** 2));
    const before = this.t;
    this.t += dt * rate;
    if (live) {
      while (!this.frozen && live.due <= this.t) {
        const at = Math.max(before, live.due);
        this.frozen = live.tick(live.due);
        if (this.frozen) {
          this.t = at;
          this.stopped = performance.now();
        }
      }
    } else if (freezeAt !== null && this.t >= freezeAt) {
      this.t = freezeAt;
      this.frozen = true;
    }
    if (this.frozen) this.halted = this.t;
    this.report(f, before, this.t, rate < 0.7 * speed);
    if (this.frozen) this.on.freeze?.();
    if (!f.over) return;
    if (!this.told.over && this.t >= f.over.at) {
      this.told.over = true;
      this.on.point?.(f);
      this.on.over?.();
    }
    // Nobody is cut off halfway a high five.
    if (this.told.over && !this.told.end && this.t >= closes(f, linger, this.brief)) {
      this.told.end = true;
      this.on.end?.();
    }
  }

  /** The clock of a replay. After the last part it starts over, because whoever watches decides when it has been enough, unless nobody has to. */
  private repeat(f: Film, part: Scene | Plain, dt: number): void {
    if (this.paused) return;
    const before = this.t;
    const { filming } = this;
    const pace = this.take ? this.take.pace(before) : this.slowly ? SLOW : filming ? paceOf(filming, before) : 1;
    this.t += dt * pace;
    this.report(f, before, this.t, pace < 0.7);
    if (this.t < part.to) return;
    if (!this.finishes) this.turnTo(this.following);
    else if (!this.told.end) {
      this.told.end = true;
      this.on.end?.();
    }
  }

  /** Tricks are kept rare, again after every new stroke. */
  private plan(f: Film): void {
    if (this.known === f.strokes.length) return;
    this.known = f.strokes.length;
    this.restraint.hold(f, this.play.drama && this.play.tricks);
  }

  /** Names the trick that is being played, while it can be seen. */
  private announce(f: Film): void {
    const s = this.play.drama && !this.frozen ? f.strokes.find((x) => x.trick && x.at > this.halted && this.t > x.at - 0.05 && this.t < x.at + 0.75) : undefined;
    this.banner.classList.toggle('on', s !== undefined);
    if (!s) return;
    this.banner.firstElementChild!.textContent = TRICK_TEXT[s.trick!].name;
    this.banner.lastElementChild!.textContent = this.names[s.hitter] ?? '';
  }

  /** Tells the sound what was touched between two moments. */
  private report(f: Film, a: number, b: number, slow: boolean): void {
    this.surround(f);
    f.strokes.forEach((s, i) => {
      if (a < s.at && b >= s.at) {
        if (!this.filming && !this.roams) this.chaser.shake = Math.max(this.chaser.shake, clamp((s.speed - 17) / 16, 0, 1));
        this.on.hit?.(s, slow);
        if (s.trick && this.play.drama) this.on.trick?.(s);
        this.on.next?.(f.strokes[i + 1]?.hitter ?? f.pending?.hitter ?? -1);
      }
      const falls = downAfter(f, s);
      const lands = s.contact.dive > 0 ? s.at + landsAt(s.contact.z) : falls ? s.at + tumblesAt(falls) : Infinity;
      if (a < lands && b >= lands) {
        const { x, z } = this.troupe.at(s.hitter);
        this.on.fall?.(x, -z, slow);
      }
      const until = f.strokes[i + 1]?.at ?? stopped(f);
      for (const m of touchesOf(s.path)) {
        const t = s.at + m.t;
        if (a >= t || b < t || t >= until) continue;
        this.on.mark?.(m, slow);
        if (s.end === End.Let && m === s.path.marks.find((q) => q.on === 'turf')) this.on.let?.();
      }
    });
    // Whoever taps a racket into the net for a ball that was too good is heard as well.
    const tap = this.troupe.tapped(f);
    if (tap && a < tap.t && b >= tap.t) this.on.mark?.({ t: tap.t, x: tap.at.x, y: -tap.at.z, z: tap.at.y, on: 'net', speed: TAPPED }, slow);
    const five = fiveOf(f);
    if (five && a < five.at && b >= five.at) this.on.clap?.(five.hands.x, -five.hands.z);
    const bring = this.troupe.bringing(f, b);
    if (!bring) return;
    const { flight, seat, film, since, rests } = bring;
    if (flight?.how === 'send' && a < flight.hit && b >= flight.hit) this.on.feed?.(seat, flight.from.x, -flight.from.z, Math.hypot(flight.at.x - flight.from.x, flight.at.z - flight.from.z) / (flight.there - flight.hit));
    for (const t of knocks(bring)) if (a < t && b >= t) this.on.feed?.(seat, bring.ball.x, -bring.ball.z, KNOCKS);
    // The old ball may still bounce when the next film has begun.
    const s = film.strokes.at(-1);
    if (film !== f && s) for (const m of touchesOf(s.path)) {
      const t = s.at + m.t - since;
      if (a < t && b >= t && t < rests) this.on.mark?.(m, slow);
    }
  }

  // --- The picture -----------------------------------------------------------------------------

  /** One step of the picture. `dt` is time on the clock. */
  step(dt: number): void {
    this.clock += dt;
    this.since += dt;
    shared.uTime.value += dt;
    this.advance(dt);
    this.dim(dt);
    const quick = this.cut || this.still;
    const chase = (a: number, b: number, k: number): number => (quick ? b : a + (b - a) * (1 - Math.exp(-k * dt)));
    const deciding = this.frozen && this.showing;
    this.calm = chase(this.calm, this.frozen ? 1 : 0, this.frozen ? 7 : 12);
    this.show = chase(this.show, deciding ? 1 : 0, deciding ? 3.6 : 14);
    this.top = chase(this.top, this.from === 'above' && this.mode === 'film' && !this.filming ? 1 : 0, 6);
    const { gaze } = this;
    const peek = this.listens ? this.peek : null;
    gaze.x = chase(gaze.x, peek ? tilted(peek.dx) : 0, TURNING);
    gaze.y = chase(gaze.y, peek ? tilted(-peek.dy) : 0, TURNING);
    shared.uCalm.value = this.calm;
    this.hall.weather.update(dt, this.frozen ? 1 : 0, this.still);
    if (this.mode === 'parade') this.drawParade(dt);
    else if (this.opening) this.opening.step(dt, this.behind);
    else if (this.film) this.drawFilm(this.film, dt);
    this.slide(dt);
    this.drawGuide(chase);
    this.drawFingers();
    this.drawTurner();
    this.placeTags();
    this.cut = false;
  }

  /** Goes dark when they have left the court to change ends, when the match skips ahead or at the end of a replay, and comes back when they are where it goes on. */
  private dim(dt: number): void {
    const f = this.mode === 'film' ? this.film : null;
    const { part } = this;
    const leaves = this.takes ? (this.finishes && part ? smooth((this.t - part.to) / FADES + 1) : 0) : part ? (this.following > this.nth || this.once ? 0 : BLINK * smooth((this.t - part.to + DIP.skips) / DIP.skips))
      : f?.next?.change && this.told.over && !this.brief ? smooth((this.t - closes(f, this.play.linger) + DIP.ends) / DIP.ends) : 0;
    this.dark = Math.max(leaves, this.dark + (this.leaving ? dt / DIP.skips : -dt / DIP.back));
    if (this.leaving && this.dark >= 1) {
      const then = this.leaving;
      this.leaving = null;
      this.held = false;
      then();
    }
    this.veil.style.opacity = smooth(this.dark).toFixed(2);
  }

  /** The marks on the floor, while the film runs. */
  private drawGuide(chase: (a: number, b: number, k: number) => number): void {
    const { marks } = this;
    // While time stands still the ring only says which one I am. From my own place I know that.
    const seen = this.mode === 'film' && !this.filming && marks !== null && !(this.frozen && this.close);
    this.guiding = chase(this.guiding, seen ? 1 : 0, 10);
    if (seen) {
      this.feet.forEach((at, i) => {
        const { x, z } = this.troupe.at(this.me ^ i);
        Object.assign(at, { x, y: -z });
      });
    }
    // On its way out the ring stays where it was.
    this.guide.update(this.guiding, marks, ...this.feet, this.t, chase);
  }

  /** The camera is turned with the stick, or on its way back. */
  private get looking(): boolean {
    return Math.abs(this.gaze.x) + Math.abs(this.gaze.y) > 0.01;
  }

  /** The stick for the camera, and the streak of a swipe that has just counted. */
  private drawFingers(): void {
    const { eye, peek, stroke, streak } = this;
    // Before a point what is at stake stands there. A thumb may already come down.
    const on = this.listens && !this.frozen && !this.told.over && (peek !== null || this.t >= this.play.opens);
    eye.classList.toggle('on', on);
    eye.classList.toggle('rest', on && peek === null);
    if (on) {
      const { x, y, dx, dy } = peek ?? { x: this.width - STICK_HOME.x, y: this.height - STICK_HOME.y, dx: 0, dy: 0 };
      eye.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      (eye.firstElementChild as HTMLElement).style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    }
    const fresh = stroke !== null && stroke.what !== null && this.clock - stroke.at < STREAK;
    streak.classList.toggle('on', fresh);
    if (!fresh) return;
    const [from, to] = [stroke.track[0]!, stroke.track.at(-1)!];
    streak.style.width = `${Math.hypot(to.x - from.x, to.y - from.y).toFixed(1)}px`;
    streak.style.transform = `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px) rotate(${Math.atan2(to.y - from.y, to.x - from.x).toFixed(3)}rad)`;
  }

  /** What the finger is on comes along when it turns the camera: around the court the near side does, from my own place all of it. */
  private get way(): 1 | -1 {
    return this.shown === 'head' || this.shown === 'eyes' ? 1 : -1;
  }

  /** The sign at the bottom of the picture: here a finger turns the camera. */
  private drawTurner(): void {
    const on = this.mode === 'film' && this.frozen && this.showing && this.turnable;
    this.turner.classList.toggle('on', on);
    if (!on) return;
    this.turner.classList.toggle('held', this.turning);
    this.turner.style.transform = `translate(${this.slid.toFixed(1)}px, ${(this.height - this.insets.bottom).toFixed(1)}px)`;
    (this.turner.firstElementChild as HTMLElement).style.transform = `translateX(${(this.way * this.turns[this.shown] * SLIDE).toFixed(1)}px)`;
  }

  private drawParade(dt: number): void {
    const { ball } = this.hall;
    ball.visible = this.trail.mesh.visible = this.trail.start.visible = this.flash.visible = this.ring.visible = this.aimed.visible = false;
    shared.uCheer.value = 0;
    const eye = { x: Math.sin(this.clock * 0.4) * 1.5 + this.pan, y: 1.7, z: 10 };
    if (this.troupe.actors.length) this.troupe.parade(this.posing.pair, this.posing.mood, this.clock, dt, eye, this.posing);
    const pan = this.pan + (this.still ? 0 : Math.sin(this.clock * 0.35) * 0.5);
    const { goal } = this.chaser;
    // Near is for looking somebody in the face.
    const { near, pair, all, row } = this.posing;
    if (row) return this.drawRow(dt);
    const crown = this.troupe.actors[pair * 2]?.figure.dims.crownY ?? 1.8;
    goal.pos.set(pan * (near ? 0.6 : 1.6), near ? crown - 0.16 : 1.5, near ? 5.3 : 10.2);
    goal.look.set(pan * 0.2, near ? crown - 0.3 : 1.05, 2.5);
    if (all) {
      goal.pos.set(pan * 0.7, 2.8, 7);
      goal.look.set(pan * 0.15, 1.1, 2);
    }
    goal.fov = 40;
    this.standing(dt, eye, 5);
  }

  /** The camera of a parade gets to where it goes. */
  private standing(dt: number, eye: { x: number; y: number; z: number }, quick: number): void {
    this.chaser.update(this.camera, dt, quick, this.cut, this.still);
    this.hall.net(null);
    this.overlay.update(0, this.camera.position);
    this.hall.update({ ball: eye, calm: 0, top: 0, camera: this.camera, glass: { age: 9, p: eye }, beside: 0, roams: false, crew: false });
  }

  /** One of a row, from the chest up, and the ones next to them at the edges. */
  private drawRow(dt: number): void {
    const row = this.posing.row!;
    const k = this.still || this.cut ? 1 : 1 - Math.exp(-(this.pull ? 30 : 11) * dt);
    this.goes?.forEach((at, i) => { if (at !== null && row[i] !== null) row[i] = row[i]! + (at + this.pull - row[i]!) * k; });
    const mid = this.goes?.indexOf(0) ?? -1;
    const { crownY, eyeY } = this.troupe.actors[Math.max(0, mid)]!.figure.dims;
    const { goal } = this.chaser;
    goal.pos.set(0, eyeY, 5);
    // Everybody has their crown at the same height: see `CROWN`.
    goal.look.set(0, crownY - (0.5 - CROWN) * 2 * Math.tan(THREE.MathUtils.degToRad(16)) * 2.1, 2.9);
    goal.fov = 32;
    this.standing(dt, { x: 0, y: 1.7, z: 10 }, 9);
  }

  private drawFilm(f: Film, dt: number): void {
    const { t } = this;
    // Also when I choose another court while time stands still.
    this.surround(f);
    const { filming } = this;
    this.announce(f);
    const [, bx, by, bz] = ballAt(f, t);
    const ball = toScene(bx, by, bz);
    this.troupe.update(f, t, dt, ball, this.on.step);
    // Nobody sees their own back through their own eyes, and nobody sees the inside of a head.
    const self = this.troupe.actors[this.me];
    if (self) self.entry.group.visible = !this.inMyHead();
    const i = strokeAt(f, t);
    const s = f.strokes[i];
    const age = s ? t - s.at : 9;

    // The ball grows a little in the high camera, so it never gets lost. From close by it doesn't need to.
    const { ball: mesh } = this.hall;
    const held = this.troupe.held(f, t, ball);
    const brought = this.troupe.brought(f, t);
    const seen = brought ?? held;
    const size = BALL_SCALE * (filming ? 0.8 : this.roams ? mix(0.8, 1, smooth((this.orbit.away - 5) / 8)) : 1 + 0.5 * this.calm + 0.4 * this.top);
    mesh.position.set(seen.x, Math.max(seen.y, BALL * BALL_SCALE), seen.z);
    const dent = (s ? dentOf(s, age) : null) ?? tapDent(this.troupe.tapped(f), t);
    this.hall.net(dent);
    offNet(mesh.position, BALL * size, dent);
    // When nobody can bring it to the server it is left behind, and the server takes another one out of a pocket.
    const pocket = brought ? 0 : Math.max(this.troupe.pocketed(f, t), f.next ? smooth((t - fiveOf(f)!.at - 0.3) / 0.5) : 0);
    mesh.visible = pocket < 1;
    mesh.scale.setScalar(size * (1 - pocket));
    this.drawTrail(s ?? null, age, BALL * size, dent);

    // Flashes where the ball touches racket, turf and glass.
    const k = clamp(1 - age / 0.16, 0, 1);
    this.flash.visible = k > 0;
    if (s && k > 0) {
      const p = toScene(s.contact.x, s.contact.y, s.contact.z);
      this.flash.position.set(p.x, p.y, p.z);
      this.flash.scale.setScalar((0.3 + (1 - k) * (0.25 + s.speed * 0.012)) * (filming ? 0.7 : 1));
      this.flash.material.opacity = k * k * 0.85;
    }
    let turf: Mark | undefined;
    let glass: Mark | undefined;
    let wire = false;
    const until = s && !f.strokes[i + 1] ? Math.min(age, stopped(f) - s.at) : age;
    for (const m of s ? touchesOf(s.path) : []) {
      if (m.t > until) break;
      if (m.thing) continue;
      // The ring also shows on the fence, when that holds the ball, and on the net.
      if (m.on === 'turf' || m.on === 'net' || m.held) [turf, wire] = [m, m.on !== 'turf'];
      if (m.on === 'glass') glass = m;
    }
    const q = turf ? clamp((age - turf.t) / 0.5, 0, 1) : 1;
    this.ring.visible = q < 1;
    if (turf && q < 1) {
      this.ring.position.set(turf.x, wire ? turf.z : 0.03, -turf.y);
      const side = turf.on !== 'net' && Math.abs(turf.x) > HALF_WIDTH - 0.1;
      this.ring.rotation.set(wire && !side ? Math.PI / 2 : 0, 0, wire && side ? Math.PI / 2 : 0);
      // On the fence it is large enough to notice from far away, and doesn't fill the picture from close by.
      // Right beside the net it is small, so that it lies on one side of it.
      const size = turf.on === 'net' ? 0.75 : wire ? clamp(this.camera.position.distanceTo(this.ring.position) / 6, 0.6, 2) : clamp((Math.abs(turf.y) + 0.1) / 0.62, 0.4, 1);
      this.ring.scale.setScalar(size * (0.12 + 0.5 * Math.sqrt(q)));
      // A ball that only hops along after the point leaves hardly any.
      this.ring.material.opacity = (1 - q) * 0.9 * Math.min(1, turf.speed / RINGS);
    }

    const { target } = this;
    const down = s?.path.marks[0]?.t ?? Infinity;
    const wish = this.frozen ? this.overlayLayers?.wish : null;
    const fade = wish ? 1 : target?.stroke === i && !this.frozen ? clamp(1 - (age - down) / 0.7, 0, 1) : 0;
    const spot = wish ?? target;
    this.aimed.visible = spot !== null && fade > 0;
    if (spot && fade > 0) {
      // A ball into the net from behind was aimed at the net and not at the floor.
      const upright = !wish && s && intoNet(s.contact, s.shot) ? netSpot(s.contact) : 0;
      this.aimed.position.set(spot.x, upright || 0.028, -spot.y);
      this.aimed.rotation.x = upright ? Math.PI / 2 : 0;
      this.aimed.scale.setScalar(wish ? WISH : 1);
      this.aimed.material.opacity = 0.85 * fade;
    }

    const won = f.over ? t - f.over.at : -1;
    shared.uCheer.value = f.over ? clamp((won - 0.1) * 2.2, 0, 1) * clamp((3.2 - won) * 0.8, 0.15, 1) * (this.play.drama ? 1 : 0.5) : 0;
    this.aim(f, ball, dt);
    const k2 = this.filming ? 30 : this.roams ? 20 : this.turning ? 18 : this.looking && !this.frozen ? 14 : this.frozen ? 5 : this.low && this.mine ? (this.waits ? 11 : this.since < 0.6 ? 9 : 12) : this.since < 1.2 ? 9 : 6.5;
    this.chaser.level = this.roams;
    // A camera of a trailer knows exactly where it has to be.
    this.chaser.update(this.camera, dt, k2, this.cut || this.takes !== null, this.still);
    this.style();
    this.overlay.update(this.show, this.camera.position, {
      pulse: this.still ? 1 : 0.5 + 0.5 * Math.sin(this.clock * 3), dragging: this.dragging, close: this.close, dt,
    });
    this.hall.update({
      ball, calm: this.calm, top: this.top, camera: this.camera,
      glass: { age: glass ? age - glass.t : 9, p: glass ? toScene(glass.x, glass.y, glass.z) : ball }, beside: this.aside, roams: this.roams || filming !== null, crew: filming !== null,
    });
  }

  /** What a camera of the front page does that no other one does: the horizon tilts, and something may come very close. */
  private style(): void {
    const { take, camera, post } = this;
    if (!take) return;
    const { roll, focus, aperture } = take.style(this.t);
    camera.rotateZ(THREE.MathUtils.degToRad(roll));
    camera.near = CLOSE_UP;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    Object.assign(post.lens, { focus, aperture });
    // Signs for somebody who plays.
    this.ring.visible = false;
    this.aimed.visible = false;
  }

  private drawTrail(s: Stroke | null, age: number, radius: number, dent: Dent | null): void {
    const { mesh, start } = this.trail;
    mesh.visible = s !== null && !this.frozen && age < s.path.dead + 1.2;
    if (!s || !mesh.visible) {
      start.visible = false;
      return;
    }
    const span = Math.min(0.42, Math.max(0.001, age + 0.05));
    const points = Array.from({ length: TRAIL }, (_, i) => {
      const [, x, y, z] = ballOn(s.path, Math.max(0, age - span * (1 - i / (TRAIL - 1))));
      const p = new THREE.Vector3(x, Math.max(0.04, z), -y);
      offNet(p, radius, dent);
      return p;
    });
    this.trail.set(points, this.camera.position, 0.16, true);
    // What is behind the net is drawn behind it and what is in front of it in front, or it looks as if the ball went through.
    const here = Math.sign(points[TRAIL - 1]!.z);
    this.trail.cut(points.findLastIndex((p) => p.z * here < 0) + 1);
    const near = here * this.camera.position.z > 0;
    mesh.renderOrder = near ? 12 : 6;
    start.renderOrder = near ? 6 : 12;
  }

  /** Points the camera: behind our side, and higher when time stands still. */
  private aim(f: Film, ball: P3, dt: number): void {
    const { goal } = this.chaser;
    const { swung } = this;
    this.swung = 0;
    if (this.filming) {
      this.filming.shoot(this.t, goal);
      this.aside = Math.abs(this.filming.side);
      return;
    }
    if (this.roams) {
      this.orbit.shoot(this.scenery(f), this.paused, this.camera.aspect, dt, goal);
      this.aside = 0;
      return;
    }
    // On television the camera stands still: it doesn't go along with anybody beside the court, and doesn't follow a ball.
    const tv = this.from === 'tv';
    const beside = tv ? 0 : this.beside(f);
    this.aside += ((beside !== 0 && this.shown !== 'eyes' && this.shown !== 'head' ? 1 : 0) - this.aside) * (this.cut ? 1 : 1 - Math.exp(-9 * dt));
    const turn = this.turns[this.shown];
    const above = this.from === 'above';
    const near = this.low ? this.lingers(f, this.nearby(f, ball, swung, dt)) : null;
    const still = this.frozen || this.hop;
    const base: Shot & { across?: number } = near ?? (tv ? this.rig.tv(turn)[still ? 'decide' : this.play.live ? 'live' : 'watch'] : this.rig.at(turn, beside)[above ? (still ? 'top' : 'flat') : still ? 'decide' : 'live']);
    goal.pos.copy(base.pos);
    goal.look.copy(base.look);
    goal.fov = base.fov;
    this.clears = this.rig.aside(base.across);
    const turned = (): void => {
      if (this.looking) lookRound(goal, this.shown, this.troupe.at(this.me), this.gaze.x, this.gaze.y);
    };
    if (above || still) {
      turned();
      return;
    }
    if (!near && !tv) {
      // I have to see where I am, wherever the ball is. When they walk to the next point, all four count.
      const walk = this.parting(f);
      const middle = walk > 0 ? this.troupe.steps().reduce((sum, p) => sum + p.x / 4, 0) : 0;
      const x = mix(clamp(this.mine ? ball.x * 0.45 + this.troupe.at(this.me).x * 0.55 : ball.x, -5, 5), clamp(middle, -5, 5), walk);
      // What is beside the court it has gone along with already.
      const more = 1 - Math.min(1, Math.abs(beside) / 4);
      goal.pos.x += x * 0.35 * more;
      goal.look.x += x * 0.22 * more;
      goal.look.y += 0.5;
    }
    turned();
  }

  /** Metres beside the court that have to be in the picture, less than 0 on the left: for a ball that left over the side, and for whoever runs after it. */
  private beside(f: Film): number {
    const s = f.strokes[strokeAt(f, this.t)];
    const out = s?.path.out;
    const age = s ? this.t - s.at : 0;
    // Whoever hits it in the gate has one foot in and one out: until they are clear of it nothing goes back.
    const inGate = this.aside > 0.2 ? IN_THE_GATE : 0;
    const all = this.troupe.steps().map((p) => (Math.abs(p.x) > HALF_WIDTH - inGate && Math.abs(p.x) < HALF_WIDTH && Math.abs(p.z) < GATE + inGate ? Math.sign(p.x) * (HALF_WIDTH + 0.01) : p.x));
    if (out && age > out.t - AHEAD) all.push(ballOn(s!.path, Math.max(out.t, Math.min(age, s!.path.dead)))[1]);
    if (this.frozen && this.overlayLayers?.contact) all.push(this.overlayLayers.contact.x);
    // The whole circle where I have to be, as soon as it is there.
    const stand = this.marks?.stand;
    if (stand && isOutside(stand.x)) all.push(stand.x + Math.sign(stand.x) * stand.r);
    const x = all.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
    // In steps of half a metre: the camera itself makes that smooth.
    const asks = (to: number): number => (Math.abs(to) > HALF_WIDTH ? Math.sign(to) * Math.min(FURTHEST, Math.ceil(2 * (Math.abs(to) - HALF_WIDTH + 0.5)) / 2) : 0);
    // I ran out, and the ball goes out over the other side: then no further than a narrow screen still has me in it.
    const me = this.mine ? asks(this.troupe.at(this.me).x) : 0;
    return me * x < 0 ? clamp(me, -OTHER_SIDE, OTHER_SIDE) : asks(x);
  }

  /** The view that counts now: a replay can have one of its own. */
  private get from(): View {
    const { watching } = this;
    return !this.part || watching === 'film' ? this.view : watching === 'free' ? 'behind' : watching;
  }

  /** I turn the camera around the court myself. */
  private get roams(): boolean {
    return this.part !== null && this.watching === 'free';
  }

  /** The picture is mine: I play, or I watch a match or a replay the way I play. */
  private get mine(): boolean {
    return this.play.live !== null || this.play.mine || (this.part !== null && this.watching !== 'film');
  }

  /** A view that belongs to one player: my own eyes, or just behind my head. */
  private get low(): boolean {
    return this.from === 'eyes' || this.from === 'head';
  }

  /** Time stands still, I aim, and I do that in a low view. */
  private get close(): boolean {
    const l = this.overlayLayers;
    return this.low && this.frozen && !!l?.contact;
  }

  /** The view in the picture right now: the low ones are only for somebody who plays, or who asks for them in a replay. */
  private get shown(): View {
    if (!this.low) return this.from;
    return (this.frozen && this.showing ? this.close : this.mine) ? this.from : 'behind';
  }

  /** From 0 to 1: the camera has gone along to the floor beside the court. */
  private aside = 0;
  /** What a low view keeps in the picture while I aim. */
  private aimedAt: { x: number; y: number } | null = null;
  /** How far a low camera has swung aside after a ball into the side fence, in degrees. */
  private swung = 0;

  /** From 0 to 1: the high five is over, and they are walking to the next point or off the court. */
  private parting(f: Film): number {
    return f.next ? smooth((this.t - fiveOf(f)!.at - 0.35) / 0.9) : 0;
  }

  /** How a low camera makes room for the start of my ball while I aim, and for what: see `startOf`. */
  private room: Room & { key: string } = { key: '', turn: 0, tilt: 0, back: 0 };

  /**
   * What a low view has to show of the start of my ball. Where I hit it, when that is above me: time stops while I still run there, and
   * it is often beside the camera. And where it meets my own side glass. Through my own eyes a high ball comes from above, as it does in
   * reality, and where I hit a low one is right in front of my feet.
   */
  private startOf(l: Layers, eyes: boolean): P3[] {
    const { contact: c } = l;
    if (!c) return [];
    const side = l.path ? ownSide(l.path) : null;
    const wall = side ? [toScene(side.x, side.y, side.z)] : [];
    return eyes || (c.z < OVER_ME && !wall.length) ? wall : [toScene(c.x, c.y, c.z), ...wall];
  }

  /** Where a low camera that made room stands, and since when. */
  private waits: { shot: Shot; view: View; from: number } | null = null;

  /**
   * After "Play" a low camera that made room stays until what it made room for has happened: my hit, and the ball against my own side
   * glass. Then it glides to where it would be otherwise.
   */
  private lingers(f: Film, shot: Shot | null): Shot | null {
    const w = this.waits;
    if (!w || (this.frozen && this.showing)) return shot;
    const mine = f.strokes.find((s) => s.hitter === this.me && s.at > w.from - 0.02);
    const wall = mine && ownSide(mine.path);
    const gone = mine ? this.t - mine.at - (wall ? wall.t + OFF_GLASS : 0) : this.t - w.from - 0.4;
    const k = 1 - smooth(gone / GLIDES);
    if (!shot || k <= 0 || w.view !== this.from || this.t < w.from || this.t > w.from + 3) {
      this.waits = null;
      return shot;
    }
    return { pos: shot.pos.clone().lerp(w.shot.pos, k), look: shot.look.clone().lerp(w.shot.look, k), fov: mix(shot.fov, w.shot.fov, k) };
  }

  /** The camera of the low views, or null while the ordinary one tells the story. */
  private nearby(f: Film, ball: P3, swung: number, dt: number): Shot | null {
    const me = this.troupe.at(this.me);
    // I walk off the court to change ends, but a camera behind my head stays inside the cage.
    if (f.next?.change && this.from === 'head') me.x = mix(me.x, clamp(me.x, -4.1, 4.1), this.parting(f));
    const l = this.overlayLayers;
    const contact = l?.contact;
    const eyes = this.from === 'eyes';
    if (this.frozen && this.showing) {
      this.waits = null;
      if (!contact || !this.close) return null;
      const shot = eyes ? eyesAt(this.rig, contact.x, -contact.y, true, this.turns.eyes) : headAt(this.rig, me.x, me.z, true, this.turns.head);
      const turned = (to: Spot | null): Shot => {
        const s = { ...shot, pos: shot.pos.clone(), look: shot.look.clone() };
        if (to && l.toNet) {
          // Through my own eyes it stays there when time goes on, until the ball is down.
          this.swung = swingTo(this.rig, s, { x: to.x, z: -to.y }, eyes ? null : me, TO_NET);
          return swing(s, this.swung, eyes ? null : me);
        }
        if (to) lookAside(this.rig, s, { x: to.x, z: -to.y }, 16, eyes ? null : me);
        const start = this.startOf(l, eyes);
        if (!start.length) return s;
        // Not while I drag either. And it only looks for a new place when something has changed.
        const all = [...start, ...(to ? [toScene(clamp(to.x + Math.sign(to.x) * AROUND_IT, -HALF_WIDTH, HALF_WIDTH), to.y)] : []), ...(eyes ? [] : [{ x: me.x, y: CHEST, z: me.z }])];
        const key = JSON.stringify([s.pos, s.look, all]);
        if (!this.dragging && key !== this.room.key) this.room = { key, ...roomFor(this.rig, s, all) };
        makeRoom(s, this.room);
        if (this.room.back > 0 || this.room.turn !== 0) this.waits = { shot: waiting(s), view: this.from, from: this.t };
        return s;
      };
      const target = l.wild ?? l.ellipse ?? l.wish ?? null;
      // Not while I drag it: the floor would run away under my finger. And where I have put it myself I can see it, as a rule.
      const stays = this.dragging || (l.mine && target && inSight(this.rig, turned(this.aimedAt), { x: target.x, z: -target.y }));
      if (!stays) this.aimedAt = target;
      return turned(this.aimedAt);
    }
    if (!this.mine) return null;
    this.aimedAt = null;
    const to = this.marks?.stand;
    // A place beside the court is one to look aside for, as for a ball in the side fence.
    const outside = to && isOutside(to.x) ? { x: to.x, z: -to.y } : null;
    const stand = outside ? null : to;
    if (outside && !eyes) return lobAt(this.rig, me, outside, this.turns.head);
    if (stand && -stand.y > me.z - BEHIND_ME) return lobAt(this.rig, me, { x: stand.x, z: -stand.y }, this.turns[this.from]);
    const shot = eyes ? eyesAt(this.rig, me.x, me.z, false, this.turns.eyes) : headAt(this.rig, me.x, me.z, false, this.turns.head);
    const most = eyes ? 24 : 16;
    if (stand) {
      // The ball is high in the air by now, and the place to run to is what I need to see.
      lookAside(this.rig, shot, { x: stand.x, z: -stand.y }, 2 * most);
      return shot;
    }
    // Whoever plays looks at the two on the other side. Whoever looks back wants to see what everybody did, also my partner.
    const turns = this.part && (this.still ? BACK_STILL : BACK);
    const fenced = turns ? follow(f, this.t + turns.early, 0, this.me, turns.early) : outside ?? this.intoFence(f);
    const over = !fenced && f.over !== null && this.t >= f.over.at;
    // A ball that comes off the glass behind me stays in the picture, and so does one that goes up, as long as I also see the floor ahead.
    // Through my own eyes I look at where I am going when I run out of the court: it is a long way, and the ball comes down in front of me.
    const back = over || outside ? 0 : Math.max(0, ball.z + (eyes ? 0.9 : 1.3) - shot.pos.z);
    shot.pos.z += back;
    shot.look.z += back;
    // Whoever turns the camera wants to see something else.
    const free = 1 - clamp(2 * (Math.abs(this.gaze.x) + Math.abs(this.gaze.y)), 0, 1);
    const level = shot.look.y;
    const leaves = this.leaves(f);
    lookUp(shot, ball, mix(eyes ? 34 : 42, 14, leaves * smooth((ball.y - 2.5) / 1.5)));
    shot.look.y = level + (shot.look.y - level) * free;
    if (!over && !fenced) lookAside(this.rig, shot, ball, most * free * (1 + leaves), eyes ? null : me);
    const five = fiveOf(f);
    let fastest = turns ? turns.speed : HEAD_SPEED;
    let by = fenced ? swingTo(this.rig, shot, fenced, eyes ? null : me, turns ? turns.edge : undefined) * free : 0;
    if (turns) {
      const far = this.t < f.strokes.at(-1)!.at ? turns.most : turns.past;
      by = clamp(by, -far, far);
    }
    const walk = this.parting(f);
    // Also when we know it before the ball is dead: until then the ball is what I want to see.
    const turnsAt = five ? Math.max(five.from, f.over!.at) : Infinity;
    if (five && f.over!.winner === teamOf(this.me) && this.t > turnsAt) {
      // On the way to my partner for a high five I look at them, or the camera comes to stand behind the two of us.
      const mine = five.pair[this.me % 2]!;
      by = eyes && walk < 0.5 ? swingTo(this.rig, eyesAt(this.rig, mine.x, mine.z, false, this.turns.eyes), five.pair[1 - (this.me % 2)]!) * free : 0;
      fastest = LOOK_SPEED;
      if (!eyes) {
        const both = pairAt(this.rig, five.hands.x, five.hands.z, this.turns.head);
        const k = smooth((this.t - turnsAt) / (five.at - turnsAt)) * (1 - walk);
        shot.pos.lerp(both.pos, k);
        shot.look.lerp(both.look, k);
        shot.fov += (both.fov - shot.fov) * k;
      }
    }
    if (walk > 0.5 && f.next!.change) {
      by = swingTo(this.rig, shot, { x: 5.2 * outOf(f), z: 0.4 }, eyes ? null : me) * free;
      fastest = LOOK_SPEED;
    }
    // Never faster than a head turns, also when the ball flies past my ears.
    this.swung = this.cut ? by : swung + clamp(by - swung, -fastest * dt, fastest * dt);
    const swings = swing(shot, this.swung, eyes ? null : me);
    // The fence keeps the camera from going all the way around me. Then it turns to me where it is, or I run out of my own picture at the gate.
    if (!eyes) lookAside(this.rig, swings, me, OUTSIDE * smooth((Math.abs(me.x) - 4.3) / 0.7));
    return swings;
  }

  /** 1 when our ball has bounced and nobody gets it any more: if it flies out of the court or back to us, the sky is all there is to see. */
  private leaves(f: Film): 0 | 1 {
    const s = f.strokes.at(-1);
    return f.over?.winner === 0 && s!.hitter < 2 && this.t > s!.at + (s!.path.marks[0]?.t ?? Infinity) ? 1 : 0;
  }

  /**
   * Where to look when a ball of theirs goes into the side fence on our side: it passes me there, or it drops, and I want to see which.
   * From the ball the eye goes ahead to the place on the fence. A ball that flies past my ears would spin me around. One that is hit
   * before it gets there asks for nothing, except that I follow it with my own eyes once I have decided to hit it.
   */
  private intoFence(f: Film): { x: number; z: number } | null {
    const i = strokeAt(f, this.t);
    const s = f.strokes[i];
    // And my own ball into their net, which is beside me when I am outside. From behind my head I see that anyway, and turning would lose me.
    if (this.from === 'eyes' && s?.hitter === this.me && intoNet(s.contact, s.shot) && !(f.over && this.t > f.over.at + 0.4)) {
      const net = s.path.marks[0];
      return net ? { x: net.x, z: -net.y } : null;
    }
    if (!s || s.hitter < 2 || (f.over && this.t > f.over.at + 0.4)) return null;
    const fence = s.path.marks.find((m) => m.on === 'mesh' && !m.thing && m.y < 0 && Math.abs(m.x) > HALF_WIDTH - 0.1);
    if (!fence) return null;
    const age = this.t - s.at;
    const [, x, y] = ballOn(s.path, Math.min(age + AHEAD, s.path.dead));
    const next = f.strokes[i + 1];
    if (Math.min(next?.at ?? Infinity, this.pause ?? Infinity) < s.at + fence.t) return next?.hitter === this.me && this.from === 'eyes' ? { x, z: -y } : null;
    const ahead = age < fence.t ? smooth(age / fence.t) : 0;
    return { x: x + (fence.x - x) * ahead, z: -(y + (fence.y - y) * ahead) };
  }

  /** The names on court, each next to its player and out of the way of everything that matters. */
  private placeTags(): void {
    if (!this.tags.length) return;
    const w = this.width;
    const h = this.height;
    const on = this.mode === 'parade' ? smooth(this.clock * 2 - 0.6) : this.tagsStay ? 1 : this.show;
    const v = new THREE.Vector3();
    const pixel = (x: number, y: number, z: number): { x: number; y: number; seen: boolean } => {
      v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
      const seen = v.z < -0.2;
      v.applyMatrix4(this.camera.projectionMatrix);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, seen: seen && Math.abs(v.x) < 1.08 && Math.abs(v.y) < 1.08 };
    };
    const player = (seat: number): Rect & { seen: boolean } => {
      const at = this.troupe.at(seat);
      const head = pixel(at.x, this.troupe.top(seat), at.z);
      const feet = pixel(at.x, 0, at.z);
      const r = Math.max(9, Math.abs(feet.y - head.y) * 0.26);
      return { x0: Math.min(head.x, feet.x) - r, x1: Math.max(head.x, feet.x) + r, y0: Math.min(head.y, feet.y - 2 * r), y1: Math.max(feet.y, head.y + 2 * r), seen: head.seen };
    };
    const place = (tag: Tag): Rect & { seen: boolean } => {
      const { x, y, z } = tag.at!;
      const c = pixel(x, y, z);
      const r = tag.size ?? 0.3;
      const side = Math.abs(pixel(x + r, y, z).x - c.x);
      const far = pixel(x, y, z - r).y;
      const near = pixel(x, y, z + r).y;
      const box = { x0: c.x - side, x1: c.x + side, y0: Math.min(far, near), y1: Math.max(far, near), seen: c.seen };
      // The label must not hide what the ball does after the bounce, when that is what I look at.
      const l = tag.tone === 'target' ? this.overlayLayers : null;
      if (l?.onward && l.path) for (let k = 0; k <= 8; k++) {
        const [, bx, by, bz] = ballOn(l.path, l.landed + ((l.path.dead - l.landed) * k) / 8);
        const p = pixel(bx, bz, -by);
        box.y0 = Math.min(box.y0, p.y - 4);
      }
      return box;
    };

    // I know who I am when I look over my own shoulder.
    const hidden = this.close ? this.me : -1;
    const unseen = this.eyesOf;
    const people = this.mode === 'film' ? this.troupe.actors.map((_, seat) => player(seat)).filter((p, seat) => p.seen && seat !== unseen) : [];
    // The target goes first; names make room for it.
    const order = [...this.tags].sort((a, b) => Number(b.tag.tone === 'target') - Number(a.tag.tone === 'target') || Number(b.tag.at !== undefined) - Number(a.tag.at !== undefined));
    const own = order.map(({ tag }) => (tag.seat !== undefined ? player(tag.seat) : place(tag)));
    const shown = order.filter(({ tag }, i) => own[i]!.seen && tag.seat !== hidden);
    const targets = order.flatMap(({ tag }, i) => (tag.tone === 'target' && own[i]!.seen ? [own[i]!] : []));
    const room = { x0: 4, y0: this.frozen ? this.insets.top + 2 : 4, x1: w - 4, y1: this.frozen ? h - this.insets.bottom : h - 4 };
    const spots: Placed[] = arrange(
      shown.map((t) => ({ w: t.el.offsetWidth, h: t.el.offsetHeight, of: own[order.indexOf(t)]!, was: t.side })),
      [...people, ...targets, ...(this.frozen ? this.taken : [])], room,
    );
    // A word on the floor has nowhere else to go: under a button it is better left out.
    const covered = (t: { tag: Tag; el: HTMLElement }, p: Placed): boolean =>
      (t.tag.tone === 'open' || t.tag.tone === 'weak') && this.taken.some((r) => p.x < r.x1 && p.x + t.el.offsetWidth > r.x0 && p.y < r.y1 && p.y + t.el.offsetHeight > r.y0);
    for (const t of this.tags) {
      let k = shown.indexOf(t);
      if (k >= 0 && this.frozen && covered(t, spots[k]!)) k = -1;
      t.el.style.opacity = k < 0 ? '0' : on.toFixed(2);
      if (k < 0) continue;
      t.side = spots[k]!.side;
      t.el.style.transform = `translate(${spots[k]!.x.toFixed(1)}px, ${spots[k]!.y.toFixed(1)}px)`;
    }
  }

  /** The seat we look out of, or -1. */
  private get eyesOf(): number {
    // Nor do I see myself while the camera is still a few steps behind my eyes.
    return this.from === 'eyes' && (this.close || this.waits) ? this.me : -1;
  }

  /** I look through my own eyes, and have done so since the camera got there. */
  private inside = false;

  /** Whether I would only be in the way: with the camera close to me, and all the time that I look through my own eyes, also when those step back for a ball that has passed me. */
  private inMyHead(): boolean {
    const far = this.troupe.at(this.me).setY(1.7).distanceTo(this.camera.position);
    const near = this.low && !this.filming && far < (this.from === 'eyes' ? 1.5 : 0.9);
    // In a rally the camera still has to fly to my eyes, and in a replay it starts there.
    this.inside = this.shown === 'eyes' && !this.filming && (this.inside || near || this.part !== null);
    return near || this.inside || this.eyesOf >= 0;
  }

  draw(): void {
    this.renderer.info.reset();
    const scene = this.opening?.scene ?? this.scene;
    if (scene === this.scene) this.hall.light();
    this.post.render(this.renderer, scene, this.camera, 0);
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
    if (this.covered) {
      this.previous = this.fps.since = now;
      this.fps.frames = 0;
      return;
    }
    // A frozen court hardly changes, and two people who stand and wait look the same at half the
    // speed: after a moment they are drawn less often, to save the battery.
    const posing = this.mode === 'parade';
    const resting = posing || ((this.frozen || this.paused) && now - this.touched > 1800);
    if (resting && now - this.lastDraw < (posing ? 30 : 90)) return;
    const real = (now - this.previous) / 1000;
    const dt = Math.min(0.05, real);
    this.behind = Math.min(0.5, real) - dt;
    this.previous = now;
    this.lastDraw = now;
    this.step(resting && !posing ? Math.min(0.1, dt * 2) : dt);
    this.draw();
    this.measure(now, resting);
  };

  /** Steps down when the phone cannot keep up. */
  private measure(now: number, resting: boolean): void {
    const f = this.fps;
    // Neither a resting picture nor one that waits for my finger says what the phone can do, and before a match things are still being made.
    if (resting || this.opening || (this.frozen && now - this.touched < 400)) {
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
    // The front page asks for more than a match, and says nothing about how well that goes.
    if (this.takes && this.plainer < 2) {
      this.plainer++;
      this.tone();
      return;
    }
    this.setQuality(this.level - 1);
    this.on.quality?.(this.level);
  }

  /** What one whole picture costs, mirrors and glow included. */
  info(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }
}
