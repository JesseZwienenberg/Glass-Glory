/** Hands the heavy thinking to a few workers and keeps the answers. */
import type { MatchSetup } from '../sim/match.ts';
import type { Judgement, Weighed } from '../match/review.ts';
import type { Answer, Ask } from '../match/review.worker.ts';
import type { PointLog } from '../match/session.ts';

type Job = { ask: Ask; done: (a: Answer) => void; urgent: boolean };

/** One core stays free for the picture. */
const HANDS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));

class Lab {
  private readonly idle: Worker[] = [];
  private readonly busy = new Map<Worker, Job>();
  private queue: Job[] = [];
  private made = 0;
  private next = 1;

  judge(setup: MatchSetup, me: number, log: PointLog, key: number, step: number): Promise<Judgement> {
    return new Promise((done) => {
      this.add({ ask: { id: this.next++, kind: 'judge', setup, me, log, key, step }, done: (a) => done(a.result as Judgement), urgent: false });
    });
  }

  advise(setup: MatchSetup, me: number, log: PointLog): Promise<Weighed> {
    return new Promise((done) => {
      this.add({ ask: { id: this.next++, kind: 'advise', setup, me, log }, done: (a) => done(a.result as Weighed), urgent: true });
    });
  }

  /** Forgets everything that has not started yet. */
  clear(): void {
    this.queue = [];
  }

  private add(j: Job): void {
    if (j.urgent) this.queue.unshift(j);
    else this.queue.push(j);
    this.feed();
  }

  private feed(): void {
    while (this.queue.length) {
      let w = this.idle.pop();
      if (!w) {
        if (this.made >= HANDS) return;
        this.made++;
        w = new Worker(new URL('../match/review.worker.ts', import.meta.url), { type: 'module' });
        const worker = w;
        worker.onmessage = (e: MessageEvent<Answer>) => {
          const job = this.busy.get(worker);
          this.busy.delete(worker);
          this.idle.push(worker);
          job?.done(e.data);
          this.feed();
        };
        worker.onerror = () => {
          // A broken job must not take the others with it.
          this.busy.delete(worker);
          worker.terminate();
          this.made--;
          this.feed();
        };
      }
      const job = this.queue.shift()!;
      this.busy.set(w, job);
      w.postMessage(job.ask);
    }
  }
}

export const lab = new Lab();
