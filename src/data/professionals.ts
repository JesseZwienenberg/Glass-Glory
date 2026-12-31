/**
 * The twenty best men and the twenty best women of the world ranking: see `Known` in `src/players/known.ts` for what can be said about them. Jesse asked for these forty by
 * name; nobody else who really exists may be in this repository (`docs/REAL_PLAYERS.md`).
 *
 * Ranking: International Padel Federation (padelfip.com), 28 December 2026. Hand, side, height and partner are from the same place. How they play is our reading of what is
 * written about them, and what they look like is made with the faces and bodies of the game, never with a photo.
 */
import type { Known } from '../players/known.ts';

/**
 * How good a professional really is. Everybody sees a 0 (Jesse: "Professional players should have a rating of 0"), and the scale quietly goes on below that. The points of the
 * ranking decide where: number 20 is `last`, a little better than an ordinary 0, and number 1 is `first`, who beats number 20 in about nine matches out of ten. In between it goes
 * by how many times more points somebody has, so the gaps are largest at the top, as they are in the ranking. Men and women are on the same scale.
 */
export const PRO_LEVELS = { first: -1.35, last: -0.15 };

/** Points of the first and the last of a list, and of somebody in between. */
export const proLevel = (points: number, first: number, last: number): number =>
  Math.round(100 * (PRO_LEVELS.last + ((PRO_LEVELS.first - PRO_LEVELS.last) * Math.log(points / last)) / Math.log(first / last))) / 100;

type Pro = Omit<Known, 'id' | 'group' | 'rating' | 'level' | 'rank' | 'woman'> & {
  id: string;
  points: number;
  /**
   * Added to `level`, because no trait or stat is worth exactly the same in every combination: with it everybody is as good on court as their points say.
   * Measured with `tools/pros.ts`.
   */
  fit?: number;
};

function listed(list: readonly Pro[], woman: boolean): Known[] {
  const [first, last] = [list[0]!.points, list[list.length - 1]!.points];
  return list.map(({ points, fit = 0, id, partner, ...who }) => ({
    ...who, id: `pro-${id}`, group: 'pros', woman, rating: 0,
    level: Math.round(100 * (proLevel(points, first, last) + fit)) / 100,
    // Whoever has as many points shares a place.
    rank: list.findIndex((x) => x.points === points) + 1,
    ...(partner ? { partner: `pro-${partner}` } : {}),
  }));
}

const MEN: readonly Pro[] = [
  { id: 'arturo-coello', points: 19720, first: 'Arturo', last: 'Coello', side: 'right', leftHanded: true, partner: 'agustin-tapia', traits: ['smasher', 'poacher'],
    line: 'Left arm, long reach, and the whole middle is his.', stats: { smash: 97, kick: 95, volley: 95, power: 96 } },
  { id: 'agustin-tapia', points: 19720, first: 'Agustín', last: 'Tapia', side: 'left', leftHanded: false, partner: 'arturo-coello', traits: ['flair', 'glassWhisperer'],
    line: 'They call him the Mozart of Catamarca, and he improvises.', stats: { touch: 98, vibora: 96, bajada: 95, smash: 94, drop: 94 } },
  { id: 'alejandro-galan', points: 12580, first: 'Alejandro', last: 'Galán', side: 'left', leftHanded: false, partner: 'federico-chingotto', traits: ['aggressive', 'quick'],
    line: 'An athlete who can finish a point from anywhere.', stats: { smash: 95, vibora: 95, volley: 94, stamina: 95 } },
  { id: 'federico-chingotto', points: 12580, first: 'Federico', last: 'Chingotto', side: 'right', leftHanded: false, partner: 'alejandro-galan', traits: ['wall', 'quick', 'escapeArtist'],
    line: 'Super Mouse: small, fast, and every ball comes back.', stats: { speed: 97, smashDefence: 96, consistency: 95, lob: 94, smash: 66, power: 66 } },
  { id: 'juan-lebron', points: 9430, first: 'Juan', last: 'Lebrón', side: 'right', leftHanded: false, partner: 'leandro-augsburger', traits: ['aggressive', 'poacher'],
    line: 'The Wolf turns your best lob into his attack.', stats: { smash: 93, volley: 94, bajada: 94, power: 92 } },
  { id: 'leandro-augsburger', points: 9430, first: 'Leandro', last: 'Augsburger', side: 'left', leftHanded: false, partner: 'juan-lebron', traits: ['smasher', 'hardHitter'],
    line: 'Perhaps the hardest smash there is, and he knows it.', stats: { smash: 98, kick: 97, power: 97, choice: 72, return: 74 } },
  { id: 'franco-stupaczuk', points: 5800, first: 'Franco', last: 'Stupaczuk', side: 'left', leftHanded: false, partner: 'jon-sanz', traits: ['counterpuncher', 'escapeArtist'],
    line: 'Runs for everything, and answers with a rulo.', stats: { rulo: 94, vibora: 91, stamina: 95, smashDefence: 92 } },
  { id: 'miguel-yanguas', points: 4860, first: 'Mike', last: 'Yanguas', side: 'right', leftHanded: false, traits: ['poacher', 'counterpuncher'],
    line: 'Nearly two metres of patience, until you give him one at the net.', stats: { volley: 91, consistency: 90, stamina: 91 } },
  { id: 'jon-sanz', points: 4780, first: 'Jon', last: 'Sanz', side: 'right', leftHanded: true, partner: 'franco-stupaczuk', traits: ['smasher', 'aggressive'],
    line: 'Smashes balls that others are happy to get back.', stats: { smash: 94, power: 93, vibora: 90, choice: 68 } },
  { id: 'paquito-navarro', points: 4770, first: 'Paquito', last: 'Navarro', side: 'left', leftHanded: false, partner: 'martin-di-nenno', traits: ['flair', 'aggressive'],
    line: 'Plays for the point, and for the people in the stands.', stats: { bajada: 95, kick: 91, touch: 93, vibora: 91, stamina: 70 } },
  { id: 'martin-di-nenno', points: 4520, first: 'Martín', last: 'Di Nenno', side: 'right', leftHanded: false, partner: 'paquito-navarro', traits: ['wall', 'lobber'],
    line: 'Reads the glass like a book, and never hurries.', stats: { offGlass: 94, lob: 93, choice: 93, smash: 66 } },
  { id: 'francisco-guerrero', points: 4430, first: 'Fran', last: 'Guerrero', side: 'right', leftHanded: false, partner: 'javier-leal', traits: ['netRusher', 'quick'],
    line: 'From the back glass to the net before you look up.', stats: { speed: 91, volley: 88, smash: 86 } },
  { id: 'gonzalo-alfonso', points: 4225, first: 'Gonzalo', last: 'Alfonso', side: 'left', leftHanded: false, partner: 'valentino-libaak', traits: ['flair', 'chiquitaArtist'],
    line: 'No two balls of his have the same height or pace.', stats: { touch: 91, chiquita: 91, lob: 87 } },
  { id: 'valentino-libaak', points: 4135, first: 'Tino', last: 'Libaak', side: 'right', leftHanded: false, partner: 'gonzalo-alfonso', traits: ['aggressive', 'quick'],
    line: 'One short ball is all he needs to speed up.', stats: { power: 88, forehand: 89, volley: 87 } },
  { id: 'juan-tello', points: 3980, first: 'Juan', last: 'Tello', side: 'left', leftHanded: false, partner: 'maxi-arce', traits: ['smasher', 'escapeArtist'],
    line: 'The Cat jumps higher than the lob you had in mind.', stats: { kick: 93, smash: 92, power: 90, choice: 68 } },
  { id: 'maxi-arce', points: 3820, first: 'Maxi', last: 'Arce', side: 'right', leftHanded: true, partner: 'juan-tello', traits: ['slicer', 'iceCold'],
    line: 'Sets the pace with his bandeja and hardly ever misses.', stats: { bandeja: 92, consistency: 90, reading: 88 } },
  { id: 'lucas-bergamini', points: 3615, first: 'Lucas', last: 'Bergamini', side: 'right', leftHanded: false, partner: 'juanlu-esbri', traits: ['wall', 'lobber'],
    line: 'Brings everything back, and makes his partner look good.', stats: { consistency: 91, bandeja: 89, lob: 90, smash: 60, power: 60 } },
  { id: 'javier-leal', points: 3575, first: 'Javi', last: 'Leal', side: 'left', leftHanded: false, partner: 'francisco-guerrero', traits: ['smasher', 'aggressive'],
    line: 'Hits a smash from where others would lob.', stats: { smash: 92, kick: 90, power: 89, return: 68 } },
  { id: 'juanlu-esbri', points: 3490, first: 'Juanlu', last: 'Esbrí', side: 'left', leftHanded: false, partner: 'lucas-bergamini', traits: ['hardHitter', 'smasher'],
    line: 'They call him the power of Valencia, for good reason.', stats: { power: 92, smash: 91, stamina: 88 } },
  { id: 'momo-gonzalez', points: 3470, first: 'Momo', last: 'González', side: 'left', leftHanded: false, traits: ['flair', 'lobber'],
    line: 'Soft hands, a fine bandeja, and a shot you did not see coming.', stats: { bandeja: 91, touch: 91, lob: 89, power: 62 } },
];

const WOMEN: readonly Pro[] = [
  { id: 'gemma-triay', points: 14830, first: 'Gemma', last: 'Triay', side: 'left', leftHanded: false, partner: 'delfi-brea', traits: ['smasher', 'netRusher'],
    line: 'Once she is above the ball, the point is over.', stats: { bandeja: 96, smash: 95, volley: 95, lob: 91 } },
  { id: 'delfi-brea', points: 14740, first: 'Delfi', last: 'Brea', side: 'right', leftHanded: false, partner: 'gemma-triay', traits: ['wall', 'quick'],
    line: 'Hard to pass, harder to tire.', stats: { speed: 95, blocking: 95, bandeja: 94, consistency: 94 } },
  { id: 'bea-gonzalez', points: 14080, first: 'Bea', last: 'González', side: 'left', leftHanded: false, partner: 'paula-josemaria', traits: ['smasher', 'aggressive'],
    line: 'Always forward, with the biggest smash of them all.', stats: { smash: 97, kick: 94, power: 95, speed: 92 } },
  { id: 'paula-josemaria', points: 14080, first: 'Paula', last: 'Josemaría', side: 'right', leftHanded: true, partner: 'bea-gonzalez', traits: ['aggressive', 'hardHitter'],
    line: 'Dynamite from the left hand, from the first ball.', stats: { power: 94, vibora: 95, volley: 95, speed: 94 } },
  { id: 'andrea-ustero', points: 12590, first: 'Andrea', last: 'Ustero', side: 'right', leftHanded: true, partner: 'ariana-sanchez', traits: ['aggressive', 'poacher'],
    line: 'Nineteen, left-handed, and afraid of nobody.', stats: { smash: 93, vibora: 92, speed: 92 } },
  { id: 'ariana-sanchez', points: 12590, first: 'Ari', last: 'Sánchez', side: 'left', leftHanded: false, partner: 'andrea-ustero', traits: ['flair', 'targetFinder'],
    line: 'They call her Magic, and she runs the match.', stats: { touch: 96, volley: 95, choice: 96, lob: 93, power: 72 } },
  { id: 'claudia-fernandez', points: 10970, first: 'Claudia', last: 'Fernández', side: 'right', leftHanded: false, partner: 'martina-calvo', traits: ['wall', 'iceCold'],
    line: 'Twenty, and calmer than anybody on court.', stats: { composure: 95, consistency: 93, volley: 90 } },
  { id: 'martina-calvo', points: 10370, first: 'Martina', last: 'Calvo', side: 'left', leftHanded: false, partner: 'claudia-fernandez', traits: ['aggressive', 'quick'],
    line: 'The youngest of the top ten plays as if there is nothing to lose.', stats: { backhand: 93, speed: 91, vibora: 90 } },
  { id: 'sofia-araujo', points: 5680, first: 'Sofia', last: 'Araújo', side: 'left', leftHanded: false, partner: 'marta-ortega', traits: ['hardHitter', 'smasher'],
    line: 'The Lioness of Lisbon hits first.', stats: { smash: 93, power: 93, kick: 88 } },
  { id: 'claudia-jensen', points: 5460, first: 'Claudia', last: 'Jensen', side: 'right', leftHanded: true, partner: 'tamara-icardo', traits: ['netRusher', 'smasher'],
    line: 'Small, left-handed, and at the net before you are.', stats: { smash: 89, speed: 90, volley: 89 } },
  { id: 'tamara-icardo', points: 5115, first: 'Tamara', last: 'Icardo', side: 'left', leftHanded: false, partner: 'claudia-jensen', traits: ['slicer', 'iceCold'],
    line: 'A deep bandeja, a clear plan, and no panic.', stats: { bandeja: 93, composure: 91, lob: 88 } },
  { id: 'marta-ortega', points: 5080, first: 'Marta', last: 'Ortega', side: 'right', leftHanded: false, partner: 'sofia-araujo', traits: ['targetFinder', 'counterpuncher'],
    line: 'The Doctor finds out where it hurts.', stats: { choice: 94, reading: 92, bandeja: 91, power: 66 } },
  { id: 'marina-guinart', points: 4020, first: 'Marina', last: 'Guinart', side: 'right', leftHanded: true, partner: 'alejandra-alonso', traits: ['slicer', 'backliner'],
    line: 'Tall, tidy, and never in a hurry to end it.', stats: { bandeja: 90, volley: 88, choice: 88 } },
  { id: 'alejandra-alonso', points: 3690, first: 'Alejandra', last: 'Alonso', side: 'left', leftHanded: false, partner: 'marina-guinart', traits: ['counterpuncher', 'netRusher'],
    line: 'A backhand to be afraid of, and a víbora to go with it.', stats: { backhand: 91, vibora: 90, volley: 87 } },
  { id: 'alejandra-salazar', points: 3330, first: 'Ale', last: 'Salazar', side: 'right', leftHanded: false, partner: 'aranzazu-osoro', traits: ['slicer', 'glassWhisperer'],
    line: 'So good at one shot that it carries her name: the bandejandra.', stats: { bandeja: 97, offGlass: 91, choice: 92, speed: 66 } },
  { id: 'aranzazu-osoro', points: 3180, first: 'Aranza', last: 'Osoro', side: 'right', leftHanded: false, partner: 'alejandra-salazar', traits: ['hardHitter', 'aggressive'],
    line: 'The Viking does not do things by halves.', stats: { power: 92, smash: 89, volley: 87 } },
  { id: 'veronica-virseda', points: 3180, first: 'Vero', last: 'Virseda', side: 'left', leftHanded: false, traits: ['smasher', 'netRusher'],
    line: 'Gives you one easy ball, and then takes the net.', stats: { smash: 90, backhand: 88, power: 87 } },
  { id: 'bea-caldera', points: 2995, first: 'Bea', last: 'Caldera', side: 'right', leftHanded: false, traits: ['lobber', 'wall'],
    line: 'Reliable all day long, with a lob on the line.', stats: { consistency: 91, lob: 91, smash: 62 } },
  { id: 'raquel-eugenio', points: 2960, first: 'Raquel', last: 'Eugenio', side: 'left', leftHanded: false, traits: ['middleMan', 'flair'],
    line: 'Eighteen, and she already sees where the ball will go.', stats: { reading: 89, touch: 88 } },
  { id: 'nuria-rodriguez', points: 2940, first: 'Nuria', last: 'Rodríguez', side: 'left', leftHanded: false, traits: ['escapeArtist', 'counterpuncher'],
    line: 'You will have to win the point more than once.', stats: { consistency: 89, smashDefence: 88, stamina: 88 } },
];

export const PROFESSIONALS: readonly Known[] = [...listed(MEN, false), ...listed(WOMEN, true)];
