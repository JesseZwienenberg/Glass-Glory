/**
 * Takes the pictures of the people in a full stand (`src/view/bodies/stand.webp`): the people of `src/view/watchers.ts`, seen from three sides, quiet and
 * clapping. The upper half has their colours and the lower half where they are, because no picture in the game may be see-through.
 *   npx vite --port 5199 &   NODE_PATH=$(npm root -g) node tools/bodies/stands.cjs /tmp/stand.png
 *   ffmpeg -i /tmp/stand.png -quality 82 src/view/bodies/stand.webp
 * The numbers here are the ones of `SHEET` in `src/view/venues/stands.ts`.
 */
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stand</title>' }));
  await page.goto('http://localhost:5199/Glass-Glory/blank');
  const url = await page.evaluate(async () => {
    const at = '/Glass-Glory/src/view/';
    const [{ loadBodies }, { crowdOf }, { crowdPicture }, { SHEET }, THREE] = await Promise.all([
      import(`${at}bodies.ts`), import(`${at}watchers.ts`), import(`${at}skin.ts`), import(`${at}venues/stands.ts`), import('/Glass-Glory/node_modules/.vite/deps/three.js'),
    ]);
    await loadBodies();
    const { people, turns, wide, tall, low, px, row } = SHEET;
    const [w, h] = [Math.round(wide * px), Math.round(tall * px)];
    const BIG = 4;
    const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
    gl.setSize(w * BIG, h * BIG);
    const eye = new THREE.OrthographicCamera(-wide / 2, wide / 2, low + tall, low, 0.1, 10);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#ffffff', 2.4);
    // The court is the brightest thing in the hall: light from in front and a little from above.
    scene.add(new THREE.HemisphereLight('#ffffff', '#8fa0c8', 1.5), sun);
    let seed = 77;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const coats = ['#e9e7e2', '#d9dbe2', '#1c1e26', '#2b2f3c', '#f2f0ea', '#8d3a3a', '#39507a', '#cfc7b8', '#4a4d57', '#e8d9d4', '#202a44', '#6f7686', '#b9c6da', '#c14b4b', '#31463f', '#efefef'];
    const cells = 2 * turns.length;
    const rows = Math.ceil((people * cells) / row);
    const out = document.createElement('canvas');
    out.width = row * w;
    out.height = 2 * rows * h;
    const c = out.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#000';
    c.fillRect(0, 0, out.width, out.height);
    const small = document.createElement('canvas');
    [small.width, small.height] = [w, h];
    const s = small.getContext('2d', { willReadFrequently: true });
    s.imageSmoothingQuality = 'high';
    for (let i = 0; i < people; i++) {
      // Nobody who gets up when they are glad: that would not fit.
      let g;
      const glad = () => {
        const [a, b] = [g.getAttribute('position').clone(), g.getAttribute('cheer')];
        for (let k = 0; k < a.count; k++) a.setXYZ(k, a.getX(k) + b.getX(k), a.getY(k) + b.getY(k), a.getZ(k) + b.getZ(k));
        return a;
      };
      const high = (a) => Math.max(...Array.from({ length: a.count }, (_, k) => a.getY(k)));
      do g = crowdOf([{ x: 0, y: 0, z: 0, turn: 0, seat: 0.42 }], [coats[i % coats.length]], rnd, 0.75); while (high(glad()) > low + tall - 0.02);
      const poses = [g.getAttribute('position'), glad()];
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: crowdPicture(), vertexColors: true, roughness: 0.9 }));
      scene.add(mesh);
      poses.forEach((pose, p) => {
        g.setAttribute('position', pose);
        turns.forEach((turn, t) => {
          const a = (turn * Math.PI) / 180;
          eye.position.set(5 * Math.sin(a), 0, 5 * Math.cos(a));
          eye.lookAt(0, 0, 0);
          sun.position.set(0.8, 1.6, 2.4);
          gl.setClearColor('#000000', 0);
          gl.render(scene, eye);
          s.clearRect(0, 0, w, h);
          s.drawImage(gl.domElement, 0, 0, w, h);
          const img = s.getImageData(0, 0, w, h);
          const d = img.data;
          const mask = new ImageData(w, h);
          for (let k = 0; k < w * h; k++) {
            mask.data.fill(d[4 * k + 3], 4 * k, 4 * k + 3);
            mask.data[4 * k + 3] = 255;
          }
          // What isn't somebody gets the colour of whoever is next to it, so that no dark edge can be seen around them.
          for (let pass = 0; pass < 10; pass++) {
            const was = d.slice();
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
              const k = 4 * (y * w + x);
              if (was[k + 3] > 100) continue;
              const sum = [0, 0, 0, 0];
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                const [nx, ny] = [x + dx, y + dy];
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                const q = 4 * (ny * w + nx);
                if (was[q + 3] <= 100) continue;
                for (let v = 0; v < 3; v++) sum[v] += was[q + v];
                sum[3]++;
              }
              if (sum[3]) d.set([sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], 255], k);
            }
          }
          for (let k = 3; k < d.length; k += 4) d[k] = 255;
          const cell = i * cells + p * turns.length + t;
          const [x, y] = [(cell % row) * w, Math.floor(cell / row) * h];
          c.putImageData(img, x, y);
          c.putImageData(mask, x, y + rows * h);
        });
      });
      scene.remove(mesh);
    }
    return out.toDataURL('image/png');
  });
  writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
})();
