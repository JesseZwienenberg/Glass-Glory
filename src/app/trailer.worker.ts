/** Plays matches of the best pairs in the world in the background, and keeps what is worth a place behind the front page. */
import { PROFESSIONALS } from '../data/professionals.ts';
import { Scout, type Clip } from '../match/reel.ts';

/** The first question brings the seed along. Every question gets one clip. */
export type Wish = { seed: number };
export type Found = Clip;

let scout: Scout | null = null;
self.onmessage = (e: MessageEvent<Wish>): void => {
  scout ??= new Scout(PROFESSIONALS, e.data.seed);
  self.postMessage(scout.next() satisfies Found);
};
