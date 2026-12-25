/** Runs one style page: the looping point, the freeze, the decision and the camera. */
import * as THREE from 'three';
import './base.css';
import { buildFigure, type Figure } from './figure.ts';
import { glowTexture, Ribbon, shared } from './fx.ts';
import { baseYaw, poseFigure, type Actor } from './motion.ts';
import { chanceIn, Overlay, spreadFor } from './overlay.ts';
import { Post } from './post.ts';
import { ballAt, buildRally, buildTrack, ME, PARTNER, sampleTrack, SHOTS, type Choice, type P2, type P3, type Rally, type ShotId } from './rally.ts';
import type { Frame, StyleDef } from './style.ts';

type View = 'match' | 'top' | 'players';
interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }

const clamp = THREE.MathUtils.clamp;
const smooth = (s: number): number => { const c = clamp(s, 0, 1); return c * c * (3 - 2 * c); };
const el = <T extends HTMLElement>(q: string): T => document.querySelector<T>(q)!;
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const page = (def: StyleDef): string => `
  <canvas id="stage" aria-label="A padel point in the ${def.name} style"></canvas>
  <div class="tags">${def.looks.map((l, i) => `<div class="tag ${i < 2 ? 'us' : 'them'}">${l.name}</div>`).join('')}<div class="tag target"></div></div>
  <div id="ui">
    <div class="top">
      <div class="score" aria-label="Score">
        <div class="us"><span class="who">You / ${def.looks[1].name}</span><span>4</span><span data-games>3</span><span class="pts" data-us>40</span></div>
        <div class="them"><span class="who serving">${def.looks[2].name} / ${def.looks[3].name}</span><span>6</span><span>3</span><span class="pts" data-them>30</span></div>
      </div>
      <div class="moment">Break point, swings the match by 14%</div>
    </div>
    <p class="caption" data-on="0" aria-live="polite"></p>
    <div class="bottom">
      <div class="panel">
        <p class="hint">Drag the target, or drag yourself</p>
        <div class="shots" role="group" aria-label="Shot">${(Object.keys(SHOTS) as ShotId[]).map((id) => `<button type="button" data-shot="${id}"><strong>${SHOTS[id].name}</strong><small>${SHOTS[id].note}</small></button>`).join('')}</div>
        <button type="button" class="play"></button>
      </div>
      <div class="lab">
        <div class="switch">
          <a href="../${def.prev}/" aria-label="Previous style"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></a>
          <span class="count">${def.index}/3</span>
          <a href="../${def.next}/" aria-label="Next style"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></a>
        </div>
        <div class="views" role="group" aria-label="View">
          <button type="button" data-view="match">Match</button><button type="button" data-view="top">Top view</button><button type="button" data-view="players">Players</button>
        </div>
      </div>
    </div>
    <div class="rate"></div>
  </div>
  <div id="wipe"></div>`;

/** Finds the camera that fits a piece of court into the free part of the screen. */
function fit(aspect: number, elevation: number, fov: number, box: { x: number; z0: number; z1: number; top?: number }, free: { top: number; bottom: number; side: number }): Shot {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 500);
  const e = THREE.MathUtils.degToRad(elevation);
  const dir = new THREE.Vector3(0, Math.sin(e), Math.cos(e));
  const look = new THREE.Vector3(0, 0, (box.z0 + box.z1) / 2);
  const corners = [-1, 1].flatMap((s) => [new THREE.Vector3(s * box.x, 0, box.z0), new THREE.Vector3(s * box.x, 0, box.z1), new THREE.Vector3(s * box.x, box.top ?? 0, box.z0)]);
  let dist = 30;
  const p = new THREE.Vector3();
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
    const m2 = place();
    const off = (m2.hi + m2.lo) / 2 - (top + bottom) / 2;
    look.z -= off * dist * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (0.6 / Math.max(0.35, Math.sin(e)));
  }
  place();
  return { pos: cam.position.clone(), look: look.clone(), fov };
}

export function start(def: StyleDef): void {
  document.body.insertAdjacentHTML('afterbegin', page(def));
  document.body.dataset.style = def.id;
  const canvas = el<HTMLCanvasElement>('#stage');
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !def.post, stencil: true, powerPreference: 'high-performance' });
  } catch {
    document.body.innerHTML = '<p class="failed">This page needs WebGL, and this browser has it switched off.</p>';
    return;
  }
  renderer.toneMapping = def.toneMapped && !def.post ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(def.background);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 160);
  camera.layers.enable(1);
  const world = def.build({ scene, renderer });
  const post = def.post ? new Post(def.post) : null;

  // The players, the ball and what flies with it.
  const figures: Figure[] = def.looks.map((l) => buildFigure(l, def.proportions));
  figures.forEach((f, i) => world.player(f, i));
  scene.add(world.ball);
  const trail = new Ribbon(26, def.trail.color, { fade: true, additive: def.trail.additive, opacity: 0.85, depthTest: true });
  trail.mesh.renderOrder = 12;
  scene.add(trail.mesh);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [1, 'rgba(255,255,255,0)']]), color: def.flash.color, transparent: true, depthWrite: false, depthTest: false,
    blending: def.flash.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  flash.renderOrder = 13;
  scene.add(flash);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: def.flash.color, transparent: true, depthWrite: false }));
  mark.renderOrder = 4;
  scene.add(mark);
  const overlay = new Overlay(def.overlay);
  scene.add(overlay.group);

  // State.
  const choice: Choice = { shot: 'vibora', target: { ...SHOTS.vibora.target }, recover: { x: -2.1, z: 2.5 } };
  let rally: Rally = buildRally(choice);
  let actors: Actor[] = [];
  let t = 0;
  let view: View = 'match';
  let deciding = false;
  let decided = false;
  let since = 9;
  let calm = 0;
  let show = 0;
  let top = 0;
  let clock = 0;
  let pan = 0;
  let panBy = 0;
  let shake = 0;
  let ended = 0;
  let wipe = 1;

  const makeActors = (): void => {
    const endAt = rally.winner.t + 0.75;
    actors = figures.map((_, who) => ({
      who, yaw: baseYaw(who), endAt, mood: who < 2 ? 1 : -1,
      track: buildTrack(rally.start[who]!, rally.moves[who]!, rally.end + 1, baseYaw(who), rally.hits.filter((h) => h.who === who)),
      swings: rally.hits.filter((h) => h.who === who),
      splits: rally.hits.filter((h) => h.who < 2 !== who < 2).map((h) => h.t),
    }));
  };
  makeActors();
  const parade: Actor[] = figures.map((_, who) => {
    const spot: P2 = { x: [-0.62, 0.72, -2.15, 2.3][who]!, z: [2.7, 2.35, 1.5, 1.5][who]! };
    return {
      who, yaw: 0, relaxed: true, endAt: Infinity, mood: 0, splits: [],
      track: { x: new Float32Array(3).fill(spot.x), z: new Float32Array(3).fill(spot.z), vx: new Float32Array(3), vz: new Float32Array(3), phase: new Float32Array(3), turn: new Float32Array(3) },
      swings: Array.from({ length: 40 }, (_, k) => {
        const kind = (['overhead', 'fh', 'overhead', 'bh'] as const)[who]!;
        return { t: 2.4 + who * 1.35 + k * 5.4, kind, at: { x: spot.x + (kind === 'bh' ? 0.62 : kind === 'fh' ? -0.72 : -0.24), y: kind === 'overhead' ? 2.45 : 0.95, z: spot.z + 0.3 } };
      }),
    };
  });

  // Cameras, fitted to this screen.
  let shots: Record<'live' | 'decide' | 'top', Shot>;
  let level = 2;
  let ratio = 1;
  const resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ratio = Math.min(window.devicePixelRatio, [1, 1.5, 2][level]!);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    post?.size(Math.round(w * ratio), Math.round(h * ratio));
    camera.aspect = w / h;
    const bar = 214 / h;
    shots = {
      live: fit(camera.aspect, 33, 38, { x: 5.1, z0: -10, z1: 9.2, top: 4 }, { top: 0.2, bottom: 0.12, side: 0.0 }),
      decide: fit(camera.aspect, 61, 38, { x: 5.15, z0: -10, z1: 9.6 }, { top: 126 / h, bottom: bar + 0.015, side: 0.025 }),
      top: fit(camera.aspect, 89.4, 14, { x: 5.2, z0: -10, z1: 10 }, { top: 126 / h, bottom: bar + 0.01, side: 0.03 }),
    };
  };
  window.addEventListener('resize', resize);
  resize();
  const cam: Shot = { pos: shots!.live.pos.clone(), look: shots!.live.look.clone(), fov: shots!.live.fov };

  // Interface.
  const caption = el('.caption');
  const say = (text: string, big = false): void => {
    if (!text) { caption.dataset.on = '0'; return; }
    caption.textContent = text;
    caption.classList.toggle('big', big);
    caption.dataset.on = '1';
  };
  const tags = [...document.querySelectorAll<HTMLElement>('.tag')];
  const play = el<HTMLButtonElement>('.play');
  const rebuild = (): void => { rally = buildRally(choice); makeActors(); };
  const refresh = (): void => {
    play.textContent = `Play the ${SHOTS[choice.shot].name.toLowerCase()}`;
    document.querySelectorAll<HTMLElement>('[data-shot]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shot === choice.shot)));
    document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    tags[4]!.textContent = `In ${Math.round(100 * chanceIn(choice.target, spreadFor(choice, rally.myHit.at)))}%`;
  };
  const setView = (v: View): void => {
    view = v;
    clock = 0;
    pan = 0;
    document.body.classList.toggle('decide', deciding && v !== 'players');
    document.body.classList.toggle('parade', v === 'players');
    refresh();
  };
  document.querySelectorAll<HTMLElement>('[data-shot]').forEach((b) => b.addEventListener('click', () => {
    choice.shot = b.dataset.shot as ShotId;
    choice.target = { ...SHOTS[choice.shot].target };
    rebuild();
    refresh();
  }));
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view as View)));
  play.addEventListener('click', () => {
    if (!deciding) return;
    deciding = false;
    decided = true;
    since = 0;
    document.body.classList.remove('decide');
    navigator.vibrate?.(12);
  });

  // Drag the target or my own position; the grab point does not matter, so a thumb never hides the target.
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ground = (e: PointerEvent): P2 | null => {
    ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), camera);
    const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
    return p ? { x: p.x, z: p.z } : null;
  };
  let grab: { what: 'target' | 'recover'; at: P2; from: P2; moved: boolean } | null = null;
  let swipe: { x: number; pan: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (view === 'players') { swipe = { x: e.clientX, pan: panBy }; return; }
    const p = deciding ? ground(e) : null;
    if (!p) return;
    const what = p.z < 0 ? 'target' : 'recover';
    grab = { what, at: p, from: { ...choice[what] }, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (swipe) panBy = clamp(swipe.pan - (e.clientX - swipe.x) * 0.012, -2.4, 2.4);
    if (!grab || !deciding) return;
    const p = ground(e);
    if (!p) return;
    if (Math.hypot(p.x - grab.at.x, p.z - grab.at.z) > 0.15) grab.moved = true;
    if (!grab.moved) return;
    place(grab.what, { x: grab.from.x + p.x - grab.at.x, z: grab.from.z + p.z - grab.at.z });
  });
  const release = (): void => {
    if (grab && !grab.moved && deciding) place(grab.what, grab.at);
    grab = null;
    swipe = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', () => { grab = null; swipe = null; });
  const place = (what: 'target' | 'recover', p: P2): void => {
    choice[what] = what === 'target' ? { x: clamp(p.x, -4.6, 4.6), z: clamp(p.z, -9.4, -3.2) } : { x: clamp(p.x, -4.3, 0.6), z: clamp(p.z, 1.2, 7.4) };
    rebuild();
    refresh();
  };

  const restart = (): void => {
    t = 0;
    decided = false;
    deciding = false;
    ended = 0;
    since = 9;
    rebuild();
    el('[data-us]').textContent = '40';
    el('[data-them]').textContent = '30';
    el('[data-games]').textContent = '3';
    say('');
  };

  // One step of the clock and everything that follows from it.
  const eye = new THREE.Vector3();
  const goal: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
  const step = (dt: number, jump = false): void => {
    clock += dt;
    since += dt;
    shared.uTime.value += dt;
    const inParade = view === 'players';
    if (!inParade && !deciding) {
      let rate = 1;
      if (!decided) rate = clamp((rally.freezeAt - t) / 0.4, 0.05, 1);
      else {
        rate = Math.min(1, 0.06 + (since / 0.55) ** 2);
        const w = t - rally.winner.t;
        if (w > -0.5 && w < 0.75) rate = Math.min(rate, 0.3 + 0.7 * smooth(Math.abs(w - 0.05) / 0.7 - 0.25));
      }
      const before = t;
      t += dt * rate;
      if (!decided && t >= rally.freezeAt) {
        t = rally.freezeAt;
        deciding = true;
        document.body.classList.add('decide');
        say('');
      }
      for (const h of rally.hits) if (before < h.t && t >= h.t && h.t > 1.2) shake = h === rally.winner ? 1 : h === rally.myHit ? 0.55 : 0;
      if (before < rally.hits[1]!.t && t >= rally.hits[1]!.t) say('You lob, and take the net away');
      if (before < rally.hits[2]!.t && t >= rally.hits[2]!.t) say('Ruben plays it off the glass');
      if (before < rally.hits[4]!.t && t >= rally.hits[4]!.t) say('');
      if (before < rally.winner.t + 0.8 && t >= rally.winner.t + 0.8) {
        say('Por cuatro!', true);
        el('[data-us]').textContent = 'Game';
        el('[data-them]').textContent = '';
        el('[data-games]').textContent = '4';
      }
      if (t >= rally.end) {
        ended += dt;
        if (ended > 0.4) { restart(); jump = true; }
      }
    }
    wipe = clamp(ended > 0 ? ended / 0.35 : wipe - dt * 3, 0, 1);
    el('#wipe').style.opacity = String(wipe);

    const quick = calmMotion || jump ? 1 : 0;
    const chase = (a: number, b: number, k: number): number => (quick ? b : a + (b - a) * (1 - Math.exp(-k * dt)));
    const frozen = deciding && !inParade ? 1 : 0;
    calm = chase(calm, frozen, frozen ? 5 : 9);
    show = chase(show, frozen, frozen ? 3.6 : 14);
    top = chase(top, view === 'top' ? 1 : 0, 6);
    shared.uCalm.value = calm * (inParade ? 0 : 1);
    const won = t - rally.winner.t;
    const cheer = inParade ? 0 : clamp((won - 0.35) * 2.2, 0, 1) * clamp((rally.end - t) * 0.8, 0.15, 1);
    shared.uCheer.value = cheer;

    // Players and ball.
    const ball: P3 = inParade ? { x: Math.sin(clock * 0.4) * 1.5 + panBy, y: 1.7, z: 9 } : ballAt(rally, t);
    figures.forEach((f, i) => poseFigure(f, inParade ? parade[i]! : actors[i]!, inParade ? clock : t, ball));
    const hidden = inParade || won > 1.3;
    world.ball.visible = trail.mesh.visible = !hidden;
    world.ball.position.set(ball.x, Math.max(ball.y, 0.033 * def.ballScale), ball.z);
    // Ball grows a little in the high camera, so it never gets lost.
    world.ball.scale.setScalar(def.ballScale * (1 + 0.5 * calm + 0.4 * top));
    const last = rally.hits.filter((h) => h.t <= t).at(-1);
    const span = Math.min(0.42, Math.max(0.001, t - (last?.t ?? t) + 0.05));
    trail.mesh.visible &&= t > rally.hits[0]!.t && !deciding;
    if (trail.mesh.visible) {
      const pts = Array.from({ length: 26 }, (_, i) => {
        const p = ballAt(rally, t - span * (1 - i / 25));
        return new THREE.Vector3(p.x, Math.max(0.04, p.y), p.z);
      });
      trail.set(pts, camera.position, def.trail.width, true);
    }

    // Impact flashes on racket, turf and glass.
    const lastHit = last && !inParade ? t - last.t : 9;
    const f = clamp(1 - lastHit / 0.16, 0, 1);
    flash.visible = f > 0;
    if (last && f > 0) {
      flash.position.set(last.at.x, last.at.y, last.at.z);
      flash.scale.setScalar(0.35 + (1 - f) * 0.9);
      flash.material.opacity = f * 0.9;
    }
    const gone = rally.bounces.filter((b) => b.t <= t);
    const turf = gone.filter((b) => b.kind === 'turf').at(-1);
    const mk = turf && !inParade ? clamp((t - turf.t) / 0.5, 0, 1) : 1;
    mark.visible = mk < 1;
    if (turf && mark.visible) {
      mark.position.set(turf.p.x, 0.03, turf.p.z);
      mark.scale.setScalar(0.12 + 0.5 * Math.sqrt(mk));
      mark.material.opacity = (1 - mk) * 0.9;
    }
    const pane = gone.filter((b) => b.kind === 'glass').at(-1);

    // Camera.
    const hero = view === 'match' && decided ? smooth((won + 1.15) / 0.35) * (1 - smooth((won - 1.05) / 0.6)) : 0;
    if (inParade) {
      pan = panBy + (calmMotion ? 0 : Math.sin(clock * 0.35) * 1.1);
      goal.pos.set(pan * 1.05, 1.62, 8.6);
      goal.look.set(pan * 0.72, 0.78, 1.4);
      goal.fov = 36;
    } else {
      const base = view === 'top' ? shots.top : frozen ? shots.decide : shots.live;
      goal.pos.copy(base.pos);
      goal.look.copy(base.look);
      goal.fov = base.fov;
      if (view === 'match' && !frozen) {
        // Live: lower, and leaning with the ball.
        goal.pos.x += ball.x * 0.35;
        goal.look.x += ball.x * 0.22;
        goal.look.y += 0.5;
        if (hero > 0) {
          goal.pos.lerp(eye.set(0.35, 1.35, 8.3), hero);
          goal.look.lerp(eye.set(1.35 - 0.7 * smooth(won), 2.2 + 0.5 * smooth(won), 0), hero);
          goal.fov += (47 - goal.fov) * hero;
        }
      }
    }
    const k = hero > 0.02 && hero < 1 ? 9 : frozen ? 3.4 : inParade ? 5 : 5.5;
    cam.pos.set(chase(cam.pos.x, goal.pos.x, k), chase(cam.pos.y, goal.pos.y, k), chase(cam.pos.z, goal.pos.z, k));
    cam.look.set(chase(cam.look.x, goal.look.x, k), chase(cam.look.y, goal.look.y, k), chase(cam.look.z, goal.look.z, k));
    cam.fov = chase(cam.fov, goal.fov, k);
    shake = Math.max(0, shake - dt * 3.2);
    const sh = calmMotion ? 0 : shake * shake * 0.1;
    camera.position.copy(cam.pos);
    camera.position.x += Math.sin(clock * 71) * sh;
    camera.position.y += Math.sin(clock * 83 + 1) * sh;
    // Looking straight down needs another "up"; blend it by how steep we look.
    const steep = clamp((cam.pos.y / Math.max(0.01, cam.pos.distanceTo(cam.look)) - 0.94) / 0.055, 0, 1);
    camera.up.set(0, 1 - steep, -steep).normalize();
    camera.lookAt(cam.look);
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Decision layers and name tags.
    const partner = sampleTrack(actors[PARTNER]!.track, t);
    overlay.update(inParade ? 0 : show, choice, rally.myHit.at, partner, rally.flights[2]!, rally.myFlight, rally.freezeAt, camera.position, 0.5 + 0.5 * Math.sin(clock * 3));
    const project = (tag: HTMLElement, p: P3, on: number, dy: number): void => {
      eye.set(p.x, p.y, p.z).project(camera);
      tag.style.opacity = on.toFixed(2);
      tag.style.transform = `translate(${((eye.x + 1) / 2) * window.innerWidth}px, ${((1 - eye.y) / 2) * window.innerHeight + dy}px) translate(-50%, -100%)`;
    };
    figures.forEach((_, i) => {
      const a = inParade ? parade[i]! : actors[i]!;
      const p = sampleTrack(a.track, inParade ? 0 : t);
      project(tags[i]!, { x: p.x, y: figures[i]!.dims.neckY + figures[i]!.dims.headR * 2.7, z: p.z }, inParade ? smooth(clock * 2 - 1) : Math.max(show, top), i === ME && !inParade ? -26 : -4);
    });
    const spread = spreadFor(choice, rally.myHit.at);
    project(tags[4]!, { x: choice.target.x, y: 0, z: choice.target.z - spread.z }, inParade ? 0 : show, -5);

    const frame: Frame = {
      t: shared.uTime.value, dt, ball, calm, top, cheer, camera,
      glass: { age: pane && !inParade ? t - pane.t : 9, p: pane?.p ?? { x: 0, y: 0, z: 0 } },
    };
    world.update(frame);
  };
  const draw = (): void => {
    if (post) post.render(renderer, scene, camera, view === 'top' || view === 'players' ? 0.25 : 1 - 0.75 * calm);
    else renderer.render(scene, camera);
  };

  // Frame loop, with a quality ladder for slower phones.
  let previous = 0;
  let slow = 0;
  let frames = 0;
  let mark0 = 0;
  const rate = el('.rate');
  const loop = (now: number): void => {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    step(dt);
    draw();
    frames++;
    if (now - mark0 > 1000) {
      const fps = (frames * 1000) / (now - mark0);
      rate.textContent = `${Math.round(fps)} fps`;
      slow = fps < 46 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 3 && level > 0) {
        level--;
        slow = 0;
        world.quality(level);
        if (post) post.soft = level > 0;
        resize();
      }
      frames = 0;
      mark0 = now;
    }
    requestAnimationFrame(loop);
  };
  refresh();
  world.quality(level);

  // Hooks for taking stills of an exact moment: ?still stops the loop.
  if (new URLSearchParams(location.search).has('still')) {
    const at = (time: number, v: View = 'match', decide = false): void => {
      setView(v);
      t = Math.min(time, rally.end - 0.01);
      decided = time > rally.freezeAt;
      deciding = decide;
      if (decide) t = rally.freezeAt;
      since = 9;
      wipe = 0;
      ended = 0;
      document.body.classList.toggle('decide', decide && v !== 'players');
      if (v === 'players') clock = time;
      step(0, true);
      step(0, true);
      draw();
    };
    Object.assign(window, { lab: { at, step: (dt: number) => { step(dt); draw(); },
      look: (from: [number, number, number], to: [number, number, number], fov: number) => { camera.position.set(...from); camera.up.set(0, 1, 0); camera.lookAt(...to); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); draw(); },
      who: (i: number) => { const p = sampleTrack(actors[i]!.track, t); return [p.x, p.z]; }, info: () => ({ t, freeze: rally.freezeAt, winner: rally.winner.t, end: rally.end, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) } });
    document.body.dataset.ready = '1';
  } else {
    requestAnimationFrame((now) => { previous = now; mark0 = now; loop(now); });
  }
}
