/**
 * Makes the small faces to choose from in a friendly (`src/ui/portraits`): me, the club, the professionals and the random players, in the light of the first court. Do it again
 * when one of them has got another face, or other hair. It takes a minute.
 *   npx vite --port 5199 &   NODE_PATH=$(npm root -g) node tools/portraits.cjs
 */
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 560, height: 640 } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto('http://localhost:5199/Glass-Glory/?lab');
  await page.waitForSelector('body[data-ready]', { timeout: 120_000 });
  const { ids, url } = await page.evaluate(async () => {
    const at = '/Glass-Glory/src/';
    const [{ PARTNER, RIVALS }, { PROFESSIONALS }, { CROWD }, { YOU }, { PORTRAIT: { wide, tall, row, ground } }] = await Promise.all([
      import(`${at}data/cast.ts`), import(`${at}data/professionals.ts`), import(`${at}players/crowd.ts`), import(`${at}match/friendly.ts`), import(`${at}app/portraits.ts`),
    ]);
    const ids = [YOU, PARTNER.id, ...RIVALS.flatMap((r) => r.players.map((p) => p.id)), ...PROFESSIONALS.map((p) => p.id), ...CROWD.map((p) => p.id)];
    window.lab.director.covered = true;
    const sheet = document.createElement('canvas');
    [sheet.width, sheet.height] = [row * wide, Math.ceil(ids.length / row) * tall];
    const pen = sheet.getContext('2d');
    pen.fillStyle = ground;
    pen.fillRect(0, 0, sheet.width, sheet.height);
    for (const [i, id] of ids.entries()) {
      const img = new Image();
      img.src = await window.lab.drawFace(id, 1);
      await img.decode();
      pen.drawImage(img, (i % row) * wide, Math.floor(i / row) * tall);
    }
    return { ids, url: sheet.toDataURL('image/webp', 0.8) };
  });
  const to = join(__dirname, '../src/ui/portraits');
  writeFileSync(join(to, 'portraits.webp'), Buffer.from(url.split(',')[1], 'base64'));
  writeFileSync(join(to, 'portraits.json'), `${JSON.stringify(ids)}\n`);
  console.log(`${ids.length} faces`);
  await browser.close();
})();
