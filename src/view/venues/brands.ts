/** The names on the boards at the Rotterdam P2, drawn as they looked there. Only the Ahoy has them. */

export type Brand = 'cupra' | 'heineken' | 'audemars' | 'decathlon' | 'qatar' | 'dentons' | 'bullpadel' | 'ey' | 'premier' | 'rotterdam';
type Pen = CanvasRenderingContext2D;

const SANS = '"Barlow Condensed", "Arial Narrow", sans-serif';
const WIDE = 'Arial, Roboto, Helvetica, sans-serif';
const SERIF = 'Georgia, "Noto Serif", "Times New Roman", serif';

/** One word with its left at `x` and its middle at `y`, exactly `w` wide whatever font there is. */
function word(c: Pen, text: string, font: string, x: number, y: number, w: number): void {
  c.save();
  c.font = font;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.translate(x, y);
  c.scale(w / Math.max(1, c.measureText(text).width), 1);
  c.fillText(text, 0, 0);
  c.restore();
}

function shape(c: Pen, points: readonly (readonly [number, number])[], close = true): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}

function star(c: Pen, x: number, y: number, r: number): void {
  shape(c, Array.from({ length: 10 }, (_, i) => {
    const [a, k] = [(i * Math.PI) / 5, i % 2 ? r * 0.4 : r];
    return [x + k * Math.sin(a), y - k * Math.cos(a)] as const;
  }));
  c.fill();
}

/** The horned emblem, 100 wide and 86 high. */
function emblem(c: Pen, x: number, y: number, k: number, ground: string): void {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const half = [[0, 0], [33, 11], [45, 24], [50, 24]] as const;
  const low = [[50, 86], [42, 78], [36, 56], [17, 33]] as const;
  const other = (p: readonly (readonly [number, number])[]): [number, number][] => p.map(([a, b]): [number, number] => [100 - a, b]).reverse();
  shape(c, [...half, ...other(half), ...other(low), ...low]);
  c.fill();
  c.strokeStyle = ground;
  c.lineWidth = 5;
  for (const s of [1, -1]) {
    shape(c, ([[17, 14], [38, 30], [45, 42], [40, 60]] as const).map(([a, b]) => [50 + s * (a - 50), b] as const), false);
    c.stroke();
  }
  shape(c, [[50, 44], [55, 53], [50, 68], [45, 53]]);
  c.fillStyle = ground;
  c.fill();
  c.restore();
}

/** Every letter in lines, 130 wide and 100 high. */
const LETTERS: readonly (readonly (readonly [number, number])[])[][] = [
  [[[130, 11], [26, 11], [11, 26], [11, 74], [26, 89], [130, 89]]],
  [[[11, 0], [11, 74], [26, 89], [104, 89], [119, 74], [119, 0]]],
  [[[11, 100], [11, 11], [106, 11], [119, 24], [119, 48], [106, 61], [30, 61]]],
  [[[11, 100], [11, 11], [106, 11], [119, 24], [119, 48], [106, 61], [30, 61]], [[84, 61], [119, 100]]],
  [[[11, 100], [11, 28], [28, 11], [119, 11], [119, 100]], [[11, 62], [119, 62]]],
];

/** How large every one is drawn before it is scaled, and how. The colour is set already; `ground` is what shows through it. */
const MARKS: Record<Brand, { w: number; h: number; draw: (c: Pen, ground: string) => void }> = {
  cupra: { w: 1010, h: 136, draw: (c, ground) => {
    emblem(c, 0, 0, 1.58, ground);
    c.lineWidth = 21;
    LETTERS.forEach((lines, i) => {
      c.save();
      c.translate(228 + i * 157, 22);
      for (const l of lines) {
        shape(c, l, false);
        c.stroke();
      }
      c.restore();
    });
  } },
  heineken: { w: 900, h: 130, draw: (c) => {
    word(c, 'Heineken', `900 118px ${SERIF}`, 0, 70, 500);
    star(c, 582, 66, 52);
    c.fillRect(642, 60, 40, 12);
    word(c, '0.0', `800 124px ${SANS}`, 694, 70, 150);
    c.fillRect(856, 60, 40, 12);
  } },
  audemars: { w: 1040, h: 120, draw: (c) => {
    word(c, 'AP', `700 118px ${SERIF}`, 0, 62, 140);
    word(c, 'AUDEMARS PIGUET', `700 74px ${SERIF}`, 210, 64, 830);
  } },
  decathlon: { w: 800, h: 120, draw: (c, ground) => {
    c.save();
    c.translate(66, 60);
    c.rotate(-0.6);
    c.beginPath();
    c.ellipse(0, 0, 66, 42, 0, 0, 7);
    c.fill();
    c.strokeStyle = ground;
    c.lineWidth = 11;
    c.beginPath();
    c.ellipse(8, 0, 40, 18, 0, 2.2, 6);
    c.stroke();
    c.restore();
    word(c, 'DECATHLON', `italic 800 112px ${WIDE}`, 148, 64, 650);
  } },
  qatar: { w: 430, h: 150, draw: (c) => {
    word(c, 'QATAR', `400 116px ${SERIF}`, 0, 52, 430);
    word(c, 'AIRWAYS', `400 54px ${SERIF}`, 120, 124, 300);
  } },
  // Black on a white label with a point.
  dentons: { w: 640, h: 150, draw: (c, ground) => {
    shape(c, [[0, 0], [565, 0], [640, 75], [565, 150], [0, 150]]);
    c.fill();
    c.fillStyle = ground;
    word(c, 'DENTONS', `900 88px ${WIDE}`, 44, 80, 490);
  } },
  bullpadel: { w: 420, h: 330, draw: (c) => {
    c.lineWidth = 26;
    c.save();
    c.translate(210, 105);
    c.rotate(-0.35);
    c.beginPath();
    c.ellipse(0, 0, 140, 88, 0, 0, 7);
    c.stroke();
    c.beginPath();
    c.ellipse(0, -16, 84, 24, 0, 3.3, 6.3);
    c.ellipse(0, 24, 84, 24, 0, 0.1, 3.1);
    c.stroke();
    c.restore();
    word(c, 'BULLPADEL', `800 92px ${SANS}`, 0, 286, 420);
  } },
  ey: { w: 210, h: 210, draw: (c) => {
    word(c, 'EY', `900 130px ${WIDE}`, 0, 148, 190);
    c.fillStyle = '#ffe600';
    shape(c, [[0, 74], [205, 0], [205, 36]]);
    c.fill();
  } },
  premier: { w: 640, h: 150, draw: (c) => {
    shape(c, [[0, 150], [70, 20], [96, 66], [120, 30], [186, 150], [140, 150], [116, 96], [92, 134], [70, 100], [44, 150]]);
    c.fill();
    word(c, 'PREMIER PADEL', `700 64px ${SANS}`, 216, 46, 400);
    word(c, 'ROTTERDAM P2', `800 92px ${SANS}`, 216, 114, 420);
  } },
  rotterdam: { w: 1000, h: 130, draw: (c) => word(c, 'ROTTERDAM P2', `800 170px ${SANS}`, 0, 74, 1000) },
};

/** Draws one as large as fits around this place. */
export function brand(c: Pen, id: Brand, x: number, y: number, w: number, h: number, color = '#ffffff', ground = '#07080b'): void {
  const m = MARKS[id];
  const k = Math.min(w / m.w, h / m.h);
  c.save();
  c.translate(x - (m.w * k) / 2, y - (m.h * k) / 2);
  c.scale(k, k);
  c.fillStyle = c.strokeStyle = color;
  m.draw(c, ground);
  c.restore();
}
