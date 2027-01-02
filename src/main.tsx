import { render } from 'preact';
import { computed, effect } from '@preact/signals';
import './ui/style.css';
import './ui/career/career.css';
import { change, isCalm, loadSettings, settings } from './app/settings.ts';
import { keepPeople, loadPeople, mine } from './app/people.ts';
import { loadSong } from './app/song.ts';
import { drawFace } from './app/portraits.ts';
import { attract, begin, fresh, goHome, goSheet, helpOpen, host, judgements, loadMatch, lookAgain, pick, play, recast, screen, setDirector, settingsOpen, type Screen } from './app/state.ts';
import { book, loadBook } from './app/book.ts';
import { leavePuzzles, task } from './app/puzzles.ts';
import { exhibition, leaveExhibition, watchMatch } from './app/exhibition.ts';
import { career, goCareer, goSlots, leaveCareer, loadSlots, lookAtCareer, bench } from './app/career.ts';
import { arena } from './app/front.ts';
import { intro, showsIntros } from './app/intro.ts';
import { stayAwake } from './app/awake.ts';
import { column, fills, watchShape, wide } from './app/shape.ts';
import { watchTurns } from './app/turn.ts';
import { callLet } from './app/let.ts';
import { LAYER, watchBack } from './app/back.ts';
import { guardTaps } from './app/taps.ts';
import { stayFresh } from './app/update.ts';
import { clap, crowd, fall, knock, mood, racket, scene, setSound, sleep, step, thrill, touch, wake } from './audio/sound.ts';
import { call, callOut, comment, exclaim, hush, invite, onward, remark } from './audio/talk.ts';
import { warmUp } from './audio/voice.ts';
import { callFor } from './match/call.ts';
import { Commentator } from './match/commentary.ts';
import { LET, marcador } from './match/marcador.ts';
import { useBack } from './ui/back.ts';
import { CareerScreen } from './ui/career/Career.tsx';
import { Create } from './ui/career/Create.tsx';
import { Slots } from './ui/career/Slots.tsx';
import { Help } from './ui/Help.tsx';
import { Home } from './ui/Home.tsx';
import { Intro } from './ui/Intro.tsx';
import { Puzzles } from './ui/Puzzles.tsx';
import { MatchScreen } from './ui/Match.tsx';
import { Review } from './ui/Review.tsx';
import { Settings } from './ui/Settings.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { TurnOffer } from './ui/Turn.tsx';
import { WatchScreen } from './ui/Watch.tsx';
import { fetchHeads, loadBodies } from './view/bodies.ts';
import { Director } from './view/director.ts';
import type { Play } from './app/play.ts';
import type { Film, Stroke } from './match/film.ts';
import type { PointPlan } from './sim/match.ts';
import type { Score } from './sim/score.ts';

/** What the back button of the phone does when nothing lies on top. On the front page it closes the game. */
const UP: Record<Exclude<Screen, 'home'>, () => void> = {
  sheet: goHome,
  match: () => { settingsOpen.value = true; },
  review: () => (host.value ? host.value.leave() : goHome()),
  slots: leaveCareer,
  create: goSlots,
  career: leaveCareer,
  puzzles: leavePuzzles,
  watch: leaveExhibition,
};

/** A match is on court that I play or watch. */
const onCourt = computed(() => play.value !== null || bench.value !== null || exhibition.value !== null);

function App() {
  const s = screen.value;
  const clip = intro.value;
  useBack(s === 'home' ? undefined : UP[s], LAYER.screen);
  if (clip) return <><main class="screen" key="intro"><Intro clip={clip} /></main><TurnOffer key="turn" /></>;
  return (
    <>
      <main class={fills.value ? 'screen' : 'screen menu'} key={s}>
        {s === 'home' && <Home />}
        {s === 'sheet' && <Sheet />}
        {s === 'match' && <MatchScreen />}
        {s === 'review' && <Review />}
        {s === 'slots' && <Slots />}
        {s === 'create' && <Create />}
        {s === 'career' && <CareerScreen />}
        {s === 'puzzles' && <Puzzles />}
        {s === 'watch' && <WatchScreen />}
      </main>
      {settingsOpen.value && <Settings />}
      {helpOpen.value && <Help />}
      <TurnOffer key="turn" />
    </>
  );
}

const commentator = new Commentator();
/** Whether somebody comments on what is on court now. A second try and a puzzle are for thinking. */
const commented = (): boolean => settings.peek().sound && settings.peek().commentary && onCourt.peek() && !play.peek()?.practice;
/** What is on court has happened already, and has been talked about. */
const watchesAgain = (): boolean => [play.peek()?.phase.peek(), exhibition.peek()?.phase.peek()].some((phase) => phase === 'replay' || phase === 'encore');

/** The umpire says what the score is, and after the last point the commentator has the last word. `board` is what the screen says by the time that it is the umpire's turn: when that has gone on, the call is old. */
function callScore(score: Score, board: () => Score | undefined): void {
  const holds = (): boolean => (board() ?? score).played === score.played;
  const { sound, umpire, umpireIn } = settings.peek();
  if (sound && umpire) {
    if (umpireIn === 'es') call(marcador(score), holds);
    else callOut(callFor(score), holds);
  }
  if (score.winner !== null && commented()) comment(commentator.around('over'));
}

/** What there is to say before a point: hello, or what is at stake. */
function lookAhead(starts: boolean, why: PointPlan['why']): void {
  const line = !commented() ? null : starts ? commentator.around('start') : commentator.stakes(why);
  if (line) comment(line);
}

async function boot(): Promise<void> {
  watchShape();
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const tags = document.querySelector<HTMLElement>('#tags')!;
  // Twice, because one lost file would mean no game at all.
  const people = loadBodies().catch(loadBodies);
  // The people first: a match on the phone may be against one of them.
  await Promise.all([loadSettings(), loadPeople()]);
  // Nothing waits for this: the first clip is a while away.
  void loadSong();
  // The boards around the court use the same type as the interface.
  await Promise.race([document.fonts.load('800 88px "Barlow Condensed"'), new Promise((r) => setTimeout(r, 1200))]);
  try {
    await people;
  } catch {
    // A phone that has just lost its connection, mostly.
    document.body.innerHTML = '<p class="failed">The players could not be loaded. Check your connection and <a href="">try again</a>.</p>';
    return;
  }
  let d: Director;
  try {
    d = new Director(canvas, tags, settings.value.court);
  } catch {
    document.body.innerHTML = '<p class="failed">Glass &amp; Glory draws in 3D, and this browser has WebGL switched off.</p>';
    return;
  }
  setDirector(d);
  effect(() => d.fitInto(wide.value, column.value));
  d.still = isCalm();
  d.fixed = settings.value.quality;
  d.level = settings.value.quality ?? settings.value.found ?? 2;
  Object.assign(d.on, {
    hit: (s: Stroke, slow: boolean) => {
      racket(s, slow);
      if (!onCourt.peek() || watchesAgain()) return;
      if (s.shot === 'serve') onward();
      const word = commented() ? commentator.hit(s) : null;
      if (word) remark(word);
    },
    point: (f: Film) => commented() && exclaim(commentator.end(f)),
    mark: touch,
    let: () => {
      if (!onCourt.peek()) return;
      callLet();
      const { sound, umpire, umpireIn } = settings.peek();
      if (!sound || !umpire) return;
      if (umpireIn === 'es') call([LET]);
      else callOut('Let.');
    },
    trick: () => onCourt.peek() && thrill(),
    step: (x: number, y: number, speed: number, slow: boolean) => onCourt.peek() && step(x, y, speed, slow),
    fall: (x: number, y: number, slow: boolean) => onCourt.peek() && fall(x, y, slow),
    clap: (x: number, y: number) => onCourt.peek() && clap(x, y),
    feed: (seat: number, x: number, y: number, speed: number) => onCourt.peek() && knock(seat, x, y, speed),
    quality: (level: number) => change({ found: level }),
  });
  // The front page goes from arena to arena, and every other page is where I like to play.
  const court = computed(() => (screen.value === 'home' && arena.value) || settings.value.court);
  effect(() => d.place(court.value));
  const outfit = computed(() => settings.value.outfit);
  effect(() => {
    if (outfit.value) recast();
  });
  effect(() => setSound(settings.value.sound, settings.value.crowd, settings.value.music));
  // Only who is going to speak comes along, and only for a match.
  effect(() => {
    const { sound, umpire, umpireIn, commentary } = settings.value;
    if (!sound) hush();
    if (!sound || !onCourt.value) return;
    if (umpire && umpireIn === 'es') invite('umpire');
    if (commentary) invite('commentator');
  });
  // At a club the music goes on until the match starts.
  effect(() => scene(intro.value ? intro.value.tour : screen.value === 'match' || onCourt.value));
  effect(() => {
    if (!bench.value) return;
    mood(bench.value.mood);
    if (bench.value.cheer !== undefined) crowd(bench.value.cheer, 1);
  });
  effect(() => {
    const e = exhibition.value;
    if (!e) {
      hush();
      return;
    }
    // Nobody says hello before they stand on court.
    if (intro.value) return;
    const phase = e.phase.value;
    mood(phase === 'live' ? 'live' : 'between');
    if (phase === 'ending') crowd(e.shout.peek()?.good ?? false, 1);
    if (phase !== 'ending' && phase !== 'walk') return;
    const timer = setTimeout(() => {
      if (phase === 'ending') callScore(e.score.peek(), () => exhibition.peek()?.score.peek());
      else lookAhead(e.score.peek().played === 0, e.why);
    }, phase === 'ending' ? 1100 : 150);
    return () => clearTimeout(timer);
  });
  // Every score is called once: after the point, or when a new key point starts.
  let called = 0;
  let decided = false;
  let greeted: Play | null = null;
  effect(() => {
    const p = play.value;
    if (!p) {
      // The page after a match comes soon, and the last words may go on there.
      if (!decided) hush();
      decided = false;
      return;
    }
    const phase = p.phase.value;
    mood(phase === 'shot' || phase === 'tell' ? 'still' : phase === 'live' ? 'live' : 'between');
    if (phase === 'ending') crowd(p.shout.peek()?.good ?? false, 1);
    const score = p.score.peek();
    decided = phase === 'ending' && score.winner !== null && !p.practice;
    const time = phase === 'ending' ? 1100 : phase === 'stakes' || (phase === 'montage' && greeted !== p) ? 150 : 0;
    if (!time || p.practice) return;
    // Some points or games may have gone by already before there is something to see.
    const starts = greeted !== p && p.session.save.keys.length === 0;
    greeted = p;
    const timer = setTimeout(() => {
      if (starts) lookAhead(true, 'swing');
      // In a point that plays itself the score is not called, and nothing is said about what it is worth.
      if (phase === 'montage') return;
      if (score.played !== called) {
        called = score.played;
        callScore(score, () => play.peek()?.score.peek());
      }
      if (phase === 'stakes' && !starts) lookAhead(false, p.session.plan?.why ?? 'swing');
    }, time);
    return () => clearTimeout(timer);
  });
  guardTaps();
  watchBack();
  watchTurns();
  stayAwake(computed(() => onCourt.value || intro.value !== null), computed(() => exhibition.value !== null));
  addEventListener('pointerdown', () => {
    wake();
    warmUp();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sleep();
      hush();
    } else {
      wake();
      void lookAgain();
      void lookAtCareer();
    }
  });
  await Promise.all([loadMatch(), loadSlots(), loadBook()]);
  attract();
  render(<App />, document.querySelector('#app')!);
  // Tests drive the picture themselves: ?lab gives them the handles and stops the loop.
  const ask = new URLSearchParams(location.search);
  if (ask.has('lab')) {
    showsIntros.on = ask.has('intro');
    d.setQuality(Number(ask.get('quality') ?? 2));
    Object.assign(window, { lab: { director: d, fetchHeads, play, begin, fresh, screen, judgements, career, goCareer, book, task, exhibition, watchMatch, pick, goSheet, drawFace, mine, keepPeople, intro, showsIntros, settings: change } });
  } else d.start();
  document.body.dataset.ready = '1';
}

stayFresh();
void boot();
