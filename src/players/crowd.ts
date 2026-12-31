/** The random players: a small group of made-up people, spread evenly over all levels, who are the same for everybody. Any likeness to a real player is a coincidence. */
import type { Group, Known } from './known.ts';

const HERS = [
  'Amira Zandvliet', 'Belle Ravelijn', 'Carmen Duinhof', 'Daphne Wolters', 'Emine Sterrenberg', 'Fenna Oudekraan', 'Gwen Halfweg', 'Hester Muurbloem', 'Imke Zuidwind', 'Jara Kiezel',
  'Kiki van Voren', 'Liselot Strandman', 'Manon Achterberg', 'Nora Vlinderman', 'Odette Kwakkel', 'Pien Schuimer', 'Quirine Vlasveld', 'Renske Hooglob', 'Sofie Tikkers', 'Tara Weerlicht',
  'Ulrike Banning', 'Veerle Boogbal', 'Willemijn Draai', 'Xenia Sluis', 'Yara Korenaar', 'Zoë Slotemaker', 'Annelies Net', 'Britt Kantelaar', 'Colette Voorhand', 'Dieke Glasman',
] as const;
const HIS = [
  'Abel Zonderland', 'Boris Hekman', 'Cas Terugslag', 'Dries Windmolen', 'Emiel Grashoek', 'Finn Oosterhek', 'Gerben Smashoven', 'Hidde Kleverlaan', 'Idris Vuurtoren', 'Jelle Baljon',
  'Kasper Rechtsaf', 'Luuk Bandejas', 'Morris Zandkorrel', 'Nout Stoltenkamp', 'Oscar Lobbezoo', 'Pepijn Wandelaar', 'Quincy Molenwiek', 'Roel Spinhoven', 'Siem Bovenhand', 'Tobias Eikelboom',
  'Uri Zevenster', 'Victor Hoekschop', 'Walter Kunstgras', 'Xander Lijnrecht', 'Youssef Dakraam', 'Zeno Backhuis', 'Axel Driestuiver', 'Bastiaan Traliehek', 'Cyriel Ommezwaai', 'Dorus Dropveld',
] as const;

/** Six of every level, a little apart. */
const AROUND = [-0.4, -0.25, -0.1, 0.05, 0.2, 0.35] as const;
const LEVELS = 10;

/** Women and men in turn, and the numbers go around so that they don't always have the same place within a level. */
export const CROWD: readonly Known[] = Array.from({ length: LEVELS * AROUND.length }, (_, i): Known => {
  const woman = i % 2 === 0;
  const [first, ...last] = (woman ? HERS : HIS)[i >> 1]!.split(' ') as [string, ...string[]];
  const level = Math.floor(i / AROUND.length);
  const off = AROUND[(i + level) % AROUND.length]!;
  const group: Group = 'random';
  // Nobody is better than 0 or worse than 9: who would be is as far on the other side.
  const rating = level + off < 0 || level + off > 9 ? level - off / 2 : level + off;
  return { id: `rnd-${String(i + 1).padStart(2, '0')}`, group, first, last: last.join(' '), woman, rating: Math.round(rating * 100) / 100 };
});
