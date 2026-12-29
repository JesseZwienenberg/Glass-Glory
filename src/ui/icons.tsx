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
export const Whistle = icon('M3 9h11l7-3v5h-4a6 6 0 1 1-11-2M9 6V3');
/** The court over my own shoulder. */
export const Head = icon('M8.5 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM2 21c0-7 13-7 13 0M16 5h3l3 8h-5');
/** The court through my own eyes. */
export const Eye = icon('M2 12c5-7 15-7 20 0-5 7-15 7-20 0zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z');
/** Points that go by quickly. */
export const Forward = icon('M4 6l7 6-7 6zM13 6l7 6-7 6z');
/** Something is shown again. */
export const Rewind = icon('M20 6l-7 6 7 6zM11 6l-7 6 7 6z');
