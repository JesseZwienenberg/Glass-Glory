/**
 * The twenty best men and the twenty best women of the world ranking: see `Known` in `src/players/known.ts` for what can be said about them. Jesse asked for these forty by
 * name; nobody else who really exists may be in this repository (`docs/REAL_PLAYERS.md`).
 *
 * Ranking: International Padel Federation (padelfip.com), 28 December 2026. Hand, side, height and partner are from the same place. How they play is our reading of what is
 * written about them, and what they look like is made with the faces and bodies of the game, for Galán from photos too (`public/LICENSES.txt`).
 */
import type { Body } from './cast.ts';
import type { Known, Nation } from '../players/known.ts';

/**
 * How good a professional really is. Everybody sees a 0 (Jesse: "Professional players should have a rating of 0"), and the scale quietly goes on below that. The points of the
 * ranking decide where: number 20 is `last`, a little better than an ordinary 0, and number 1 is `first`, who beats number 20 in about nine matches out of ten. In between it goes
 * by how many times more points somebody has, so the gaps are largest at the top, as they are in the ranking. Men and women are on the same scale.
 */
export const PRO_LEVELS = { first: -1.35, last: -0.15 };

/** Points of the first and the last of a list, and of somebody in between. */
export const proLevel = (points: number, first: number, last: number): number =>
  Math.round(100 * (PRO_LEVELS.last + ((PRO_LEVELS.first - PRO_LEVELS.last) * Math.log(points / last)) / Math.log(first / last))) / 100;

/** Whose flag isn't the Spanish one, from the entry lists of the tour (Madrid P1 and London P1, padelfip.com). */
const ABROAD: Readonly<Record<string, Nation>> = {
  'agustin-tapia': 'ar', 'federico-chingotto': 'ar', 'leandro-augsburger': 'ar', 'franco-stupaczuk': 'ar', 'martin-di-nenno': 'ar', 'gonzalo-alfonso': 'ar', 'valentino-libaak': 'ar',
  'juan-tello': 'ar', 'maxi-arce': 'ar', 'lucas-bergamini': 'br', 'delfi-brea': 'ar', 'claudia-jensen': 'ar', 'aranzazu-osoro': 'ar', 'sofia-araujo': 'pt',
};

type Pro = Omit<Known, 'id' | 'group' | 'rating' | 'level' | 'rank' | 'woman'> & {
  id: string;
  points: number;
  /**
   * Added to `level`, because no trait or stat is worth exactly the same in every combination: with it everybody is as good on court as their points say.
   * Measured with `tools/pros.ts`.
   */
  fit?: number;
};

/**
 * What they look like. The face is a likeness in the style of the game and belongs to them alone (`tools/bodies/likenesses.py`). How long they are, in centimetres, is what the
 * federation says; how broad, how they walk, and the colour of the racket are ours.
 */
const looks = (face: string, cm: number, girth: number, shoulders: number, manner: NonNullable<Body['manner']>, more: Partial<Body>): Partial<Body> => ({
  // The people of this game are measured a little too tall: see `grow` in `src/view/figure.ts`.
  face, height: Math.round(cm / 0.955) / 100, girth, shoulders, belly: 0, manner, stoop: 0.03, stance: 1.1, skirt: face[0] === 'w', headband: undefined, cap: undefined, ...more,
});
const LOOKS: Readonly<Record<string, Partial<Body>>> = {
  'arturo-coello': looks('m-coello', 190, 1, 1.06, 'proud', { racketFace: '#2f6bff' }),
  'agustin-tapia': looks('m-tapia', 179, 0.96, 1.02, 'cool', { sleeve: '#15171c', racketFace: '#ff5a36' }),
  'alejandro-galan': looks('m-galan', 186, 0.93, 1.06, 'proud', { cap: '#f3f6fb', racketFace: '#e23b3b' }),
  'federico-chingotto': looks('m-chingotto', 170, 0.96, 1, 'lively', { racketFace: '#59e0ff' }),
  'juan-lebron': looks('m-lebron', 184, 1.02, 1.1, 'swagger', { cap: '#f3f6fb', racketFace: '#ff7a4f' }),
  'leandro-augsburger': looks('m-augsburger', 190, 1, 1.1, 'swagger', { sleeve: '#15171c', racketFace: '#e6f23c' }),
  'franco-stupaczuk': looks('m-stupaczuk', 180, 0.92, 1, 'lively', { racketFace: '#7fd4c1' }),
  'miguel-yanguas': looks('m-yanguas', 192, 0.98, 1.04, 'easy', { racketFace: '#2fbf71' }),
  'jon-sanz': looks('m-sanz', 175, 1.1, 1.12, 'heavy', { racketFace: '#f3f6fb' }),
  'paquito-navarro': looks('m-paquito', 181, 1.12, 1.08, 'swagger', { belly: 0.25, racketFace: '#ffb52e' }),
  'martin-di-nenno': looks('m-di-nenno', 175, 0.9, 0.98, 'easy', { racketFace: '#ff8a3d' }),
  'francisco-guerrero': looks('m-guerrero', 176, 0.95, 1.02, 'lively', { racketFace: '#e6f23c' }),
  'gonzalo-alfonso': looks('m-alfonso', 168, 1.04, 1.04, 'easy', { racketFace: '#8f7bff' }),
  'valentino-libaak': looks('m-libaak', 184, 1, 1.08, 'cool', { racketFace: '#59e0ff' }),
  'juan-tello': looks('m-tello', 185, 1.18, 1.14, 'heavy', { belly: 0.25, racketFace: '#e23b3b' }),
  'maxi-arce': looks('m-arce', 175, 0.98, 1.05, 'lively', { racketFace: '#ff9ac1' }),
  'lucas-bergamini': looks('m-bergamini', 165, 1.02, 1.02, 'stiff', { racketFace: '#2fbf71' }),
  'javier-leal': looks('m-leal', 175, 0.93, 1, 'cool', { racketFace: '#2f6bff' }),
  'juanlu-esbri': looks('m-esbri', 182, 0.92, 1.02, 'easy', { racketFace: '#ffb52e' }),
  'momo-gonzalez': looks('m-momo', 180, 0.97, 1.03, 'cool', { racketFace: '#7fd4c1' }),
  'gemma-triay': looks('w-triay', 173, 0.88, 0.94, 'proud', { racketFace: '#e23b3b' }),
  'delfi-brea': looks('w-brea', 170, 0.9, 0.92, 'lively', { headband: '#18233f', racketFace: '#59e0ff' }),
  'bea-gonzalez': looks('w-bea-gonzalez', 174, 0.94, 0.96, 'proud', { headband: '#ffffff', racketFace: '#ff9ac1' }),
  'paula-josemaria': looks('w-josemaria', 160, 0.93, 0.9, 'lively', { racketFace: '#8f7bff' }),
  'andrea-ustero': looks('w-ustero', 170, 0.92, 0.93, 'cool', { racketFace: '#e6f23c' }),
  'ariana-sanchez': looks('w-ari-sanchez', 165, 0.92, 0.92, 'proud', { racketFace: '#2f6bff' }),
  'claudia-fernandez': looks('w-claudia-fernandez', 164, 0.88, 0.9, 'lively', { racketFace: '#ff7a4f' }),
  'martina-calvo': looks('w-martina-calvo', 166, 0.9, 0.9, 'easy', { racketFace: '#7fd4c1' }),
  'sofia-araujo': looks('w-araujo', 172, 0.96, 0.97, 'proud', { racketFace: '#ff5a36' }),
  'claudia-jensen': looks('w-jensen', 158, 0.93, 0.92, 'lively', { racketFace: '#ffb52e' }),
  'tamara-icardo': looks('w-icardo', 178, 0.86, 0.92, 'easy', { racketFace: '#59e0ff' }),
  'marta-ortega': looks('w-ortega', 170, 0.88, 0.91, 'easy', { racketFace: '#2fbf71' }),
  'marina-guinart': looks('w-guinart', 178, 1.04, 0.98, 'heavy', { racketFace: '#8f7bff' }),
  'alejandra-alonso': looks('w-alonso', 170, 0.95, 0.98, 'stiff', { racketFace: '#ff9ac1' }),
  'alejandra-salazar': looks('w-salazar', 168, 0.9, 0.92, 'proud', { racketFace: '#f3f6fb' }),
  'aranzazu-osoro': looks('w-osoro', 166, 1.08, 0.98, 'heavy', { racketFace: '#ff8a3d' }),
  'veronica-virseda': looks('w-virseda', 170, 0.86, 0.92, 'cool', { racketFace: '#e23b3b' }),
  'bea-caldera': looks('w-caldera', 164, 0.92, 0.92, 'lively', { racketFace: '#2f6bff' }),
  'raquel-eugenio': looks('w-eugenio', 168, 0.94, 0.92, 'easy', { racketFace: '#7fd4c1' }),
  'nuria-rodriguez': looks('w-nuria-rodriguez', 160, 0.9, 0.9, 'lively', { racketFace: '#e6f23c' }),
};

function listed(list: readonly Pro[], woman: boolean): Known[] {
  const [first, last] = [list[0]!.points, list[list.length - 1]!.points];
  return list.map(({ points, fit = 0, id, partner, ...who }) => ({
    ...who, id: `pro-${id}`, group: 'pros', woman, nation: ABROAD[id] ?? 'es', rating: 0, body: LOOKS[id]!,
    level: Math.round(100 * (proLevel(points, first, last) + fit)) / 100,
    strength: proLevel(points, first, last),
    // Whoever has as many points shares a place.
    rank: list.findIndex((x) => x.points === points) + 1,
    ...(partner ? { partner: `pro-${partner}` } : {}),
  }));
}

const MEN: readonly Pro[] = [
  { id: 'arturo-coello', points: 19720, fit: -5, first: 'Arturo', last: 'Coello', side: 'right', leftHanded: true, partner: 'agustin-tapia', traits: ['smasher', 'poacher', 'hardHitter', 'tapOutMerchant', 'iceCold'],
    line: 'Left arm, long reach, and the whole middle is his.', stats: { smash: 97, kick: 96, volley: 95, power: 96, reading: 98, blocking: 97, speed: 97, chiquita: 88 } },
  { id: 'agustin-tapia', points: 19720, fit: -4.93, first: 'Agustín', last: 'Tapia', side: 'left', leftHanded: false, partner: 'arturo-coello', traits: ['flair', 'glassWhisperer', 'dropshotKing', 'smasher', 'escapeArtist'],
    line: 'They call him the Mozart of Catamarca, and he improvises.', stats: { touch: 98, vibora: 96, bajada: 94, drop: 94, smash: 92, backhand: 92, volley: 92, speed: 92, reading: 92, return: 92, lob: 92, blocking: 91, forehand: 91, beforeGlass: 91, composure: 91, serve: 90, stamina: 88, bandeja: 90 } },
  { id: 'alejandro-galan', points: 12580, fit: 0.59, first: 'Alejandro', last: 'Galán', side: 'left', leftHanded: false, partner: 'federico-chingotto', traits: ['smasher', 'quick', 'flair', 'lobHunter', 'aggressive'],
    line: 'An athlete who can finish a point from anywhere.', stats: { stamina: 96, smash: 95, vibora: 94, volley: 92, speed: 87, bajada: 81, backhand: 77, bandeja: 76, touch: 76, forehand: 76, offGlass: 75, lob: 75, serve: 74, return: 74, rulo: 74, beforeGlass: 72, chiquita: 71, drop: 71 } },
  { id: 'federico-chingotto', points: 12580, fit: -5, first: 'Federico', last: 'Chingotto', side: 'right', leftHanded: false, partner: 'alejandro-galan', traits: ['wall', 'quick', 'lobber', 'chiquitaArtist', 'escapeArtist'],
    line: 'Super Mouse: small, fast, and every ball comes back.', stats: { speed: 92, smashDefence: 95, consistency: 91, lob: 92, stamina: 90, choice: 87, reading: 85, composure: 82, chiquita: 85, teamwork: 86, volley: 76, touch: 79, backhand: 75, forehand: 74, beforeGlass: 74, offGlass: 82, blocking: 69, bandeja: 76, return: 71, bajada: 69, drop: 71, vibora: 68, serve: 67, rulo: 65, smash: 63, power: 63, kick: 63, spin: 69 } },
  { id: 'juan-lebron', points: 9430, fit: -2.52, first: 'Juan', last: 'Lebrón', side: 'right', leftHanded: false, partner: 'leandro-augsburger', traits: ['aggressive', 'poacher', 'smasher', 'tapOutMerchant', 'flair'],
    line: 'The Wolf turns your best lob into his attack.', stats: { bajada: 95, volley: 94, smash: 94, power: 93, blocking: 92, lob: 84 } },
  { id: 'leandro-augsburger', points: 9430, fit: -3.17, first: 'Leandro', last: 'Augsburger', side: 'left', leftHanded: false, partner: 'juan-lebron', traits: ['smasher', 'lobHunter', 'hardHitter', 'aggressive', 'tapOutMerchant'],
    line: 'Perhaps the hardest smash there is.', stats: { smash: 98, kick: 97, power: 97, choice: 78, return: 82 } },
  { id: 'franco-stupaczuk', points: 5800, fit: -0.8, first: 'Franco', last: 'Stupaczuk', side: 'left', leftHanded: false, partner: 'jon-sanz', traits: ['escapeArtist', 'counterpuncher', 'quick', 'flair'],
    line: 'Runs for everything, and answers with a rulo.', stats: { stamina: 95, rulo: 94, smashDefence: 92, vibora: 90, blocking: 82, bajada: 78, smash: 78, forehand: 77, backhand: 76 } },
  { id: 'miguel-yanguas', points: 4860, fit: 0.34, first: 'Mike', last: 'Yanguas', side: 'right', leftHanded: false, traits: ['counterpuncher', 'poacher', 'tapOutMerchant'],
    line: 'Nearly two metres of patience, until you give him one at the net.', stats: { volley: 91, consistency: 90, stamina: 91, blocking: 90, smashDefence: 76, drop: 74, forehand: 75 } },
  { id: 'jon-sanz', points: 4780, fit: -5, first: 'Jon', last: 'Sanz', side: 'right', leftHanded: true, partner: 'franco-stupaczuk', traits: ['smasher', 'aggressive', 'hardHitter', 'netRusher'],
    line: 'Smashes balls that others are happy to get back.', stats: { smash: 94, power: 93, vibora: 89, choice: 65 } },
  { id: 'paquito-navarro', points: 4770, fit: -5, first: 'Paquito', last: 'Navarro', side: 'left', leftHanded: false, partner: 'martin-di-nenno', traits: ['flair', 'aggressive', 'glassWhisperer', 'dropshotKing', 'boaster'],
    line: 'Plays for the point, and for the people in the stands.', stats: { bajada: 95, kick: 91, touch: 92, vibora: 90, stamina: 68 } },
  { id: 'martin-di-nenno', points: 4520, fit: 0.07, first: 'Martín', last: 'Di Nenno', side: 'right', leftHanded: false, partner: 'paquito-navarro', traits: ['wall', 'lobber', 'glassWhisperer', 'iceCold'],
    line: 'Reads the glass like a book, and never hurries.', stats: { offGlass: 93, lob: 92, choice: 92, smash: 62 } },
  { id: 'francisco-guerrero', points: 4430, fit: -0.82, first: 'Fran', last: 'Guerrero', side: 'right', leftHanded: false, partner: 'javier-leal', traits: ['netRusher', 'quick', 'aggressive', 'escapeArtist'],
    line: 'From the back glass to the net before you look up.', stats: { speed: 90, volley: 87, smash: 85, return: 77, forehand: 77, beforeGlass: 77, backhand: 76, composure: 76, consistency: 76, bajada: 76, bandeja: 76, vibora: 76, drop: 75, lob: 75, rulo: 75, offGlass: 72 } },
  { id: 'gonzalo-alfonso', points: 4225, fit: -0.64, first: 'Gonzalo', last: 'Alfonso', side: 'left', leftHanded: false, partner: 'valentino-libaak', traits: ['flair', 'chiquitaArtist', 'lobber', 'dropshotKing'],
    line: 'No two balls of his have the same height or pace.', stats: { touch: 90, chiquita: 90, lob: 87 } },
  { id: 'valentino-libaak', points: 4135, fit: 0.14, first: 'Tino', last: 'Libaak', side: 'right', leftHanded: false, partner: 'gonzalo-alfonso', traits: ['hardHitter', 'aggressive', 'quick'],
    line: 'One short ball is all he needs to speed up.', stats: { forehand: 90, power: 88, speed: 86, volley: 84, drop: 68 } },
  { id: 'juan-tello', points: 3980, fit: -0.09, first: 'Juan', last: 'Tello', side: 'left', leftHanded: false, partner: 'maxi-arce', traits: ['smasher', 'escapeArtist', 'hardHitter'],
    line: 'The Cat jumps higher than the lob you had in mind.', stats: { kick: 93, smash: 92, power: 91, smashDefence: 87, volley: 77, forehand: 72, bajada: 72, choice: 65 } },
  { id: 'maxi-arce', points: 3820, fit: -0.64, first: 'Maxi', last: 'Arce', side: 'right', leftHanded: true, partner: 'juan-tello', traits: ['slicer', 'iceCold', 'targetFinder'],
    line: 'Sets the pace with his bandeja and hardly ever misses.', stats: { bandeja: 92, consistency: 89, reading: 87, volley: 81, blocking: 77, return: 73 } },
  { id: 'lucas-bergamini', points: 3615, fit: -0.78, first: 'Lucas', last: 'Bergamini', side: 'right', leftHanded: false, partner: 'juanlu-esbri', traits: ['wall', 'lobber', 'slicer'],
    line: 'Brings everything back, and makes his partner look good.', stats: { consistency: 90, bandeja: 88, lob: 89, smash: 57, power: 58 } },
  { id: 'javier-leal', points: 3575, fit: -0.28, first: 'Javi', last: 'Leal', side: 'left', leftHanded: false, partner: 'francisco-guerrero', traits: ['smasher', 'aggressive', 'hardHitter', 'quick'],
    line: 'Hits a smash from where others would lob.', stats: { smash: 92, kick: 90, power: 90, return: 72 } },
  { id: 'juanlu-esbri', points: 3490, fit: -0.56, first: 'Juanlu', last: 'Esbrí', side: 'left', leftHanded: false, partner: 'lucas-bergamini', traits: ['hardHitter', 'smasher', 'aggressive'],
    line: 'They call him the power of Valencia, for good reason.', stats: { power: 92, smash: 91, stamina: 89 } },
  { id: 'momo-gonzalez', points: 3470, fit: -0.92, first: 'Momo', last: 'González', side: 'left', leftHanded: false, traits: ['flair', 'lobber', 'slicer', 'glassWhisperer'],
    line: 'Soft hands, a fine bandeja, and a shot you did not see coming.', stats: { bandeja: 90, touch: 90, lob: 88, power: 60 } },
];

const WOMEN: readonly Pro[] = [
  { id: 'gemma-triay', points: 14830, fit: -2.92, first: 'Gemma', last: 'Triay', side: 'left', leftHanded: false, partner: 'delfi-brea', traits: ['smasher', 'netRusher', 'tapOutMerchant', 'iceCold'],
    line: 'Once she is above the ball, the point is over.', stats: { bandeja: 96, smash: 95, volley: 95, lob: 92, reading: 93, return: 88, beforeGlass: 88 } },
  { id: 'delfi-brea', points: 14740, fit: -4.67, first: 'Delfi', last: 'Brea', side: 'right', leftHanded: false, partner: 'gemma-triay', traits: ['wall', 'quick', 'counterpuncher', 'poacher'],
    line: 'Hard to pass, harder to tire.', stats: { speed: 92, consistency: 92, bandeja: 92, volley: 90, blocking: 90, stamina: 90, reading: 90, teamwork: 90, composure: 90, choice: 90, lob: 86, offGlass: 84, backhand: 82, touch: 82, return: 80, forehand: 80, beforeGlass: 79, chiquita: 80, serve: 78, drop: 79, bajada: 78, smash: 78, kick: 70 } },
  { id: 'bea-gonzalez', points: 14080, fit: -5, first: 'Bea', last: 'González', side: 'left', leftHanded: false, partner: 'paula-josemaria', traits: ['smasher', 'aggressive', 'hardHitter'],
    line: 'Always forward, with the biggest smash of them all.', stats: { smash: 97, kick: 94, power: 95, speed: 93 } },
  { id: 'paula-josemaria', points: 14080, fit: 0.6, first: 'Paula', last: 'Josemaría', side: 'right', leftHanded: true, partner: 'bea-gonzalez', traits: ['aggressive', 'quick', 'flair', 'hardHitter', 'tapOutMerchant'],
    line: 'Dynamite from the left hand, from the first ball.', stats: { power: 94, vibora: 95, volley: 96, speed: 95 } },
  { id: 'andrea-ustero', points: 12590, fit: 0.44, first: 'Andrea', last: 'Ustero', side: 'right', leftHanded: true, partner: 'ariana-sanchez', traits: ['aggressive', 'quick', 'smasher', 'poacher'],
    line: 'Nineteen, left-handed, and afraid of nobody.', stats: { smash: 93, vibora: 92, speed: 92 } },
  { id: 'ariana-sanchez', points: 12590, fit: -4.93, first: 'Ari', last: 'Sánchez', side: 'left', leftHanded: false, partner: 'andrea-ustero', traits: ['flair', 'lobber', 'dropshotKing', 'chiquitaArtist'],
    line: 'They call her Magic, and she runs the match.', stats: { touch: 96, volley: 95, choice: 96, lob: 94, power: 76 } },
  { id: 'claudia-fernandez', points: 10970, fit: 0.99, first: 'Claudia', last: 'Fernández', side: 'right', leftHanded: false, partner: 'martina-calvo', traits: ['wall', 'iceCold', 'counterpuncher', 'quick'],
    line: 'Twenty, and calmer than anybody on court.', stats: { composure: 95, consistency: 92, volley: 89, offGlass: 87, blocking: 85, speed: 83, backhand: 79, teamwork: 79, vibora: 77, bandeja: 77, return: 77, serve: 72, rulo: 70, kick: 69 } },
  { id: 'martina-calvo', points: 10370, fit: 0.76, first: 'Martina', last: 'Calvo', side: 'left', leftHanded: false, partner: 'claudia-fernandez', traits: ['aggressive', 'quick', 'flair'],
    line: 'The youngest of the top ten plays as if there is nothing to lose.', stats: { backhand: 92, speed: 88, vibora: 88 } },
  { id: 'sofia-araujo', points: 5680, fit: -4.47, first: 'Sofia', last: 'Araújo', side: 'left', leftHanded: false, partner: 'marta-ortega', traits: ['hardHitter', 'smasher', 'aggressive', 'netRusher'],
    line: 'The Lioness of Lisbon hits first.', stats: { smash: 93, power: 93, kick: 87 } },
  { id: 'claudia-jensen', points: 5460, fit: 0.43, first: 'Claudia', last: 'Jensen', side: 'right', leftHanded: true, partner: 'tamara-icardo', traits: ['netRusher', 'quick', 'smasher', 'poacher'],
    line: 'Small, left-handed, and at the net before you are.', stats: { speed: 90, smash: 89, volley: 88, vibora: 79, bandeja: 80, rulo: 75, lob: 76 } },
  { id: 'tamara-icardo', points: 5115, fit: -5, first: 'Tamara', last: 'Icardo', side: 'left', leftHanded: false, partner: 'claudia-jensen', traits: ['iceCold', 'lobber', 'targetFinder'],
    line: 'A deep bandeja, a clear plan, and no panic.', stats: { bandeja: 92, composure: 90, lob: 90, blocking: 89, speed: 88 } },
  { id: 'marta-ortega', points: 5080, fit: -4.15, first: 'Marta', last: 'Ortega', side: 'right', leftHanded: false, partner: 'sofia-araujo', traits: ['targetFinder', 'slicer', 'counterpuncher', 'lobber'],
    line: 'The Doctor finds out where it hurts.', stats: { choice: 94, reading: 92, bandeja: 89, power: 62 } },
  { id: 'marina-guinart', points: 4020, fit: -4.95, first: 'Marina', last: 'Guinart', side: 'right', leftHanded: true, partner: 'alejandra-alonso', traits: ['lobber', 'targetFinder', 'iceCold'],
    line: 'Tall, tidy, and never in a hurry to end it.', stats: { bandeja: 90, volley: 88, choice: 90, lob: 89, speed: 84 } },
  { id: 'alejandra-alonso', points: 3690, fit: -4.94, first: 'Alejandra', last: 'Alonso', side: 'left', leftHanded: false, partner: 'marina-guinart', traits: ['counterpuncher', 'netRusher', 'aggressive'],
    line: 'A backhand to be afraid of, and a víbora to go with it.', stats: { backhand: 91, vibora: 90, volley: 86, blocking: 86, offGlass: 76, smashDefence: 76, bajada: 75, choice: 74 } },
  { id: 'alejandra-salazar', points: 3330, fit: -4.42, first: 'Ale', last: 'Salazar', side: 'right', leftHanded: false, partner: 'aranzazu-osoro', traits: ['glassWhisperer', 'iceCold', 'lobber'],
    line: 'So good at one shot that it carries her name: the bandejandra.', stats: { bandeja: 97, offGlass: 91, choice: 92, speed: 82 } },
  { id: 'aranzazu-osoro', points: 3180, fit: -0.97, first: 'Aranza', last: 'Osoro', side: 'right', leftHanded: false, partner: 'alejandra-salazar', traits: ['hardHitter', 'aggressive', 'smasher', 'netRusher'],
    line: 'The Viking does not do things by halves.', stats: { power: 92, smash: 89, volley: 87 } },
  { id: 'veronica-virseda', points: 3180, fit: -1.72, first: 'Vero', last: 'Virseda', side: 'left', leftHanded: false, traits: ['smasher', 'netRusher', 'hardHitter', 'chiquitaArtist'],
    line: 'Gives you one easy ball, and then takes the net.', stats: { smash: 90, backhand: 88, power: 87 } },
  { id: 'bea-caldera', points: 2995, fit: -0.96, first: 'Bea', last: 'Caldera', side: 'right', leftHanded: false, traits: ['lobber', 'wall', 'slicer', 'iceCold'],
    line: 'Reliable all day long, with a lob on the line.', stats: { consistency: 90, lob: 90, smash: 58 } },
  { id: 'raquel-eugenio', points: 2960, fit: -3.83, first: 'Raquel', last: 'Eugenio', side: 'left', leftHanded: false, traits: ['flair', 'middleMan', 'targetFinder', 'dropshotKing'],
    line: 'Eighteen, and she already sees where the ball will go.', stats: { reading: 89, touch: 88 } },
  { id: 'nuria-rodriguez', points: 2940, fit: -0.44, first: 'Nuria', last: 'Rodríguez', side: 'left', leftHanded: false, traits: ['escapeArtist', 'counterpuncher', 'wall', 'quick'],
    line: 'You will have to win the point more than once.', stats: { consistency: 88, smashDefence: 87, stamina: 87, volley: 77, bandeja: 75, vibora: 72, rulo: 70, chiquita: 71 } },
];

export const PROFESSIONALS: readonly Known[] = [...listed(MEN, false), ...listed(WOMEN, true)];
/** The `fit` of everybody who has one, for `tools/pros.ts`. */
export const PRO_FITS: Readonly<Record<string, number>> = Object.fromEntries([...MEN, ...WOMEN].map((p) => [`pro-${p.id}`, p.fit ?? 0]));
