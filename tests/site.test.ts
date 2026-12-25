import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import config from '../vite.config.ts';
import { listFiles } from '../tools/offline.ts';

const BASE = '/Glass-Glory/';

test('the site is built for the GitHub Pages address', () => {
  expect((config as { base?: string }).base).toBe(BASE);
});

test('the front page loads its files relative to the base path', () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html).not.toMatch(/(src|href)="\/(?!\/)/);
});

test('the phone finds everything it needs to install the game', () => {
  const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { id: string; icons: { src: string; sizes: string; purpose?: string }[] };
  expect(m.id).toBe(BASE);
  for (const { src, sizes } of m.icons) {
    const png = readFileSync(join('public', src));
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
  expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  expect(existsSync('src/offline/sw.ts')).toBe(true);
});

test('the offline copy lists every file, and changes when a file changes', () => {
  const folder = mkdtempSync(join(tmpdir(), 'site-'));
  try {
    mkdirSync(join(folder, 'assets'));
    for (const f of ['index.html', 'assets/a.js', 'sw.js']) writeFileSync(join(folder, f), f);
    const before = listFiles(folder);
    expect(Object.keys(before)).toEqual(['assets/a.js', 'index.html']);
    writeFileSync(join(folder, 'index.html'), 'new');
    const after = listFiles(folder);
    expect(after['index.html']).not.toBe(before['index.html']);
    expect(after['assets/a.js']).toBe(before['assets/a.js']);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
