/**
 * The commentator: what somebody at the side of the court would shout at what is happening. In Spanish, and every line is a recording.
 * During a rally it only looks at balls that have been hit, never at how the point ends, because the film knows that before the ball is dead.
 */
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import type { PointPlan } from '../sim/match.ts';
import type { Shot } from '../sim/types.ts';
import { clipOf, finishOf, type Film, type Finish, type Stroke } from './film.ts';
import { worthOf } from './worth.ts';

/** While the ball is in play: short, or the next ball is there already. */
const RALLY = {
  smash: ['¡Remata!', '¡Ahí va el remate!', '¡Le pega con todo!', '¡Se atreve con el remate!', '¡Va a por ella!', '¡Con todo el brazo!', '¡Qué latigazo!', '¡Arriba y remate!'],
  vibora: ['¡Víbora!', '¡La víbora!'],
  bandeja: ['Bandeja.', 'Deja la bandeja.'],
  rulo: ['¡El rulo!'],
  // Not that it is a good one: nobody knows that yet.
  lob: ['Globo.', 'Arriba, el globo.', 'Tiran el globo.'],
  bajada: ['¡Bajada!', '¡Bajada de pared!'],
  drop: ['¡Dejada!'],
  chiquita: ['¡Chiquita y a la red!', '¡Con la chiquita ganan la red!', '¡Qué buena chiquita! ¡Ya están arriba!'],
  boast: ['¡Contrapared!'],
  outside: ['¡Desde fuera de la pista!', '¡La saca desde fuera!'],
  legs: ['¡Por debajo de las piernas!'],
  long: ['¡Siguen, siguen!', '¡Qué intercambio!', '¡Vaya punto!', '¡Nadie afloja!'],
} as const;
type Word = keyof typeof RALLY;

/** When the ball is dead. */
const END = {
  porTres: ['¡Por tres! ¡Se va de la pista!', '¡La saca por tres! ¡Qué bestia!', '¡Por tres, señores!'],
  porCuatro: ['¡Por cuatro! ¡Madre mía!', '¡La saca por cuatro!'],
  home: ['¡Se la trae a su campo! ¡Espectacular!', '¡Vuelve a su campo! ¡Qué remate!', '¡Se la trae! ¡No hay nada que hacer!', '¡De vuelta a casa! ¡Menudo remate!', '¡La bola regresa sola! ¡Qué potencia!'],
  out: ['¡Fuera de la pista! ¡Imposible!', '¡Se escapa por el lateral!'],
  fence: ['¡Muere en la valla! ¡Qué suerte!', '¡Cae muerta en la reja!'],
  tape: ['¡Toca la cinta y cae! ¡Qué suerte!', '¡Con la ayuda de la cinta!'],
  outside: ['¡Desde fuera! ¡Qué barbaridad!', '¡Gana el punto desde fuera! ¡Increíble!'],
  trick: ['¡Pura magia!', '¡Qué fantasía!'],
  epic: ['¡Qué puntazo!', '¡Pero qué puntazo!', '¡Qué puntazo, señores!', '¡Puntazo! ¡Qué punto acabamos de ver!', '¡Qué maravilla de punto!', '¡En pie todo el mundo!'],
  mercy: ['¡Sin piedad!', '¡No tiene piedad!', '¡No perdona!'],
  smash: ['¡Qué remate!', '¡Remate ganador!', '¡Imparable!', '¡Menudo cañonazo!', '¡Eso no hay quien lo pare!'],
  vibora: ['¡Qué víbora!', '¡Cómo muerde esa víbora!'],
  bandeja: ['¡Qué bandeja!'],
  volley: ['¡Qué volea!', '¡Volea ganadora!', '¡Define en la red!'],
  drop: ['¡Qué dejada! ¡Qué mano!', '¡Dejada perfecta!'],
  lob: ['¡Qué globo! ¡No llegan!', '¡Globo perfecto!'],
  winner: ['¡Punto!', '¡Qué golpe!', '¡Ahí no llega nadie!', '¡Golazo! Digo... ¡puntazo!', '¡Encuentra el hueco!'],
  net: ['A la red.', '¡Se queda en la red!', 'No pasa. A la red.'],
  long: ['¡Se marcha!', '¡Se marcha larga!', 'Larga. Se va fuera.', '¡Fuera!', 'Se le va larga.'],
  wide: ['¡Se marcha!', '¡Se marcha fuera!', 'Se le va fuera.', '¡Fuera! Se abre demasiado.'],
  double: ['¡Doble falta!', 'Doble falta. Qué regalo.'],
  nobody: ['¡Nadie va a por ella!', '¡Mía, tuya... y de nadie!'],
  cage: ['¡A la valla!', 'No consigue devolverla.'],
} as const;
type Close = keyof typeof END;

/** Around the points. */
const AROUND = {
  start: ['¡Bienvenidos! ¡Arranca el partido!', '¡Todo listo! ¡Empezamos!'],
  matchPoint: ['¡Bola de partido!', '¡Atención! ¡Bola de partido!'],
  setPoint: ['¡Bola de set!', '¡Atención! ¡Bola de set!'],
  breakPoint: ['¡Bola de break!', 'Ojo, bola de break.'],
  over: ['¡Se acabó! ¡Qué partidazo!', '¡Final del partido! ¡Enhorabuena a los ganadores!'],
} as const;
type Moment = keyof typeof AROUND;

/** Everything there has to be a recording of. */
export const COMMENTATOR: readonly string[] = [RALLY, END, AROUND].flatMap((part) => Object.values(part).flat());

const WORDS: Partial<Record<Shot, Word>> = {
  smash: 'smash', kick: 'smash', vibora: 'vibora', bandeja: 'bandeja', rulo: 'rulo', lob: 'lob', bajada: 'bajada', drop: 'drop', tweener: 'legs', front: 'legs', boast: 'boast',
};
/** Out of a hundred balls like this, so many get a word. What happens all the time would only be noise. */
const OFTEN: Record<Word, number> = { smash: 50, vibora: 50, bandeja: 30, rulo: 90, lob: 30, bajada: 50, drop: 80, chiquita: 100, boast: 70, outside: 100, legs: 100, long: 60 };
/** Seconds of the rally without a word after the last one. */
const QUIET = 2.6;
/** Metres from the net within which both of a pair have to be, to have the net. */
const UP = 4.5;
/** Strokes after which it is a long rally, and again every so many. */
const LONG = 12;
const AGAIN = 7;
/** What commentators say all the time (Jesse, 1 January). Half the time it is this one, when it has not just been said. */
const FAVOURITES: ReadonlySet<string> = new Set(['¡Se marcha!', '¡Qué puntazo!', '¡Sin piedad!']);
const FAVOURITE = 0.5;
/** From here on what came before the last ball was so good that the point is what to talk about, see `Worth.rally`. One in eight points at level 0, one in ten at level 3 and one in twenty at 7.5. */
const EPIC = 4.3;
/** Metres per second off the racket from which a smash that nobody gets is hit without mercy, and how often somebody says so. */
const HARD = 120 / 3.6;
const MERCY = 0.5;

const ENDS: Partial<Record<Finish, Close>> = {
  porTres: 'porTres', porCuatro: 'porCuatro', cameBack: 'home', overSide: 'out', byGate: 'out', dropped: 'fence', theirNet: 'winner',
  net: 'net', long: 'long', wide: 'wide', doubleFault: 'double', confusion: 'nobody', cage: 'cage',
};
const WINNERS: Partial<Record<Shot, Close>> = { smash: 'smash', kick: 'smash', vibora: 'vibora', bandeja: 'bandeja', volley: 'volley', block: 'volley', drop: 'drop', lob: 'lob' };

/** Ends that are somebody's mistake. */
const GIVEN: ReadonlySet<Finish> = new Set<Finish>(['net', 'long', 'wide', 'doubleFault', 'confusion', 'cage']);
/** And those with which a smash is gone for good. */
const AWAY: ReadonlySet<Finish> = new Set<Finish>(['winner', 'porTres', 'porCuatro', 'overSide', 'byGate']);

function closeOf(film: Film, chance: () => number): Close {
  const finish = finishOf(film);
  const s = film.strokes.at(-1)!;
  if (!GIVEN.has(finish) && worthOf(film, true).rally >= EPIC) return 'epic';
  if (AWAY.has(finish) && WORDS[s.shot] === 'smash' && s.speed >= HARD && clipOf(s.path) === undefined && chance() < MERCY) return 'mercy';
  if (finish !== 'winner') return ENDS[finish] ?? 'winner';
  if (s.trick) return 'trick';
  if (s.contact.kind === Kind.Outside) return 'outside';
  if (clipOf(s.path) !== undefined) return 'tape';
  return WINNERS[s.shot] ?? 'winner';
}

const hasNet = (before: Stroke['before'], team: number): boolean => before.every((b, seat) => teamOf(seat) !== team || Math.abs(b.y) < UP);

export class Commentator {
  private readonly last = new Map<string, string>();
  /** The last line of all, and the last one about the end of a point. */
  private latest = '';
  private closing = '';
  private readonly chance: () => number;
  private strokes = 0;
  /** Which stroke was a chiquita by a pair that didn't have the net. It is only worth a word once it has won them the net (Jesse, 1 January). */
  private chiquita = -Infinity;
  /** Film time before which there is nothing more to say about this rally. */
  private quiet = -Infinity;
  private before = -Infinity;
  /** What the last point ended with. */
  private ended: Close | null = null;

  /** `chance` gives a number from 0 to 1, as `Math.random` does. */
  constructor(chance: () => number = Math.random) {
    this.chance = chance;
  }

  /** One of these, but not the one from last time. */
  private pick(what: string, lines: readonly string[]): string {
    const others = lines.length > 1 ? lines.filter((l) => l !== this.last.get(what) && l !== this.latest && l !== this.closing) : lines;
    const favourite = others.find((l) => FAVOURITES.has(l));
    const line = favourite && this.chance() < FAVOURITE ? favourite : others[Math.floor(this.chance() * others.length)]!;
    this.last.set(what, line);
    this.latest = line;
    return line;
  }

  /** Somebody hits the ball. Null when that is not worth a word. */
  hit({ shot, contact, at, hitter, before }: Pick<Stroke, 'shot' | 'contact' | 'at' | 'hitter' | 'before'>): string | null {
    // Another point, or the same one from earlier on.
    if (shot === 'serve' || at < this.before) {
      this.strokes = 0;
      this.quiet = -Infinity;
      this.chiquita = -Infinity;
    }
    this.before = at;
    const n = ++this.strokes;
    const us = teamOf(hitter);
    const up = hasNet(before, us);
    // Their next ball after it: now they have the net, and the others don't.
    const took = n === this.chiquita + 2 && up && !hasNet(before, 1 - us);
    if (shot === 'chiquita' && !up) this.chiquita = n;
    if (at < this.quiet) return null;
    const long = n >= LONG && (n - LONG) % AGAIN === 0;
    const word: Word | undefined = contact.kind === Kind.Outside ? 'outside' : took ? 'chiquita' : long ? 'long' : WORDS[shot];
    if (!word || this.chance() * 100 >= OFTEN[word]) return null;
    this.quiet = at + QUIET;
    return this.pick(word, RALLY[word]);
  }

  /** The ball is dead. */
  end(film: Film): string {
    const is = closeOf(film, this.chance);
    // There is only one line for a bandeja, and nobody says the same twice in a row.
    const close = is === this.ended && END[is].length < 2 ? 'winner' : is;
    this.ended = close;
    // A long rally and a long ball are not the same thing to talk about.
    this.closing = this.pick(`end ${close}`, END[close]);
    return this.closing;
  }

  /** What the next point is about, when there is something to shout about that. */
  stakes(why: PointPlan['why']): string | null {
    return why === 'matchPoint' || why === 'setPoint' || why === 'breakPoint' ? this.around(why) : null;
  }

  around(what: Moment): string {
    return this.pick(what, AROUND[what]);
  }
}
