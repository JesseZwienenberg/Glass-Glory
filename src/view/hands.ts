/** The fingers on a replay: one turns the camera, two bring it closer or further away. */

/** Pixels that a finger has to move before it turns the camera: one that only rests there asks for nothing. */
const TAKES = 8;

interface Spot { x: number; y: number }

export interface Does {
  /** Whether there is a replay to turn. */
  watching: () => boolean;
  /** Right before a touch turns the camera for the first time. */
  takes: () => void;
  turn: (dx: number, dy: number) => void;
  /** Two fingers are this many times as far apart. */
  zoom: (k: number) => void;
}

export class Hands {
  private readonly down = new Map<number, Spot>();
  /** This touch has turned the camera. */
  private turned = false;

  private readonly does: Does;

  constructor(does: Does) {
    this.does = does;
  }

  /** Another replay starts: what is on the screen now has nothing to do with it. */
  clear(): void {
    this.down.clear();
    this.turned = false;
  }

  /** From now on fingers on this element count. */
  on(el: HTMLElement): void {
    const { down, does } = this;
    /** How far apart two fingers are, and the middle between them. */
    const span = (): Spot & { wide: number } => {
      const [a, b] = [...down.values()] as [Spot, Spot];
      return { wide: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    el.addEventListener('pointerdown', (e) => {
      // The first finger on the screen: whatever we still think is there has gone without telling.
      if (e.isPrimary || !down.size) this.clear();
      if (!does.watching() || down.size > 1) return;
      el.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    el.addEventListener('pointermove', (e) => {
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
    const leave = (e: PointerEvent): void => void down.delete(e.pointerId);
    el.addEventListener('pointerup', leave);
    el.addEventListener('pointercancel', leave);
  }
}
