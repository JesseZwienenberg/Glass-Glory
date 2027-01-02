/** A handful of line icons, drawn to match the slanted type. */
const icon = (d: string) => () => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);

export const Back = icon('M15 5l-7 7 7 7');
export const Up = icon('M5 15l7-7 7 7');
export const Down = icon('M5 9l7 7 7-7');
export const Sides = icon('M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4');
export const Next = icon('M9 5l7 7-7 7');
export const Menu = icon('M5 7h14M5 12h14M5 17h9');
export const Close = icon('M6 6l12 12M18 6L6 18');
export const Question = icon('M8 9c0-5.5 8-5.5 8 0 0 3-4 3-4 6.5M12 18.5v1.5');
/** Straight up: turn it to where the wind blows. */
export const Arrow = icon('M12 21V4M5 11l7-7 7 7');
/** The court from above. */
export const Flat = icon('M6 3h12v18H6zM6 12h12M6 7h12M6 17h12M12 7v10');
/** The court in perspective. */
export const Deep = icon('M8 5h8l5 14H3zM5.4 12h13.2');
/** The court as on television: low, and on a screen. */
export const Screen = icon('M2 4h20v16H2zM8.5 9h7l3.5 7.5H5zM7 12h10');
export const Whistle = icon('M3 9h11l7-3v5h-4a6 6 0 1 1-11-2M9 6V3');
/** The court over my own shoulder. */
export const Head = icon('M8.5 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM2 21c0-7 13-7 13 0M16 5h3l3 8h-5');
/** The court through my own eyes. */
export const Eye = icon('M2 12c5-7 15-7 20 0-5 7-15 7-20 0zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z');
/** Television. */
export const Reel = icon('M3 8h12v10H3zM15 12l6-3v8l-6-3M6 8l-2-4M12 8l3-4');
/** Around the court, whichever way I like. */
export const Free = icon('M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM4.5 8C6 4.800 9 3 12 3c4 0 7.500 2.500 8.600 6M21 4v5h-5M19.500 16c-1.500 3.200-4.500 5-7.500 5-4 0-7.500-2.500-8.600-6M3 20v-5h5');
export const Pause = icon('M8 5v14M16 5v14');
/** And on again. */
export const Go = icon('M7 5l11 7-11 7z');
/** Points that go by quickly. */
export const Forward = icon('M4 6l7 6-7 6zM13 6l7 6-7 6z');
/** Something is shown again. */
export const Rewind = icon('M20 6l-7 6 7 6zM11 6l-7 6 7 6z');
/** A magnifier, two links of a chain, and something to play with. */
export const Find = icon('M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.500 15.500L21 21');
export const Link = icon('M9 15l6-6M8 11l-3 3a3.500 3.500 0 0 0 5 5l3-3M11 8l3-3a3.500 3.500 0 0 1 5 5l-3 3');
export const Pad = icon('M8 7h8c4 0 6 11 3.500 11-2 0-2.500-4-4.500-4H9c-2 0-2.500 4-4.500 4C2 18 4 7 8 7zM8.500 9v3M7 10.500h3M15.500 10.500h.1');
/** A phone on its side, and the way that it turned. */
export const Turned = icon('M3 11h18v10H3zM6 7c2-4 8-5 12-2M18 1.500V5h-3.500');
