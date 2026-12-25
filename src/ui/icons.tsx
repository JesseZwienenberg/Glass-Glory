/** A handful of line icons, drawn to match the slanted type. */
const icon = (d: string) => () => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);

export const Back = icon('M15 5l-7 7 7 7');
export const Next = icon('M9 5l7 7-7 7');
export const Menu = icon('M5 7h14M5 12h14M5 17h9');
export const Close = icon('M6 6l12 12M18 6L6 18');
/** The court from above. */
export const Flat = icon('M6 3h12v18H6zM6 12h12M6 7h12M6 17h12M12 7v10');
/** The court in perspective. */
export const Deep = icon('M8 5h8l5 14H3zM5.4 12h13.2');
export const Whistle = icon('M3 9h11l7-3v5h-4a6 6 0 1 1-11-2M9 6V3');
