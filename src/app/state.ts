/** Where in the app we are, and the match that is being played. */
import { firstName } from '../career/people.ts';
import { trialMatch } from '../career/trial.ts';
import { batch, signal } from '@preact/signals';
import { teamOf } from '../sim/court.ts';
import { hashText } from '../sim/rng.ts';
import type { MatchSetup } from '../sim/match.ts';
import type { Format } from '../sim/score.ts';
import type { Trait } from '../sim/traits.ts';
import type { SimPlayer, Tactic } from '../sim/types.ts';
import { PARTNER, RIVALS, TRIAL_PAIR, bodyOf, dress, meAs, type Body, type Person, type Rivals } from '../data/cast.ts';
import { fetchHeads } from '../view/bodies.ts';
import { apart } from '../view/faces.ts';
import { THEIRS, THEIRS_DARK, outfitOf, type Clothes, type OutfitId } from '../data/outfits.ts';
import { kindOf, modelOf } from '../data/rackets.ts';
import { setRackets } from '../audio/sound.ts';
import { MY_USUAL, USUAL, YOU, friendly, friendlyOf, mySelf, ourPair, simOf, type Changes, type Four } from '../match/friendly.ts';
import { mySteps, type Judgement } from '../match/review.ts';
import { Session, newSave, unpackChoice, type SessionSave } from '../match/session.ts';
import { Director } from '../view/director.ts';
import type { Look } from '../view/figure.ts';
import { isRegular, pairId } from '../players/roster.ts';
import { callThem, joins, knownBy, looksBy, matePerson, outfitBy, rivalsBy, titleToKeep } from './people.ts';
import { endIntro, introduce } from './intro.ts';
import { Play } from './play.ts';
import { remember } from './book.ts';
import { lab } from './lab.ts';
import { forgetLessons, schooled, settings } from './settings.ts';
import type { Topic } from '../content/help.ts';
import { workOut } from './odds.ts';
import { renew, type Broken } from '../save/file.ts';
import { claim, drop, getEntry, put, settled, wentOnElsewhere } from './store.ts';

export type Screen = 'home' | 'sheet' | 'match' | 'review' | 'slots' | 'create' | 'career' | 'puzzles' | 'watch';

/**
 * Everything about one match: what has been played, and what the analysis found so far. Names and
 * faces follow from the players in `save.setup`, so any `MatchSetup` can be played.
 */
export interface MatchFile {
  /** What the front page calls it. */
  title: string;
  /** Changes to how I look. */
  look?: Partial<Body>;
  /** What our whole pair wears. Without it I wear what I chose. */
  kit?: OutfitId | undefined;
  save: SessionSave;
  judgements: Judgement[];
  /** The level that was chosen for a friendly. Without it, it is a match like any other. */
  level?: number;
  /** Somebody new plays it: the screen starts almost empty and explains itself, see `src/match/lessons.ts`. */
  guided?: boolean;
}

/** What a match belongs to, for matches that are not a friendly from the front page. */
export interface Host {
  /** After every decision, and when the analysis has found something. */
  keep: (f: MatchFile) => void;
  /** Leaves a match that is still going on. */
  leave: () => void;
  /** The button under the analysis. */
  next: { label: string; go: () => void };
}

export const screen = signal<Screen>('home');
/** Null for a friendly. */
export const host = signal<Host | null>(null);
export const settingsOpen = signal(false);
/** The explanation on top of the screen, if any. */
export const helpOpen = signal<Topic | null>(null);
export const play = signal<Play | null>(null);
export const file = signal<MatchFile | null>(null);
/** Finished analyses; grows while the match is still going on. */
export const judgements = signal<Judgement[]>([]);
/** Decisions that could not be analysed, because the engine was updated in between. */
export const lost = signal(0);
/** The second try that is going on, if any. */
export const retry = signal<{ index: number } | null>(null);

/** What was chosen last time for a friendly. */
export interface Pick {
  /** Who plays: the pair in front first. Null is whoever played the last friendly. */
  four: Four | null;
  /** I play, and don't only watch. */
  plays: boolean;
  /** Who I am when my own player is not one of them. Without it that is the first one. */
  as: string | null;
  /** The plan of the pair in front, or of mine. */
  tactic: Tactic;
  level: number | null;
  /** What I am known for, and what the others are for whom something else was chosen. */
  traits: readonly Trait[] | null;
  changed: Changes;
}
export const pick = signal<Pick>({ four: null, plays: true, as: null, tactic: 'balanced', level: null, traits: null, changed: {} });

export const ME = 0;

let director: Director | null = null;
export const theDirector = (): Director => director!;
export const setDirector = (d: Director): void => {
  director = d;
};

export const rivalsOf = (id: string): Rivals => rivalsBy(id) ?? RIVALS[0]!;

// ---- The four of a friendly ----------------------------------------------------------------

const USUAL_FOUR: Four = [YOU, PARTNER.id, RIVALS[0]!.players[0].id, RIVALS[0]!.players[1].id];
/** Somebody who can be on court now: me, the club, or somebody of a group that is on. */
const canPlay = (id: string): boolean => id === YOU || joins(id);

/** Who plays the next friendly. Whoever belongs to a group that has been switched off makes place for somebody of the club. */
export function fourNow(): Four {
  const last = (): string[] => saved.value?.save.setup.pairs.flatMap((p) => p.players.map((x) => x.id)) ?? [];
  const four = pick.value.four ?? last();
  const out: string[] = [];
  for (let i = 0; i < 4; i++) {
    const id = four[i];
    const free = (x: string): boolean => !out.includes(x) && !four.slice(i + 1).includes(x);
    out.push(id !== undefined && canPlay(id) && !out.includes(id) ? id : [...USUAL_FOUR.slice(i), ...USUAL_FOUR, ...RIVALS.flatMap((r) => r.players.map((x) => x.id))].find((x) => x !== YOU && free(x))!);
  }
  // Somebody has to be me when nothing was ever chosen.
  return four.length ? out as unknown as Four : USUAL_FOUR;
}

/** The place in the four that I play from, or would play from. */
export function placeOf(four: Four): number {
  const own = four.indexOf(YOU);
  return own >= 0 ? own : Math.max(0, four.indexOf(pick.value.as ?? ''));
}

/** Puts somebody in a place. Whoever stands somewhere else already swaps places. My own pair is always the one in front, so everybody may change pairs: it says where they ended up. */
export function putIn(four: Four, place: number, id: string): { four: Four; place: number } {
  const next = [...four] as [string, string, string, string];
  const was = four.indexOf(id);
  if (was >= 0) next[was] = four[place]!;
  next[place] = id;
  return next.indexOf(YOU) > 1 ? { four: [next[2], next[3], next[0], next[1]], place: place ^ 2 } : { four: next, place };
}

/** These four play the next friendly. Whoever leaves is as they were. */
export function choose(four: Four): void {
  const { changed } = pick.value;
  pick.value = { ...pick.value, four, changed: Object.fromEntries(Object.entries(changed).filter(([id]) => four.includes(id))) };
}

/** Somebody who can be chosen, as a player and as they look in front of or behind the net. */
export function candidate(id: string, front: boolean): { player: SimPlayer; look: Look } {
  const person = somebody(id);
  const level = friendlyLevel();
  const player = person ? simOf(person, level, pick.value.changed) : mySelf(myTraits(), level);
  const always = outfitBy(id);
  const clothes = front ? outfitOf(always ?? 'club') : always && always !== 'club' ? outfitOf(always) : THEIRS;
  return { player, look: person ? { ...dress(person.name, { ...bodyOf(id, player.name, looksBy(id)), ...racketOf(player) }, front, clothes) } : dressMe('You', racketOf(player)) };
}

const somebody = (id: string): Person | null => (id === YOU ? null : matePerson(id) ?? PARTNER);

/** The next friendly, seen from a place: 0 is from the pair in front, whoever plays in it, and -1 is for whoever only watches. */
export function plannedFrom(from: number, seed: number, tactic: Tactic = 'balanced', level = friendlyLevel()): { setup: MatchSetup; me: number } {
  const [a, b, c, d] = fourNow();
  return friendlyOf([somebody(a), somebody(b), somebody(c), somebody(d)], { mine: myTraits(), tactic, seed, level, changed: pick.value.changed, format: settings.value.scoring, from });
}

const ownSeat = (s: MatchSetup): number => seatsOf(s).findIndex((p) => p.id === YOU);

/** The four of the next friendly stand on court together. */
export function showFour(): void {
  const { setup } = plannedFrom(0, 0);
  castFor(setup, ownSeat(setup));
  theDirector().parade(0, { all: true, lift: 0.08 });
}

export const seatsOf = (s: MatchSetup): SimPlayer[] => s.pairs.flatMap((p) => p.players);

/** First names by seat, with a letter when two of them are the same; I am always "You". */
export const namesOf = (s: MatchSetup, me: number): string[] => {
  const names = callThem(seatsOf(s).filter((_, i) => i !== me));
  return seatsOf(s).map((p, i) => (i === me ? 'You' : names[p.id]!));
};

/** Somebody of a match, seen by me, or by whoever watches: then the first pair is "us". */
export interface OnCourt {
  player: SimPlayer;
  name: string;
  role: 'me' | 'us' | 'them';
}
/** Everybody of a match by seat, as a page shows them. */
export function peopleOf(s: MatchSetup, me: number): OnCourt[] {
  const names = namesOf(s, me);
  return seatsOf(s).map((player, i) => ({ player, name: names[i]!, role: i === me ? 'me' : teamOf(i) === teamOf(me) ? 'us' : 'them' }));
}
/** The four of the next friendly, the pair in front first. */
export function onSheet(): OnCourt[] {
  const { setup } = plannedFrom(0, 0);
  return peopleOf(setup, ownSeat(setup));
}

/** Somebody of the next friendly is as good as the level that was chosen: me, or one of the regulars of the club. */
export const bendsTo = (ids: readonly string[]): boolean => ids.some((id) => id === YOU || isRegular(id));

/** Works out the chances of the pair in front. The plan is left out: that is mine to find out. */
export function askOdds(): void {
  const four = fourNow();
  const level = bendsTo(four) ? friendlyLevel() : 0;
  const { scoring } = settings.value;
  const { setup } = plannedFrom(0, hashText(four.join(' ')));
  void workOut([...four, level, scoring.deuce, scoring.third, ...seatsOf(setup).map((p) => p.traits)].join(' '), setup);
}

/** Me, in what I chose or in the kit of my team. My name is on the shirt, if I have one. */
export const dressMe = (name: string, body: Partial<Body>, kit?: OutfitId | null, own = name): Look => ({
  ...dress(name, meAs(body), true, outfitOf(kit ?? settings.value.outfit)), wearer: own === 'You' ? '' : firstName(own),
});

/** Puts the people on court that are there now once more, for when I put on something else. */
let again: () => void = () => {};
export const recast = (): void => again();
/** From now on somebody else decides who is there: see `spotlight.ts`. */
export const letStand = (): void => { again = () => {}; };

/** Some have a head in a file of its own, which is fetched the first time. Everybody goes on court once more when it is there, unless others are there by then. */
function fetchFaces(looks: readonly Look[]): void {
  const now = again;
  void fetchHeads(looks.map((x) => x.face)).then((came) => { if (came && again === now) again(); });
}

/** Only me, for a page where I stand alone. */
export function castMe(name: string, body: Partial<Body>, leftHanded: boolean, kit?: OutfitId | null): void {
  again = () => {
    const me = dressMe(name, body, kit);
    theDirector().cast([me, me, me, me], [leftHanded, leftHanded, leftHanded, leftHanded]);
    fetchFaces([me]);
  };
  again();
}

/** Puts the right people on court. */
export function castFor(s: MatchSetup, me: number, look: Partial<Body> = {}, kit?: OutfitId | null): void {
  again = () => enter(s, me, look, kit);
  again();
  theDirector().evening(s.conditions);
}

const MIRROR = 'rival-mirror';

/** The racket somebody plays with: of their own, or what suits them. */
function racketOf(p: SimPlayer): Partial<Body> {
  const model = p.racket && modelOf(p.racket.id);
  return { shape: kindOf(p), ...(model ? { frame: model.frame } : {}) };
}

let onStage: readonly Look[] = [];
/** What those who are on court now look like, seat by seat. */
export const lastLooks = (): readonly Look[] => onStage;

function enter(s: MatchSetup, me: number, look: Partial<Body>, kit?: OutfitId | null): void {
  const people = seatsOf(s);
  // I can also play as somebody else, who looks like themselves and wears what the pair wears.
  const own = me >= 0 && !knownBy(people[me]!.id) && !isRegular(people[me]!.id) ? me : -1;
  const ours = (i: number): boolean => i < 2 === me < 2;
  const theirs = own >= 0 && outfitOf(kit ?? settings.value.outfit).light ? THEIRS_DARK : THEIRS;
  // Whoever always wears the same also does against us, unless we are in it.
  const mine = own >= 0 ? (kit ?? settings.value.outfit) : 'club';
  const theirsOf = (id: string): Clothes => { const always = outfitBy(id); return always && always !== mine ? outfitOf(always) : theirs; };
  const names = namesOf(s, me);
  const looks = people.map((p, i) => {
    const model = p.racket && modelOf(p.racket.id);
    const racket = racketOf(p);
    if (i === own) return dressMe(names[i]!, { ...racket, ...(model ? { racketFace: model.face } : {}), ...look }, kit, p.name);
    const body = bodyOf(p.id, p.name, looksBy(p.id));
    // The Mirror looks like me, until you see the racket.
    const twin = p.id === MIRROR ? { ...meAs(look), racketFace: body.racketFace, headband: body.headband, cap: undefined } : {};
    return dress(names[i]!, { ...body, ...twin, ...racket }, ours(i), ours(i) ? outfitOf(kit ?? outfitBy(p.id) ?? 'club') : theirsOf(p.id));
  });
  // I keep my own face. A face that was given to somebody comes next, and then my partner's. Whoever comes after them gets another one when it is taken.
  const far = (i: number): number => (i === own ? 0 : looksBy(people[i]!.id).face ? 0.5 : ours(i) ? 1 : 2);
  const order = people.map((_, i) => i).filter((i) => people[i]!.id !== MIRROR).sort((x, y) => far(x) - far(y));
  const unlike = apart(looks, order);
  onStage = unlike;
  theDirector().cast(unlike.map((x, i) => (people[i]!.id === MIRROR && unlike[own] ? { ...x, face: unlike[own].face } : x)), people.map((p) => p.leftHanded));
  setRackets(looks.map((x) => x.shape!));
  fetchFaces(looks);
}

/** The match this window has let go of, because it went on in another one. Never saved again. */
let outdated: MatchFile | null = null;

/** An analysis that came in while nobody was looking. */
let late = false;

const keep = (): void => {
  const f = file.value;
  if (!f || f === outdated) return;
  late = false;
  const now = { ...f, judgements: judgements.value };
  if (host.value) host.value.keep(now);
  else
    void put('match', now).then((kept) => {
      if (kept === 'elsewhere' && file.value === f) void catchUp(f);
    });
};

/** Leaves an old version of the match for the one another window has written. */
async function catchUp(f: MatchFile): Promise<void> {
  if (f === outdated) return;
  outdated = f;
  play.value?.stop();
  lab.clear();
  await settled();
  await loadMatch();
  notice.value = 'This match went on in another window. From here you go on where that one is.';
  letGo();
}

/** To the front page, with the match as it is on the phone and not as it was here. */
const letGo = (): void => batch(() => {
  file.value = null;
  goHome();
});

/** When the game comes back into view, something may have happened in another window. */
export async function lookAgain(): Promise<void> {
  const f = file.value;
  if (screen.value === 'home') await loadMatch();
  else if (f && !host.value && (await wentOnElsewhere('match'))) await catchUp(f);
  else if (late) keep();
}

/** Nothing of it has been played yet, and whoever plays it knows how. */
const begins = ({ guided, save }: MatchFile): boolean => !guided && save.keys.length === 0 && save.open === null && save.state.score.played === 0;

function lead(f: MatchFile): void {
  play.value?.stop();
  if (!begins(f)) {
    start(f);
    return;
  }
  play.value = null;
  screen.value = 'match';
  introduce(f.save.setup, lastLooks(), theDirector(), () => start(f), host.value ? f.title : undefined);
}

function start(f: MatchFile): void {
  const p = new Play(new Session(f.save), namesOf(f.save.setup, f.save.me), theDirector(), {
    changed: keep,
    played: (key) => study(f, key),
    done: () => {
      openReview();
    },
  }, null, null, f.guided);
  play.value = p;
  screen.value = 'match';
  p.start();
}

/** Sends the decisions of one key point to the analysis. */
function study(f: MatchFile, key: number): void {
  const log = f.save.keys[key]!;
  for (const step of mySteps(log, f.save.me)) {
    if (judgements.value.some((j) => j.key === key && j.step === step)) continue;
    void lab.judge(f.save.setup, f.save.me, structuredClone(log), key, step).then((j) => {
      // A match at another level is for trying things out, and there is only room for so many mistakes.
      if (j && f.level === undefined) remember(f.title, f.save.setup, f.save.me, log, j);
      if (file.value !== f) return;
      if (!j) {
        lost.value++;
        return;
      }
      judgements.value = [...judgements.value, j].sort((a, b) => a.key - b.key || a.step - b.step);
      // A window in the background must not take the match away from the one that is being played in.
      if (document.hidden) late = true;
      else keep();
    });
  }
}

const anySeed = (): number => (Date.now() ^ (Math.random() * 0x7fffffff)) | 0;

/** The match that was chosen, with me in it. */
export function newMatch(): void {
  const four = fourNow();
  const { setup, me } = plannedFrom(placeOf(four), anySeed(), pick.value.tactic);
  const [l, r] = setup.pairs[1].players;
  const level = friendlyLevel();
  const graded = level !== USUAL && bendsTo(four);
  // As somebody else I am trying things out as well, so those mistakes are not for the puzzles: see `study`.
  const f: MatchFile = {
    title: (titleToKeep(pairId(l.id, r.id)) ?? RIVALS[0]!.title) + (graded ? `, level ${level}` : ''), ...(graded || !four.includes(YOU) ? { level } : {}),
    save: newSave(setup, me), judgements: [],
  };
  begin(schooled() ? f : { ...f, guided: true });
}

/** The same four, and nobody of them is mine to play. */
export const simulated = (level: number): { setup: MatchSetup; me: number } => plannedFrom(-1, anySeed(), 'balanced', level);

/** The trial evening as a friendly, for who wants the explanation again. All lessons are told once more. */
export function playTrial(): void {
  forgetLessons();
  const { setup, state } = trialMatch(ourPair(myTraits(), 'balanced'), 0, anySeed());
  begin({ title: TRIAL_PAIR.title, save: newSave(setup, 0, state), judgements: [], guided: true });
}

/**
 * Starts a match, or goes on with one. This is the way in for every other part of the game. A
 * match without a host is a friendly, and is kept for the front page.
 */
export function begin(f: MatchFile, owner: Host | null = null): void {
  lab.clear();
  host.value = owner;
  lost.value = 0;
  notice.value = '';
  if (!owner) stuck.value = null;
  file.value = f;
  judgements.value = f.judgements;
  theDirector().covered = false;
  castFor(f.save.setup, f.save.me, f.look, f.kit);
  // Whatever was played but not yet studied when the app was closed.
  f.save.keys.forEach((_, key) => study(f, key));
  if (f.save.state.score.winner !== null) openReview();
  else lead(f);
}

export const fresh = (rivals: string, mine: readonly Trait[], tactic: Tactic, seed: number, level = USUAL, changed: Changes = {}, mate: Person = PARTNER, format?: Format): MatchFile => ({
  title: (titleToKeep(rivals) ?? RIVALS[0]!.title) + (level === USUAL ? '' : `, level ${level}`), ...(level === USUAL ? {} : { level }),
  save: newSave(friendly(rivalsOf(rivals), mine, tactic, seed, level, changed, mate, format), ME), judgements: [],
});

export const saved = signal<MatchFile | null>(null);
/** The level of the next friendly: what was chosen, or else that of the last one. */
export const friendlyLevel = (): number => pick.value.level ?? saved.value?.level ?? USUAL;
/** The same for what I am known for. */
export const myTraits = (): readonly Trait[] => pick.value.traits ?? (saved.value && seatsOf(saved.value.save.setup).find((p) => p.id === YOU)?.traits) ?? MY_USUAL;
/** There is a match on the phone, but this version of the game cannot open it. */
export const stuck = signal<Broken | null>(null);
/** Something to say on the front page. */
export const notice = signal('');

export async function loadMatch(): Promise<void> {
  const entry = await getEntry('match');
  const now = entry && renew('match', entry);
  const fine = now !== null && typeof now !== 'string';
  if (fine) claim('match', entry!);
  saved.value = fine ? (now.data as MatchFile) : null;
  stuck.value = typeof now === 'string' ? now : null;
}

/** The player gives up a match that cannot be opened, so a new one may take its place. */
export async function giveUp(): Promise<void> {
  const entry = await getEntry('match');
  if (entry) claim('match', entry);
}

export async function resume(): Promise<void> {
  // The match may have gone on in another tab, or in the installed game.
  await loadMatch();
  if (!saved.value) return;
  try {
    begin(structuredClone(saved.value));
  } catch {
    saved.value = null;
    stuck.value = 'damaged';
    letGo();
  }
}

/** Behind the front page two pairs just keep playing. */
export function attract(): void {
  const d = theDirector();
  const { setup } = plannedFrom(0, (Date.now() / 1000) | 0);
  castFor(setup, ownSeat(setup));
  const s = new Session(newSave(setup, ME));
  let films = s.watch();
  const next = (): void => {
    if (!films.length) films = s.watch();
    const film = films.shift();
    if (!film) return attract();
    d.roll(film, { from: -d.approach(film, 0, true), speed: 0.9, linger: 1.4, lift: 0.13 });
  };
  d.on = { ...d.on, freeze: undefined, over: undefined, drag: undefined, end: next };
  d.setTags([]);
  d.view = 'behind';
  next();
}

/** Puts away the match of a host, which has its own copy. */
export function endMatch(): void {
  endIntro();
  play.value?.stop();
  play.value = null;
  retry.value = null;
  if (!host.value) return;
  lab.clear();
  host.value = null;
  file.value = null;
}

export function goHome(): void {
  endMatch();
  saved.value = file.value ? structuredClone({ ...file.value, judgements: judgements.value }) : saved.value;
  theDirector().covered = false;
  screen.value = 'home';
  attract();
}

export function goSheet(): void {
  endIntro();
  play.value?.stop();
  play.value = null;
  theDirector().on.end = undefined;
  theDirector().covered = false;
  const four = fourNow();
  if (pick.value.four) pick.value = { ...pick.value, four };
  showFour();
  screen.value = 'sheet';
}

function openReview(): void {
  play.value?.stop();
  play.value = null;
  retry.value = null;
  screen.value = 'review';
}

/** Throws the saved match away. */
export async function forget(): Promise<void> {
  saved.value = null;
  file.value = null;
  await drop('match');
}

/** Plays the point again from one of my decisions. */
export function tryAgain(index: number, after: (won: boolean) => void): void {
  const f = file.value!;
  const j = judgements.value[index]!;
  const log = f.save.keys[j.key]!;
  const copy: SessionSave = {
    ...structuredClone(f.save), state: log.before,
    open: { ...structuredClone(log), steps: structuredClone(log.steps.slice(0, j.step)), winner: null },
  };
  const p = new Play(new Session(copy), namesOf(copy.setup, copy.me), theDirector(), { changed: () => {}, played: () => {}, done: after },
    { better: unpackChoice(j.best.choice), fine: j.label === 'Best' || j.label === 'Brilliant' });
  play.value = p;
  retry.value = { index };
  p.start();
}

export function endRetry(): void {
  play.value?.stop();
  play.value = null;
  retry.value = null;
}

