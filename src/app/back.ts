/**
 * The back button of the phone. Everything that can be left puts its way out on a pile, and the
 * browser gets as many steps in its history as the pile is high. So back always leaves the topmost
 * thing, and on the front page it closes the game, like in any other app. On a computer Escape does
 * the same, except that it never leaves the page.
 */

/** What lies on top of what. Two things of the same layer: the later one goes first. */
export const LAYER = { screen: 0, tab: 1, page: 2, slip: 3, menu: 4 } as const;
export type Layer = (typeof LAYER)[keyof typeof LAYER];

/** The part of `window.history` that is needed. */
export interface Steps {
  /** Adds `n` steps to go back from. */
  add(n: number): void;
  /** Goes back `n` steps. The browser reports that later with `arrived`. */
  drop(n: number): void;
}

export class BackPile {
  private readonly ways: { go: () => void; layer: Layer }[] = [];
  /** Our own steps in the history: where the browser is now, or is on its way to. */
  private depth: number;
  private dropping = false;
  private readonly steps: Steps;

  /** `depth` is more than 0 when the page was loaded again halfway. */
  constructor(steps: Steps, depth = 0) {
    this.steps = steps;
    this.depth = depth;
  }

  /** Puts a way out on the pile. Returns how to take it off. */
  add(go: () => void, layer: Layer): () => void {
    const way = { go, layer };
    this.ways.push(way);
    return () => {
      const i = this.ways.indexOf(way);
      if (i >= 0) this.ways.splice(i, 1);
    };
  }

  /** Makes the history as long as the pile is high. Called when a screen has settled. */
  settle(): void {
    if (this.dropping) return;
    const more = this.ways.length - this.depth;
    this.depth = this.ways.length;
    if (more > 0) this.steps.add(more);
    else if (more < 0) {
      this.dropping = true;
      this.steps.drop(-more);
    }
  }

  /** The browser has moved to this step. Leaves the topmost thing, unless it was our own doing. */
  arrived(depth: number): void {
    const back = depth < this.depth;
    this.depth = depth;
    if (this.dropping) this.dropping = false;
    else if (back) this.leave();
  }

  /** Leaves the topmost thing, if there is one. */
  leave(): void {
    this.ways.reduce<(typeof this.ways)[number] | null>((top, w) => (top && top.layer > w.layer ? top : w), null)?.go();
  }
}

let pile: BackPile | null = null;
let waiting = false;

/** Several things open and close in one go, so the history follows a moment later. */
function soon(): void {
  if (waiting) return;
  waiting = true;
  setTimeout(() => {
    waiting = false;
    pile?.settle();
  });
}

export function onBack(go: () => void, layer: Layer): () => void {
  const off = pile?.add(go, layer);
  soon();
  return () => {
    off?.();
    soon();
  };
}

const depthOf = (state: unknown): number => (state as { depth?: number } | null)?.depth ?? 0;

export function watchBack(): void {
  const { history } = window;
  pile = new BackPile({
    add: (n) => {
      const from = depthOf(history.state);
      for (let i = 1; i <= n; i++) history.pushState({ depth: from + i }, '');
    },
    drop: (n) => history.go(-n),
  }, depthOf(history.state));
  addEventListener('popstate', (e) => {
    pile!.arrived(depthOf(e.state));
    soon();
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return;
    pile!.leave();
    soon();
  });
  soon();
}
