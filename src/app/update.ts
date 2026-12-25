/**
 * Playing without a connection, installing, and new versions. The offline copy itself is
 * `src/offline/sw.ts`. A new version only takes over on the front page, where nothing gets lost.
 */
import { effect, signal } from '@preact/signals';
import { screen, settingsOpen } from './state.ts';
import { settled } from './store.ts';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** The browser's offer to put the game on the home screen, while there is one. */
const offer = signal<InstallEvent | null>(null);
export const canInstall = (): boolean => offer.value !== null;

/** Everything needed to play is on the phone. */
export const offlineReady = signal(false);

/** Not more often than this, in milliseconds. */
const LOOK_AGAIN = 60_000;

export async function install(): Promise<void> {
  const o = offer.value;
  // The browser accepts one answer per offer.
  offer.value = null;
  await o?.prompt();
}

function watchInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer.value = e as InstallEvent;
  });
  addEventListener('appinstalled', () => {
    offer.value = null;
  });
}

async function watchVersions(): Promise<void> {
  const sw = navigator.serviceWorker;
  /** A complete new version that waits for us. */
  const next = signal<ServiceWorker | null>(null);
  /** Another tab has already switched to a new version. */
  const switched = signal(false);
  let had = sw.controller !== null;
  sw.addEventListener('controllerchange', () => {
    if (had) switched.value = true;
    had = true;
  });
  let leaving = false;
  effect(() => {
    if (screen.value !== 'home' || settingsOpen.value || leaving) return;
    if (switched.value) {
      leaving = true;
      void settled().then(() => location.reload());
    } else next.value?.postMessage('go');
  });

  const r = await sw.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
  const follow = (w: ServiceWorker | null): void => {
    if (!w) return;
    const see = (): void => {
      if (w.state === 'activated') offlineReady.value = true;
      // The very first version does not have to wait for anybody.
      if (w.state === 'installed' && r.active) next.value = w;
      if (w.state === 'redundant' && next.peek() === w) next.value = null;
    };
    see();
    w.addEventListener('statechange', see);
  };
  follow(r.active);
  follow(r.waiting);
  follow(r.installing);
  r.addEventListener('updatefound', () => follow(r.installing));

  // The browser looks by itself too, but it takes its time, and an installed game can stay open for days.
  let last = r.active ? 0 : Date.now();
  const look = (): void => {
    if (document.hidden || Date.now() - last < LOOK_AGAIN) return;
    last = Date.now();
    // Without a connection this fails, and that is fine.
    r.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', look);
  effect(() => {
    if (screen.value === 'home') look();
  });
}

/** Called once at the start. Test pages (`?lab`) and the development server go without. */
export function stayFresh(): void {
  watchInstall();
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || new URLSearchParams(location.search).has('lab')) return;
  const start = (): void => void watchVersions().catch(() => {});
  // The first picture comes before the offline copy.
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
