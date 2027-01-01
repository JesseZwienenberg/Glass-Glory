/** The names on the boards at the big tournaments, drawn as they looked on television. Only the arenas have them. */

type Known = 'cupra' | 'heineken' | 'audemars' | 'decathlon' | 'qatar' | 'dentons' | 'bullpadel' | 'padel3' | 'ey' | 'cbc' | 'dsports' | 'bnl' | 'gnp' | 'vivir' | 'mifel' | 'veolia' | 'alpine'
  | 'wilson' | 'oysho' | 'dutyfree' | 'ooredoo' | 'matrix' | 'who' | 'philips' | 'esportcat' | 'airways';
/** A sponsor, words in the letters of the tour, or the name of a tournament next to the sign of the tour. */
export type Brand = Known | `title:${string}` | `event:${string}`;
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
interface Mark { w: number; h: number; draw: (c: Pen, ground: string) => void }
const MARKS: Record<Known, Mark> = {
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
  // The same one after the other.
  padel3: { w: 760, h: 130, draw: (c) => {
    word(c, 'Bullpadel', `italic 900 118px ${WIDE}`, 0, 68, 540);
    c.lineWidth = 15;
    c.save();
    c.translate(662, 64);
    c.rotate(-0.35);
    c.beginPath();
    c.ellipse(0, 0, 88, 52, 0, 0, 7);
    c.stroke();
    c.beginPath();
    c.ellipse(0, -10, 52, 14, 0, 3.3, 6.3);
    c.ellipse(0, 14, 52, 14, 0, 0.1, 3.1);
    c.stroke();
    c.restore();
  } },
  ey: { w: 210, h: 210, draw: (c) => {
    word(c, 'EY', `900 130px ${WIDE}`, 0, 148, 190);
    c.fillStyle = '#ffe600';
    shape(c, [[0, 74], [205, 0], [205, 36]]);
    c.fill();
  } },
  cbc: { w: 250, h: 210, draw: (c) => {
    c.beginPath();
    c.arc(125, 36, 34, 0, 7);
    c.fill();
    c.beginPath();
    c.ellipse(125, 112, 92, 34, 0, Math.PI, 0);
    c.fill();
    c.fillRect(33, 110, 184, 10);
    word(c, 'CBC', `900 100px ${WIDE}`, 30, 172, 190);
  } },
  dsports: { w: 560, h: 100, draw: (c) => word(c, 'D.SPORTS', `900 104px ${WIDE}`, 0, 54, 560) },
  // Rings that turn around a ball, in two colours.
  bnl: { w: 620, h: 190, draw: (c) => {
    c.save();
    c.translate(140, 95);
    c.rotate(-0.25);
    c.lineWidth = 9;
    for (const [rx, ry, from, to] of [[128, 84, 0, 7], [100, 62, 0.5, 5.6], [72, 40, 0, 7]] as const) {
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, from, to);
      c.stroke();
    }
    c.restore();
    word(c, 'BNL', `900 62px ${WIDE}`, 310, 38, 130);
    word(c, 'ITALY MAJOR', `800 58px ${WIDE}`, 310, 98, 310);
    word(c, 'PADEL', `900 62px ${WIDE}`, 310, 158, 190);
  } },
  gnp: { w: 440, h: 150, draw: (c) => {
    c.lineWidth = 15;
    for (let i = 0; i < 4; i++) {
      const [x, y] = [48 * Math.cos((i * Math.PI) / 4), 48 * Math.sin((i * Math.PI) / 4)];
      shape(c, [[62 - x, 62 - y], [62 + x, 62 + y]], false);
      c.stroke();
    }
    word(c, 'GNP', `700 130px ${SERIF}`, 136, 62, 300);
    word(c, 'SEGUROS', `700 30px ${WIDE}`, 170, 132, 230);
  } },
  vivir: { w: 760, h: 110, draw: (c) => word(c, 'Vivir es increíble', 'italic 700 100px "Comic Sans MS", "Segoe Print", cursive', 0, 56, 760) },
  mifel: { w: 420, h: 110, draw: (c) => {
    c.lineWidth = 20;
    for (const x of [24, 64]) {
      c.beginPath();
      c.arc(x + 20, 62, 20, Math.PI, 0);
      c.stroke();
    }
    word(c, 'Mifel', `italic 800 110px ${WIDE}`, 140, 58, 280);
  } },
  veolia: { w: 620, h: 120, draw: (c) => {
    c.lineWidth = 13;
    c.beginPath();
    c.arc(60, 60, 50, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(60, 74, 27, 0, 7);
    c.stroke();
    word(c, 'VEOLIA', `600 100px ${WIDE}`, 140, 64, 480);
  } },
  alpine: { w: 720, h: 110, draw: (c) => {
    c.lineWidth = 19;
    shape(c, [[6, 98], [92, 14], [110, 14], [110, 98]], false);
    c.stroke();
    shape(c, [[60, 66], [170, 66]], false);
    c.stroke();
    word(c, 'ALPINE', `700 104px ${WIDE}`, 220, 60, 500);
  } },
  wilson: { w: 380, h: 110, draw: (c) => word(c, 'Wilson', `italic 900 112px ${SERIF}`, 0, 58, 380) },
  oysho: { w: 460, h: 100, draw: (c) => word(c, 'OYSHO', `400 104px ${SERIF}`, 0, 54, 460) },
  dutyfree: { w: 560, h: 150, draw: (c, ground) => {
    c.beginPath();
    c.arc(75, 75, 72, 0, 7);
    c.fill();
    word(c, 'QATAR', `500 76px ${SERIF}`, 176, 42, 210);
    word(c, 'DUTY FREE', `500 76px ${SERIF}`, 176, 112, 380);
    c.fillStyle = ground;
    word(c, 'QDF', `600 60px ${SERIF}`, 22, 78, 106);
  } },
  ooredoo: { w: 528, h: 110, draw: (c) => {
    c.lineWidth = 19;
    const ring = (x: number, from = 0, to = 7): void => {
      c.beginPath();
      c.arc(x, 68, 31, from, to);
      c.stroke();
    };
    for (const x of [42, 122, 335, 416, 496]) ring(x);
    ring(206, Math.PI, 4.9);
    c.fillRect(165.5, 66, 19, 42);
    // The bar of the e, and the back of the d.
    ring(256, 0.9, 6.3);
    c.fillRect(234, 60, 60, 16);
    c.fillRect(356.5, 4, 19, 104);
  } },
  matrix: { w: 520, h: 80, draw: (c) => word(c, 'MATRIX', `500 82px ${WIDE}`, 0, 42, 520) },
  who: { w: 420, h: 130, draw: (c) => {
    word(c, 'WHO', `800 72px ${WIDE}`, 60, 34, 190);
    word(c, 'Foundation', `700 72px ${WIDE}`, 0, 98, 420);
  } },
  philips: { w: 460, h: 100, draw: (c) => word(c, 'PHILIPS', `900 104px ${WIDE}`, 0, 54, 460) },
  esportcat: { w: 480, h: 100, draw: (c) => word(c, 'esportcat', `italic 700 100px ${WIDE}`, 0, 48, 480) },
  airways: { w: 1000, h: 100, draw: (c) => word(c, 'QATAR AIRWAYS', `500 104px ${SERIF}`, 0, 54, 1000) },
};
const markOf = (id: Brand): Mark => {
  const text = id.slice(6);
  if (id.startsWith('title:')) return { w: 83 * text.length, h: 130, draw: (c) => word(c, text, `800 170px ${SANS}`, 0, 74, 83 * text.length) };
  if (!id.startsWith('event:')) return MARKS[id as Known];
  return { w: 640, h: 150, draw: (c) => {
    shape(c, [[0, 150], [70, 20], [96, 66], [120, 30], [186, 150], [140, 150], [116, 96], [92, 134], [70, 100], [44, 150]]);
    c.fill();
    word(c, 'PREMIER PADEL', `700 64px ${SANS}`, 216, 46, 400);
    word(c, text, `800 92px ${SANS}`, 216, 114, Math.min(420, 35 * text.length));
  } };
};

/** How many times wider than high one is. */
export const shapeOf = (id: Brand): number => markOf(id).w / markOf(id).h;

/** Draws one as large as fits around this place. */
export function brand(c: Pen, id: Brand, x: number, y: number, w: number, h: number, color = '#ffffff', ground = '#07080b'): void {
  const m = markOf(id);
  const k = Math.min(w / m.w, h / m.h);
  c.save();
  c.translate(x - (m.w * k) / 2, y - (m.h * k) / 2);
  c.scale(k, k);
  c.fillStyle = c.strokeStyle = color;
  m.draw(c, ground);
  c.restore();
}
