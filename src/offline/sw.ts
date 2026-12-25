/**
 * The offline copy of the game. The build puts it next to `index.html` as `sw.js` and fills in the
 * list of files (`tools/offline.ts`). No imports and no exports: the browser runs it as a plain script.
 *
 * - Every version of the game has its own box with all its files. A box is only used when it is
 *   complete and every file is exactly what the build made, so versions never get mixed.
 * - The game always starts from the box, with or without a connection.
 * - A new version is fetched in the background and waits until the page says `go` (`src/app/update.ts`).
 */
declare const __FILES__: Record<string, string>;

interface Later extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface Fetching extends Later {
  request: Request;
  respondWith(p: Promise<Response>): void;
}
interface Scope {
  registration: ServiceWorkerRegistration;
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(kind: 'install' | 'activate', f: (e: Later) => void): void;
  addEventListener(kind: 'fetch', f: (e: Fetching) => void): void;
  addEventListener(kind: 'message', f: (e: MessageEvent) => void): void;
}

{
  const me = self as unknown as Scope;
  /** Path below the scope, and the SHA-256 of what is in it. */
  const files = __FILES__;
  const PREFIX = 'glass-and-glory-';
  const START = 'index.html';
  const home = me.registration.scope;
  const urlOf = (path: string): string => new URL(path, home).href;

  const sha = async (data: BufferSource): Promise<string> =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');

  /** This version is named after its files. */
  const box = sha(new TextEncoder().encode(JSON.stringify(files))).then((h) => PREFIX + h.slice(0, 16));
  /** Our boxes, the newest first. Other games may live on the same address. */
  const boxes = async (): Promise<string[]> => (await caches.keys()).filter((k) => k.startsWith(PREFIX)).reverse();

  async function good(r: Response | undefined, hash: string): Promise<Response | null> {
    return r?.ok && (await sha(await r.clone().arrayBuffer())) === hash ? r : null;
  }

  async function bring(path: string, hash: string): Promise<Response> {
    for (const name of await boxes()) {
      const had = await good(await (await caches.open(name)).match(urlOf(path)), hash);
      if (had) return had;
    }
    // Just after a release the network may still hand out the old file. A question it has not heard before gets the new one.
    for (const url of [urlOf(path), `${urlOf(path)}?${hash.slice(0, 12)}`]) {
      const got = await good(await fetch(url, { cache: 'no-cache' }), hash);
      if (got) return got;
    }
    throw new Error(`${path} is not the file this version was built with`);
  }

  me.addEventListener('install', (e) => {
    e.waitUntil((async () => {
      const all = await Promise.all(Object.entries(files).map(async ([path, hash]) => [path, await bring(path, hash)] as const));
      const cache = await caches.open(await box);
      await Promise.all(all.map(([path, r]) => cache.put(urlOf(path), r)));
    })());
  });

  me.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
      const mine = await box;
      // One older version stays: a page that is still open may need a file of it.
      const old = (await boxes()).filter((k) => k !== mine).slice(1);
      await Promise.all(old.map((k) => caches.delete(k)));
      await me.clients.claim();
    })());
  });

  me.addEventListener('message', (e) => {
    if (e.data === 'go') void me.skipWaiting();
  });

  async function answer(path: string, request: Request): Promise<Response> {
    const mine = await box;
    for (const name of [mine, ...(await boxes()).filter((k) => k !== mine)]) {
      const had = await (await caches.open(name)).match(urlOf(path));
      if (had) return had;
    }
    return fetch(request);
  }

  me.addEventListener('fetch', (e) => {
    const { request } = e;
    const url = new URL(request.url);
    if (request.method !== 'GET' || !url.href.startsWith(home)) return;
    const path = url.href.slice(home.length).replace(/[?#].*$/, '') || START;
    // Files of an older version are not in the list, but may still be in its box.
    if (path in files || path.startsWith('assets/')) e.respondWith(answer(path, request));
  });
}
