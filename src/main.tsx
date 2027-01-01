import { render } from 'preact';
import { computed, effect } from '@preact/signals';
import './ui/style.css';
import './ui/career/career.css';
import { change, isCalm, loadSettings, settings } from './app/settings.ts';
import { loadPeople } from './app/people.ts';
import { attract, begin, fresh, goHome, helpOpen, host, judgements, loadMatch, lookAgain, play, recast, screen, setDirector, settingsOpen, type Screen } from './app/state.ts';
import { book, loadBook } from './app/book.ts';
import { leavePuzzles, task } from './app/puzzles.ts';
import { exhibition, leaveExhibition, watchMatch } from './app/exhibition.ts';
import { career, goCareer, goSlots, leaveCareer, loadSlots, lookAtCareer, bench } from './app/career.ts';
import { stayAwake } from './app/awake.ts';
import { callLet } from './app/let.ts';
import { LAYER, watchBack } from './app/back.ts';
import { guardTaps } from './app/taps.ts';
import { stayFresh } from './app/update.ts';
import { clap, crowd, fall, knock, mood, racket, scene, setSound, sleep, step, touch, wake } from './audio/sound.ts';
import { hushVoice, say, warmUp } from './audio/voice.ts';
import { callFor } from './match/call.ts';
import { useBack } from './ui/back.ts';
import { CareerScreen } from './ui/career/Career.tsx';
import { Create } from './ui/career/Create.tsx';
import { Slots } from './ui/career/Slots.tsx';
import { Help } from './ui/Help.tsx';
import { Home } from './ui/Home.tsx';
import { Puzzles } from './ui/Puzzles.tsx';
import { MatchScreen } from './ui/Match.tsx';
import { Review } from './ui/Review.tsx';
import { Settings } from './ui/Settings.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { WatchScreen } from './ui/Watch.tsx';
import { loadBodies } from './view/bodies.ts';
import { Director } from './view/director.ts';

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
  useBack(s === 'home' ? undefined : UP[s], LAYER.screen);
  return (
    <>
      <main class="screen" key={s}>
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
    </>
  );
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const tags = document.querySelector<HTMLElement>('#tags')!;
  // Twice, because one lost file would mean no game at all.
  const people = loadBodies().catch(loadBodies);
  // The people first: a match on the phone may be against one of them.
  await Promise.all([loadSettings(), loadPeople()]);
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
  d.still = isCalm();
  d.fixed = settings.value.quality;
  d.level = settings.value.quality ?? settings.value.found ?? 2;
  Object.assign(d.on, {
    hit: racket,
    mark: touch,
    let: () => {
      if (!onCourt.peek()) return;
      callLet();
      const { sound, umpire } = settings.peek();
      if (sound && umpire) say('Let.');
    },
    trick: () => onCourt.peek() && crowd(true, 0.6),
    step: (x: number, y: number, speed: number, slow: boolean) => onCourt.peek() && step(x, y, speed, slow),
    fall: (x: number, y: number, slow: boolean) => onCourt.peek() && fall(x, y, slow),
    clap: (x: number, y: number) => onCourt.peek() && clap(x, y),
    feed: (seat: number, x: number, y: number, speed: number) => onCourt.peek() && knock(seat, x, y, speed),
    quality: (level: number) => change({ found: level }),
  });
  const court = computed(() => settings.value.court);
  effect(() => d.place(court.value));
  const outfit = computed(() => settings.value.outfit);
  effect(() => {
    if (outfit.value) recast();
  });
  effect(() => setSound(settings.value.sound, settings.value.crowd, settings.value.music));
  effect(() => scene(screen.value === 'match' || onCourt.value));
  effect(() => {
    if (!bench.value) return;
    mood(bench.value.mood);
    if (bench.value.cheer !== undefined) crowd(bench.value.cheer, 1);
  });
  effect(() => {
    const e = exhibition.value;
    if (!e) {
      hushVoice();
      return;
    }
    const phase = e.phase.value;
    mood(phase === 'live' ? 'live' : 'between');
    if (phase !== 'ending') return;
    crowd(e.shout.peek()?.good ?? false, 1);
    const timer = setTimeout(() => {
      const { sound, umpire } = settings.peek();
      if (sound && umpire) say(callFor(e.score.peek()));
    }, 1100);
    return () => clearTimeout(timer);
  });
  // Every score is called once: after the point, or when a new key point starts.
  let called = 0;
  effect(() => {
    const p = play.value;
    if (!p) {
      hushVoice();
      return;
    }
    const phase = p.phase.value;
    mood(phase === 'shot' || phase === 'tell' ? 'still' : phase === 'live' ? 'live' : 'between');
    if (phase === 'ending') crowd(p.shout.peek()?.good ?? false, 1);
    const score = p.score.peek();
    const time = phase === 'ending' ? 1100 : phase === 'stakes' ? 150 : 0;
    if (!time || p.practice || score.played === called) return;
    const timer = setTimeout(() => {
      called = score.played;
      const { sound, umpire } = settings.peek();
      const text = callFor(score);
      if (text && sound && umpire) say(text);
    }, time);
    return () => clearTimeout(timer);
  });
  guardTaps();
  watchBack();
  stayAwake(onCourt, computed(() => exhibition.value !== null));
  addEventListener('pointerdown', () => {
    wake();
    warmUp();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sleep();
      hushVoice();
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
    d.setQuality(Number(ask.get('quality') ?? 2));
    Object.assign(window, { lab: { director: d, play, begin, fresh, screen, judgements, career, goCareer, book, task, exhibition, watchMatch } });
  } else d.start();
  document.body.dataset.ready = '1';
}

stayFresh();
void boot();
