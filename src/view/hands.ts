/** The fingers on a replay: one turns the camera, two bring it closer or further away, and one that hardly moves is a tap. */

/** Pixels that a finger has to move before it turns the camera and is no tap any more. */
const TAKES = 8;
/** Milliseconds in which a click still belongs to the finger that has just left. */
const ECHO = 120;

interface Spot { x: number; y: number }

export interface Does {
  /** Whether there is a replay to turn. */
  watching: () => boolean;
  /** Right before a touch turns the camera for the first time. */
  takes: () => void;
  turn: (dx: number, dy: number) => void;
  /** Two fingers are this many times as far apart. */
  zoom: (k: number) => void;
  /** The last finger of a touch that turned the camera has left. */
  leaves: () => void;
}

export class Hands {
  private readonly down = new Map<number, Spot>();
  /** This touch has turned the camera, or had two fingers: it is no tap. */
  private turned = false;
  private two = false;
  private gone = -Infinity;

  private readonly does: Does;

  constructor(does: Does) {
    this.does = does;
  }

  /** A finger is on its way with the camera. One that only rests on the picture asks for nothing. */
  get busy(): boolean {
    return this.turned && this.down.size > 0;
  }

  /** The click that comes now is from a finger that turned the camera or pinched, also when others are still there. */
  get dragged(): boolean {
    return (this.down.size > 0 && (this.turned || this.two)) || performance.now() - this.gone < ECHO;
  }

  /** Another replay starts: what is on the screen now has nothing to do with it. */
  clear(): void {
    this.down.clear();
    this.turned = this.two = false;
  }

  /** From now on fingers on this element count. The result lets go of it. */
  on(el: HTMLElement): () => void {
    const off = new AbortController();
    const listen = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', f: (e: PointerEvent) => void): void => el.addEventListener(name, f, { signal: off.signal });
    const { down, does } = this;
    /** How far apart two fingers are, and the middle between them. */
    const span = (): Spot & { wide: number } => {
      const [a, b] = [...down.values()] as [Spot, Spot];
      return { wide: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    listen('pointerdown', (e) => {
      // The first finger on the screen: whatever we still think is there has gone without telling.
      if (e.isPrimary || !down.size) this.clear();
      if (!does.watching() || down.size > 1) return;
      el.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.two ||= down.size > 1;
    });
    listen('pointermove', (e) => {
      const was = down.get(e.pointerId);
      if (!was || !does.watching()) return;
      const now = { x: e.clientX, y: e.clientY };
      if (!this.turned && down.size < 2 && Math.hypot(now.x - was.x, now.y - was.y) <= TAKES) return;
      if (!this.turned) does.takes();
      this.turned = true;
      if (down.size < 2) does.turn(now.x - was.x, now.y - was.y);
      else {
        const before = span();
        Object.assign(was, now);
        const after = span();
        does.zoom(after.wide / before.wide);
        does.turn(after.x - before.x, after.y - before.y);
      }
      Object.assign(was, now);
    });
    const leave = (e: PointerEvent): void => {
      if (!down.delete(e.pointerId) || down.size || !(this.turned || this.two)) return;
      this.gone = performance.now();
      if (this.turned) does.leaves();
    };
    listen('pointerup', leave);
    listen('pointercancel', leave);
    return () => {
      off.abort();
      this.clear();
    };
  }
}
