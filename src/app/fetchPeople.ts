/**
 * Getting the people I know from the Padel app. That app is behind a Google sign-in, which does the work of a login here: whoever can't get in there has no list to send.
 * The game only opens its page in a tab and waits for what that sends back; nothing here is a secret. See `docs/REAL_PLAYERS.md`.
 */
import { signal } from '@preact/signals';
import { unpackFile, unpackPeople, type Receipt } from '../players/parcel.ts';
import type { Known } from '../players/known.ts';
import { keepPeople } from './people.ts';

/** Where the Padel app is. Only messages from this address count. `VITE_PADEL` is for trying it with one that runs on this computer. */
export const PADEL: string = (import.meta.env.VITE_PADEL as string | undefined) ?? 'https://padel-163321637486.europe-west4.run.app';

/** How it went, for the settings. */
export const post = signal<'idle' | 'waiting' | 'got' | 'nothing' | 'blocked'>('idle');

let tab: Window | null = null;

async function take(people: Known[] | null): Promise<number> {
  if (people) await keepPeople(people);
  post.value = people ? 'got' : 'nothing';
  return people?.length ?? 0;
}

async function hear(e: MessageEvent): Promise<void> {
  if (!tab || e.origin !== PADEL || e.source !== tab) return;
  const people = unpackPeople(e.data);
  // Other messages can come out of that tab too. Only a parcel without anybody is worth a word.
  if (!people && (e.data as { padelApp?: unknown } | null)?.padelApp !== 'people') return;
  const receipt: Receipt = { glassGlory: 'got', count: await take(people) };
  tab?.postMessage(receipt, PADEL);
}

/** Has to be called from a tap, or the browser does not open the tab. */
export function askPadel(): void {
  // Added once: the browser knows that it is the same function.
  window.addEventListener('message', hear);
  tab = window.open(`${PADEL}/game`, '_blank');
  post.value = tab ? 'waiting' : 'blocked';
}

/** The way round, for when the two tabs have lost each other. */
export async function readFrom(file: Blob): Promise<void> {
  await take(unpackFile(await file.text()));
}
