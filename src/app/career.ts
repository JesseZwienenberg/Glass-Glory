/**
 * Leads a career: which one is open, every step in it, and saving. The rules are in `src/career`,
 * `src/team` and `src/story`; the screens only call what is here.
 */
import { batch, effect, signal } from '@preact/signals';
import { clubOf, meIn, mySquad, withMe } from '../career/clubs.ts';
import { newCareer, restyled } from '../career/create.ts';
import { bookResult, confirmLineUp, finishMatchDay, matchDayOf, opponentOf, type OtherTie } from '../career/day.ts';
import type { Desk, Page } from '../career/desk.ts';
import { acceptOffer, answerMate, chooseCandidates, letGo, startCompetition } from '../career/market.ts';
import { firstDraft } from '../career/lineup.ts';
import { buy, improve, ownedOf, paintOf, personalise, rearmed, take, weigh } from '../career/rackets.ts';
import { bookRound, breathe, closeTournament, cupMatchOf, drawOf, enterTournament, fixtureOf, reachedIn, tournamentOf, withdraw, type CupPlan } from '../career/tournament.ts';
import { learn, signed, wear } from '../career/signatures.ts';
import { reachedTop } from '../career/summit.ts';
import { spendWeek } from '../career/training.ts';
import { careerTrial, finishTrial } from '../career/trial.ts';
import { ME, type Breather, type Career, type NewPlayer, type WeekPlan } from '../career/types.ts';
import { TRIAL_PAIR, type Body } from '../data/cast.ts';
import { courtFor } from '../data/courts.ts';
import { bodyFrom } from '../data/looks.ts';
import { kitAt, type OutfitId } from '../data/outfits.ts';
import { LOANER, modelOf, type Trait, type Weight } from '../data/rackets.ts';
import { newSave, type SessionSave } from '../match/session.ts';
import { cardOf, keepCareer, openCareer, slotKey, viewSlots, type Slot, type SlotView } from '../save/careers.ts';
import { answerEvent, eventOf } from '../story/events.ts';
import { followStory, readNews } from '../story/follow.ts';
import { finishShowdown, planShowdown, showdownMatch } from '../story/mirror.ts';
import { renameRival, rivalsAround } from '../story/rivals.ts';
import type { RivalId, Showdown } from '../story/types.ts';
import { mySeat, prepareMatch, resultOf, type PreparedMatch } from '../team/day.ts';
import type { Score } from '../sim/score.ts';
import type { SimPlayer } from '../sim/types.ts';
import { problemsWith } from '../team/lineup.ts';
import type { Calls, LineUp, MatchDay } from '../team/types.ts';
import { BenchMatch } from '../team/watch.ts';
import { otherMatches, otherTies, restOfDraw, stopEstimating } from './backstage.ts';
import { folk, folkForNew } from './people.ts';
import { attract, begin, endMatch, judgements, notice, screen, theDirector, type MatchFile } from './state.ts';
import { schooled, settings } from './settings.ts';
import { settled, wentOnElsewhere } from './store.ts';

export const slot = signal<Slot | null>(null);
export const career = signal<Career | null>(null);
export const slots = signal<SlotView[]>([]);
export type Tab = 'week' | 'team' | 'league' | 'me';
export const tab = signal<Tab>('week');
/** The page with the rackets lies on top of whatever the career is doing. */
export const shopping = signal(false);
/** So does the page where I change how I look. */
export const styling = signal(false);
/** The match of a team-mate that is on screen: 0, 1 or 2. */
export const watching = signal<number | null>(null);
/** What there is to hear on the bench: null while there is no court to see. */
export const bench = signal<{ mood: 'live' | 'between'; cheer?: boolean } | null>(null);
/** Something is being worked out, and the button waits for it. */
export const busy = signal(false);

export const now = (): Career => career.value!;

/** The next matches of this career are scored as the settings say. Those that are going on, and the rest of a match day, stay as they are. */
const scored = (c: Career): Career => ({ ...c, format: settings.peek().scoring });
effect(() => {
  const { deuce, third } = settings.value.scoring;
  const c = screen.peek() === 'career' ? career.peek() : null;
  if (c && (c.format?.deuce !== deuce || c.format.third !== third)) keep(scored(c));
});

/** How I look on court, with the racket I play with. For a match that is me as the match knows me. */
export function bodyIn(c: Career, me: SimPlayer = meIn(c).player): Partial<Body> {
  const racket = ownedOf(c, me.racket?.id ?? LOANER)!;
  const { frame, kind } = modelOf(racket.model);
  return { ...bodyFrom(c.look), frame, shape: kind, racketFace: paintOf(racket) };
}
const bodyAt = (c: Career, live: SessionSave): Partial<Body> => bodyIn(c, live.setup.pairs.flatMap((p) => p.players)[live.me]);

/** What my team wears in the league, at home and away. It goes with the hall we call home. */
export const teamKit = (c: Career): OutfitId | undefined => kitAt(courtFor(settings.value.court, clubOf(c).court.indoor)) ?? undefined;

export async function loadSlots(): Promise<void> {
  slots.value = await viewSlots();
}

function keep(c: Career): void {
  const s = slot.value;
  // This window has let go of the career, because it went on in another one.
  if (s === null) return;
  career.value = c;
  void keepCareer(s, c).then((kept) => {
    if (kept === 'elsewhere' && slot.value === s) void catchUp();
  });
  slots.value = slots.value.map((x) => (x.slot === s ? { slot: s, state: 'ready', card: cardOf(c, Date.now()), restarted: false } : x));
}

/** To the front page, with the career as it is on the phone and not as it was here. */
async function catchUp(): Promise<void> {
  slot.value = null;
  notice.value = 'This career went on in another window. From here you go on where that one is.';
  leaveCareer();
  career.value = null;
  await settled();
  await loadSlots();
}

/** When the game comes back into view, the career may have gone on in another window. */
export async function lookAtCareer(): Promise<void> {
  const s = slot.value;
  if (screen.value === 'home' || screen.value === 'slots') await loadSlots();
  else if (s !== null && career.value && (await wentOnElsewhere(slotKey(s))) && slot.value === s) await catchUp();
}

/** Changes only what is on the desk. */
export const note = (o: Partial<Desk>): void => keep({ ...now(), desk: { ...now().desk, ...o } });

/** Every step of the career ends here: my signatures follow what I can do now, the story follows, the news is collected, and it is saved. */
function step(from: Career, o: Partial<Desk> = {}): void {
  const c = signed(from);
  const { career: next, news } = readNews(followStory(c, folk(c)));
  const desk = { ...next.desk, ...o };
  if (news.length > 0) desk.news = [...(desk.news ?? []), ...news];
  keep(signed({ ...next, desk }));
}

const page = (p: Page): Partial<Desk> => ({ page: p });
/** The page has been read. The match that brought level 1 is followed by a page of its own. */
export const turnPage = (): void => note({ page: reachedTop(now().desk?.page) ? { kind: 'top' } : undefined });

// ---- Coming and going ----------------------------------------------------------------------

export function goSlots(): void {
  endMatch();
  theDirector().on.end = undefined;
  screen.value = 'slots';
}

/** The slot that a new career goes into. */
export function goCreate(s: Slot): void {
  slot.value = s;
  career.value = null;
  theDirector().on.end = undefined;
  screen.value = 'create';
}

/** The seed of a new career. The player on the creation screen is made with it, so choose it before. */
export const newSeed = (): number => (Date.now() ^ (Math.random() * 0x7fffffff)) | 0;

export function startCareer(seed: number, who: NewPlayer): void {
  const c = scored(newCareer(seed, who, folkForNew()));
  // Somebody who never saw a week gets to know it bit by bit, and who has not learned to play a match starts with one.
  const first = !settings.value.seen.includes('career-week');
  const fresh = first && !schooled() && slots.value.every((x) => x.state === 'empty');
  step(fresh ? { ...c, trial: { live: null } } : c, first ? { first } : {});
  show();
}

/** The trial evening of somebody who is new to the game. */
export const playTrial = (): void =>
  walkOn(TRIAL_PAIR.title, now().trial!.live, () => careerTrial(now()), (c, live) => ({ ...c, trial: { live } }), (end) => closeTrial(end.state.score), { guided: true });

/** Ends the trial, also for somebody who would rather not play it. */
export function closeTrial(score: Score | null = null): void {
  const { career: c, line } = finishTrial(now(), score);
  const next = `At the end of the week we play ${opponentOf(c)!.squad.name}. Until then you have time to train one thing.`;
  step(c, { mine: undefined, study: undefined, ...page({ kind: 'talk', title: 'Welcome', line, next }) });
}

export async function goCareer(s: Slot): Promise<void> {
  const c = await openCareer(s);
  if (!c) {
    await loadSlots();
    goSlots();
    return;
  }
  slot.value = s;
  const restarted = slots.value.some((x) => x.slot === s && x.state === 'ready' && x.restarted);
  // A story from an older version may still have to catch up, and rackets and signatures may have changed.
  step(scored(rearmed(c)), restarted ? page({ kind: 'talk', title: 'The game was updated', line: 'The match you were playing does not fit the new version, so it starts again. Everything else is as you left it.' }) : {});
  show();
}

function show(): void {
  endMatch();
  notice.value = '';
  theDirector().on.end = undefined;
  tab.value = 'week';
  watching.value = null;
  shopping.value = false;
  styling.value = false;
  screen.value = 'career';
}

export function leaveCareer(): void {
  stopEstimating();
  watching.value = null;
  shopping.value = false;
  styling.value = false;
  endMatch();
  theDirector().covered = false;
  screen.value = 'home';
  attract();
}

// ---- The week ------------------------------------------------------------------------------

export function answer(choice: number): void {
  const { title } = eventOf(now())!;
  const { career: c, answer: a } = answerEvent(now(), choice);
  step(c, page({ kind: 'event', title, answer: a }));
}

export function spend(plan: WeekPlan): void {
  const { career: c, report } = spendWeek(now(), plan);
  step(c, { news: undefined, plan, ...page({ kind: 'week', report }) });
}

/** From now on I look like this. */
export const restyle = (look: Career['look']): void => keep(withMe({ ...now(), look }, (me) => ({ ...me, player: restyled(me.player, look) })));

export const rename = (id: RivalId, name: string): void => keep(renameRival(now(), id, name));

// ---- Rackets -------------------------------------------------------------------------------

export const buyRacket = (model: string): void => keep(buy(now(), model));
export const takeRacket = (model: string): void => keep(take(now(), model));
export const weighRacket = (model: string, weight: Weight): void => keep(weigh(now(), model, weight));
export const improveRacket = (model: string, job: Trait): void => keep(improve(now(), model, job));
export const paintRacket = (model: string, o: { name?: string; paint?: string }): void => keep(personalise(now(), model, o));

// ---- Signatures ----------------------------------------------------------------------------

export function learnSign(id: string): void {
  const c = learn(now(), id);
  keep({ ...c, desk: { ...c.desk, learned: { id, count: c.calendar.count } } });
}
export const wearSign = (id: string, on: boolean): void => keep(wear(now(), id, on));

// ---- Match day -----------------------------------------------------------------------------

/** The line-up on the table: the one being made, or a first one. */
export function draftOf(c: Career, day: MatchDay): LineUp {
  const { draft, draftFor, lineUp } = c.desk ?? {};
  if (draft && draftFor === c.calendar.count && problemsWith(day, draft).length === 0) return draft;
  return firstDraft(day, lineUp);
}

export const keepDraft = (draft: LineUp): void => note({ draft, draftFor: now().calendar.count });

export function confirm(lineUp: LineUp): void {
  stopEstimating();
  step(confirmLineUp(now(), lineUp), { lineUp, draft: undefined, draftFor: undefined, study: undefined });
  // Six matches on other courts, ready by the time we need them.
  void otherTies(now());
}

/** Where a match of the player is kept while it goes on. */
type Place = (c: Career, live: SessionSave) => Career;

/** Starts the player's own match, or goes on with it. */
function walkOn(title: string, live: SessionSave | null | undefined, fresh: () => { made: PreparedMatch; seat: number }, place: Place, book: (end: SessionSave) => void, { guided = false, kit }: Pick<MatchFile, 'guided' | 'kit'> = {}): void {
  let save = live;
  if (!save) {
    const { made, seat } = fresh();
    save = newSave(made.setup, seat, made.state);
    keep(place({ ...now(), desk: { ...now().desk, study: undefined } }, save));
  }
  const f: MatchFile = { title, look: bodyAt(now(), save), kit, save: structuredClone(save), judgements: now().desk?.study ?? [], guided };
  // The match goes away and the career comes back in one step, so no screen is drawn without its match.
  const back = (): void => batch(() => {
    endMatch();
    screen.value = 'career';
  });
  begin(f, {
    keep: (x) => keep(place({ ...now(), desk: { ...now().desk, study: x.judgements } }, x.save)),
    leave: back,
    next: {
      label: 'Go on',
      go: () => batch(() => {
        note({ mine: { title, live: f.save, study: judgements.value, kit } });
        book(f.save);
        back();
      }),
    },
  });
}

/** The analysis of the last match once more. Nothing is booked, that has happened. */
export function lookBack(): void {
  const { title, live, study, kit } = now().desk!.mine!;
  const back = (): void => batch(() => {
    endMatch();
    screen.value = 'career';
  });
  begin({ title, look: bodyAt(now(), live!), kit, save: structuredClone(live!), judgements: study }, {
    keep: (x) => note({ mine: { title, live: x.save, study: x.judgements, kit } }),
    leave: back,
    next: { label: 'Back', go: back },
  });
}

export function playMine(): void {
  const c = now();
  const day = matchDayOf(c);
  const lineUp = c.day!.lineUp!;
  const { match, seat } = mySeat(day, lineUp);
  walkOn(
    `Match ${match + 1} against ${day.them.name}`, c.day!.live,
    () => ({ made: prepareMatch(day, lineUp, match), seat }),
    (x, live) => ({ ...x, day: { ...x.day!, live } }),
    (end) => step(bookResult(now(), resultOf(day, lineUp, match, end.state.score)), { study: undefined }),
    { kit: teamKit(c) },
  );
}

/** A team-mate's match as far as it has been played. */
export function benchOf(c: Career, match: number): BenchMatch {
  const made = prepareMatch(matchDayOf(c), c.day!.lineUp!, match);
  try {
    return new BenchMatch(made, c.day!.calls[match]);
  } catch {
    // The engine has changed since, so this match is played again from the start.
    return new BenchMatch(made);
  }
}

export function keepCalls(match: number, calls: Calls): void {
  const day = now().day!;
  keep({ ...now(), day: { ...day, calls: day.calls.map((x, i) => (i === match ? [...calls] : x)) as typeof day.calls } });
}

export function bookMates(match: number, b: BenchMatch): void {
  const c = now();
  if (c.day!.results[match]) return;
  keepCalls(match, b.calls);
  step(bookResult(now(), resultOf(matchDayOf(c), c.day!.lineUp!, match, b.match.score)));
}

/** Plays a team-mate's match to the end without watching. */
export function justTheResult(match: number): void {
  const b = benchOf(now(), match);
  while (b.play()) b.answer(null);
  bookMates(match, b);
}

/** Does something that takes a helper a moment, once. */
async function wait(work: () => Promise<void>): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await work();
  } finally {
    busy.value = false;
  }
}

export const endDay = (): Promise<void> =>
  wait(async () => {
    const before = now();
    const ties: OtherTie[] = await otherTies(before);
    if (now() !== before) return;
    const day = matchDayOf(before);
    const names = Object.fromEntries([...day.us.members, ...day.them.members].map((m) => [m.player.id, m.player.name]));
    const { career: c, report } = finishMatchDay(before, ties);
    step(c, page({ kind: 'day', report, them: opponentOf(before)!.squad.name, names }));
  });

// ---- The tournament ------------------------------------------------------------------------

export const enter = (partner: string): void => step(enterTournament(now(), partner, rivalsAround(now())));

export function spendBreather(what: Breather): string {
  const { career: c, line } = breathe(now(), what);
  step(c);
  return line;
}

export function playCup(plan: CupPlan): void {
  stopEstimating();
  const c = now();
  // A match that is going on was started with the plan of that moment.
  const seatOf = (live: SessionSave): 0 | 1 => live.me as 0 | 1;
  walkOn(
    `${fixtureOf(c)!.title}, ${tournamentOf(c)!.name}`, drawOf(c)!.live,
    () => {
      const { day, lineUp, match, seat } = cupMatchOf(c, plan);
      return { made: prepareMatch(day, lineUp, match), seat };
    },
    (x, live) => ({ ...x, tournament: { ...x.tournament!, live } }),
    (end) => void wait(async () => {
      const before = now();
      const others = await otherMatches(before);
      if (now() !== before) return;
      const { career: next, report } = bookRound(before, end.state, seatOf(end), others);
      step(next, { study: undefined, ...page({ kind: 'round', report }) });
    }),
  );
  void otherMatches(now());
}

/** Stops before the next match. */
export function pullOut(): void {
  const { career: c, line } = withdraw(now());
  stopEstimating();
  step(c, page({ kind: 'talk', title: 'You go home early', line }));
}

/** Ends the weekend, also for somebody who never entered. */
export const endCup = (): Promise<void> =>
  wait(async () => {
    const before = now();
    const t = drawOf(before);
    const c = t && reachedIn(t) ? await restOfDraw(before) : before;
    if (now() !== before) return;
    step(closeTournament(c, folk(c)), { read: undefined, staying: undefined });
  });

/** Plays the matches after the player went out, so there is a winner to look at. */
export const seeTheRest = (): Promise<void> => wait(async () => {
    const before = now();
    const c = await restOfDraw(before);
    if (now() === before) step(c);
  });

// ---- The special match ---------------------------------------------------------------------

export function playSpecial(plan: NonNullable<Showdown['plan']>): void {
  const live = now().story.showdown!.live;
  if (!live) keep(planShowdown(now(), plan));
  walkOn(
    'Friday night, centre court', live,
    () => {
      const { setup, state, seat } = showdownMatch(now());
      return { made: { setup, state }, seat };
    },
    (x, save) => ({ ...x, story: { ...x.story, showdown: { ...x.story.showdown!, live: save } } }),
    (end) => {
      const { career: c, mine, line, changes } = finishShowdown(now(), end.state.score);
      step(c, { study: undefined, ...page({ kind: 'special', mine, line, changes }) });
    },
  );
}

// ---- Between two competitions --------------------------------------------------------------

export const move = (club: string): void => step(acceptOffer(now(), club, folk(now())), { staying: true, lineUp: undefined });

export function talkTo(id: string, ask: boolean): void {
  const name = mySquad(now()).members.find((m) => m.player.id === id)!.player.name;
  const { career: c, line } = answerMate(now(), id, ask, folk(now()));
  step(c, page({ kind: 'talk', title: name, line }));
}

export const sendAway = (id: string): void => step(letGo(now(), id));
export const choose = (ids: readonly string[]): void => step(chooseCandidates(now(), ids));

export function nextCompetition(): void {
  tab.value = 'week';
  step(startCompetition(now(), folk(now())), { read: undefined, staying: undefined, news: undefined });
}

/** My own rating, as the scoreboard writes it. */
export const myRating = (c: Career): string => meIn(c).player.rating.toFixed(2);
export { ME };
