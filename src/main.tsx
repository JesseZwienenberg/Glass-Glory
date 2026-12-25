import { render } from 'preact';
import { effect } from '@preact/signals';
import './ui/style.css';
import { change, isCalm, loadSettings, settings } from './app/settings.ts';
import { attract, begin, fresh, judgements, loadMatch, play, screen, setDirector, settingsOpen } from './app/state.ts';
import { crowd, hold, racket, setSound, sleep, touch, wake } from './audio/sound.ts';
import { Home } from './ui/Home.tsx';
import { MatchScreen } from './ui/Match.tsx';
import { Review } from './ui/Review.tsx';
import { Settings } from './ui/Settings.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { Director } from './view/director.ts';

function App() {
  const s = screen.value;
  return (
    <>
      <main class={`screen ${s}`} key={s}>
        {s === 'home' && <Home />}
        {s === 'sheet' && <Sheet />}
        {s === 'match' && <MatchScreen />}
        {s === 'review' && <Review />}
      </main>
      {settingsOpen.value && <Settings />}
    </>
  );
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const tags = document.querySelector<HTMLElement>('#tags')!;
  await loadSettings();
  // The boards around the court use the same type as the interface.
  await Promise.race([document.fonts.load('800 88px "Barlow Condensed"'), new Promise((r) => setTimeout(r, 1200))]);
  let d: Director;
  try {
    d = new Director(canvas, tags);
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
    quality: (level: number) => change({ found: level }),
  });
  effect(() => setSound(settings.value.sound, settings.value.crowd));
  effect(() => {
    const p = play.value;
    if (!p) return;
    const phase = p.phase.value;
    hold(phase === 'shot' || phase === 'move');
    if (phase === 'ending') crowd(p.shout.value?.good ?? false, 1);
  });
  addEventListener('pointerdown', wake);
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));
  await loadMatch();
  attract();
  render(<App />, document.querySelector('#app')!);
  // Tests drive the picture themselves: ?lab gives them the handles and stops the loop.
  const ask = new URLSearchParams(location.search);
  if (ask.has('lab')) {
    d.setQuality(Number(ask.get('quality') ?? 2));
    Object.assign(window, { lab: { director: d, play, begin, fresh, screen, judgements } });
  } else d.start();
  document.body.dataset.ready = '1';
}

void boot();
