import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { DEUCES, THIRDS } from '../data/scoring.ts';
import { TEMPOS, change, isCalm, settings, type Tempo } from '../app/settings.ts';
import type { Play } from '../app/play.ts';
import { file, giveUp, helpOpen, host, peopleOf, play, playTrial, saved, screen, settingsOpen, stuck, theDirector, type OnCourt } from '../app/state.ts';
import { exhibition } from '../app/exhibition.ts';
import { knownFor } from '../data/traits.ts';
import { unsaved } from '../app/store.ts';
import { offlineReady } from '../app/update.ts';
import { leaveMatch } from './Match.tsx';
import { LAYER } from '../app/back.ts';
import { canTurn, turn, turnBack, turned } from '../app/turn.ts';
import { useBack } from './back.ts';
import { Saves } from './Saves.tsx';
import { Close } from './icons.tsx';
import { CourtButton, CourtSlip } from './Courts.tsx';
import { Outfits } from './Outfits.tsx';
import { PlayersSlip } from './Players.tsx';
import { GROUP_NAMES } from '../app/find.ts';
import { askPadel, post, readFrom } from '../app/fetchPeople.ts';
import { GROUP_PEOPLE, canShowNames, forgetPeople } from '../app/people.ts';
import { GROUPS, type Group } from '../players/known.ts';
import { MOST, forgetSong, keepSong, song, type Answer } from '../app/song.ts';

function Switch({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ComponentChildren }) {
  return (
    <button type="button" role="switch" aria-checked={on} class="switch" onClick={() => set(!on)}>
      <span>{children}</span><i />
    </button>
  );
}

/** The moment this version was put online: the server says so, and the offline copy remembers it. */
const version = new Date(document.lastModified).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const LEVELS: [string, number | null][] = [['Auto', null], ['Best', 2], ['Lighter', 1], ['Lightest', 0]];

/** The explanation and the first match, for who wants them again. */
function Learn() {
  const [sure, setSure] = useState(false);
  const busy = stuck.value !== null || (saved.value !== null && saved.value.save.state.score.winner === null);
  const go = (): void => {
    if (busy && !sure) {
      setSure(true);
      return;
    }
    settingsOpen.value = false;
    void (stuck.value ? giveUp() : Promise.resolve()).then(playTrial);
  };
  return (
    <div class="ways learn">
      <button type="button" onClick={() => { settingsOpen.value = false; helpOpen.value = 'match'; }}>How it works</button>
      <button type="button" onClick={go}>{sure ? 'Leave the running match behind?' : 'Play the trial evening'}</button>
    </div>
  );
}

/** One of a few, with what it means below it. */
function OneOf<T extends string>({ label, all, now, set }: { label: string; all: Record<T, { name: string; line: string }>; now: T; set: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <div class="ways">
        {(Object.keys(all) as T[]).map((v) => <button type="button" key={v} aria-pressed={now === v} onClick={() => set(v)}>{all[v].name}</button>)}
      </div>
      <p class="note">{all[now].line}</p>
    </div>
  );
}

/** How a match is scored. */
function Scoring() {
  const { scoring } = settings.value;
  return (
    <div class="choice scoring" role="group" aria-label="Scoring">
      <span>Scoring</span>
      <OneOf label="At deuce" all={DEUCES} now={scoring.deuce} set={(deuce) => change({ scoring: { ...scoring, deuce } })} />
      <OneOf label="At one set all" all={THIRDS} now={scoring.third} set={(third) => change({ scoring: { ...scoring, third } })} />
      <p class="note">This counts from your next match on, in a career too. What has already started keeps its own scoring.</p>
    </div>
  );
}

const POST: Record<typeof post.value, string> = {
  idle: '',
  waiting: 'Tap Send in the Padel app, then come back here. Did nothing arrive? Download the file there and open it here.',
  got: 'Your players are on this phone now.',
  nothing: 'There were no players in that. Nothing has changed.',
  blocked: 'The browser did not open the Padel app. Allow pop-ups for this page, or open a file from that app here.',
};

/** Getting the people I know out of the Padel app, and taking them off this phone again. */
function OwnList({ there }: { there: number }) {
  const [sure, setSure] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const read = async (from: HTMLInputElement): Promise<void> => {
    const f = from.files?.[0];
    if (f) await readFrom(f);
    // Choosing the same file again has to count as a choice.
    from.value = '';
  };
  const forget = (): void => {
    if (sure) void forgetPeople().then(() => { post.value = 'idle'; });
    setSure(!sure);
  };
  return (
    <div class="own-list" role="group" aria-label="Your own list">
      <div class="ways">
        <button type="button" onClick={askPadel}>{there ? 'Update my players' : 'Get my players'}</button>
        <button type="button" onClick={() => pick.current!.click()}>Open a file</button>
      </div>
      <p class="note" role="status">{POST[post.value]}</p>
      {there > 0 && <div class="ways"><button type="button" onClick={forget}>{sure ? 'Sure? They leave this phone' : 'Remove my players'}</button></div>}
      {sure && <p class="note">Whoever is already in a career stays there, by first name and letter.</p>}
      {/* No filter on the kind of file: some Android file pickers then grey out our own. */}
      <input ref={pick} type="file" hidden onChange={(e) => void read(e.currentTarget)} />
    </div>
  );
}

const HEARD: Record<Answer, string> = {
  kept: '',
  large: `That file is too large. It can be ${MOST} MB.`,
  strange: 'This browser can’t play that file. Try an MP3.',
  refused: 'There is no room to keep this one. It plays until you close the game.',
  passed: '',
};

/** Another song under the clip before a match at the tour. */
function OwnSong() {
  const [heard, setHeard] = useState<Answer>('kept');
  const pick = useRef<HTMLInputElement>(null);
  const read = async (from: HTMLInputElement): Promise<void> => {
    const f = from.files?.[0];
    from.value = '';
    if (!f) return;
    const answer = await keepSong(f);
    // Whatever I picked after it has the last word.
    if (answer !== 'passed') setHeard(answer);
  };
  const there = song.value;
  return (
    <div class="choice own-song" role="group" aria-label="Your own intro music">
      <span>Your own intro music</span>
      {there && <p class="song">{there.name}</p>}
      <div class="ways">
        <button type="button" onClick={() => pick.current!.click()}>{there ? 'Pick another one' : 'Pick a file'}</button>
        {there && <button type="button" onClick={() => { setHeard('kept'); void forgetSong(); }}>Remove</button>}
      </div>
      <p class="note" role="status">{HEARD[heard] || 'Plays under the intro on a Premier Padel court instead of ours. The file stays in this browser and is never sent anywhere.'}</p>
      <input ref={pick} type="file" accept="audio/*,video/mp4" hidden onChange={(e) => void read(e.currentTarget)} />
    </div>
  );
}

/** Which people there are to meet, and how much of a name there is to see. */
function Groups() {
  const { groups, fullNames } = settings.value;
  const people = GROUP_PEOPLE.value;
  const told = people.own.filter((k) => k.said).length;
  const lines: Record<Group, string> = {
    pros: `${people.pros.length} of the best in the world`,
    own: people.own.length ? `${people.own.length.toLocaleString('en')} players from your own list${told ? `, ${told.toLocaleString('en')} described by you` : ''}` : 'Your list is not on this phone yet',
    random: `${people.random.length} made-up players, from level 9 to 0`,
  };
  return (
    <div class="choice" role="group" aria-label="Players">
      <span>Players</span>
      {GROUPS.filter((g) => g !== 'pros' || people.pros.length > 0).map((g) => (
        <Switch key={g} on={groups[g]} set={(on) => change({ groups: { ...groups, [g]: on } })}>{GROUP_NAMES[g]}<small>{lines[g]}</small></Switch>
      ))}
      {canShowNames.value && <Switch on={fullNames} set={(on) => change({ fullNames: on })}>Full names<small>Without it: a first name and one letter</small></Switch>}
      <p class="note">You meet them in friendlies, when you watch a match, and as new people in a career. When a level has too few, you also play against the regulars of the club, who play at any level.</p>
      <OwnList there={people.own.length} />
    </div>
  );
}

/** The others on court, and what they are known for. During a point there are no names in the picture. */
function Known({ p }: { p: Play }) {
  return (
    <dl class="known">
      {p.others().map(({ seat, name, us, traits }) => (
        <div key={seat} class={us ? 'us' : 'them'}><dt>{name}</dt><dd>{traits.length ? traits.join(', ') : us ? 'Your partner' : 'Nothing stands out yet'}</dd></div>
      ))}
    </dl>
  );
}

/** Everybody of a match in which nobody has secrets: a friendly that I play or watch. */
function onCourt(): OnCourt[] | null {
  if (screen.value === 'watch') return exhibition.value && peopleOf(exhibition.value.setup, exhibition.value.names.me);
  const f = file.value;
  return screen.value === 'match' && f && !host.value ? peopleOf(f.save.setup, f.save.me) : null;
}

export function Settings() {
  const s = settings.value;
  const [looking, setLooking] = useState(false);
  const [moving, setMoving] = useState(false);
  const people = onCourt();
  const close = (): void => {
    settingsOpen.value = false;
  };
  useBack(looking || moving ? undefined : close, LAYER.menu);
  if (moving) return <CourtSlip close={() => setMoving(false)} />;
  if (looking && people) return <PlayersSlip people={people} close={() => setLooking(false)} />;
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="settings" role="dialog" aria-modal="true" aria-label="Settings">
        <header><h2>Settings</h2><button type="button" class="tool" aria-label="Close" onClick={close}><Close /></button></header>
        {screen.value === 'home' && <Learn />}
        {people ? (
          <button type="button" class="known" onClick={() => setLooking(true)}>
            {people.filter((p) => p.role !== 'me').map((p) => <span key={p.player.id} class={p.role}><b>{p.name}</b> {knownFor(p.player)}</span>)}
            <small>All stats and traits</small>
          </button>
        ) : screen.value === 'match' && play.value && <Known p={play.value} />}
        {screen.value !== 'match' && <Scoring />}
        <div class="choice" role="group" aria-label="Court">
          <span>Court</span>
          <CourtButton open={() => setMoving(true)} />
        </div>
        <div class="choice">
          <span>Your outfit</span>
          <Outfits />
          {screen.value === 'match' && file.value?.kit && <p class="note">In this match you wear the kit of your team.</p>}
        </div>
        {screen.value === 'home' && <Groups />}
        {canTurn() && <Switch on={turned.value} set={(on) => (on ? void turn() : turnBack())}>Landscape<small>Also when the phone doesn't turn by itself</small></Switch>}
        <Switch on={s.sound} set={(sound) => change({ sound })}>Sound</Switch>
        <Switch on={s.crowd} set={(crowd) => change({ crowd })}>Crowd</Switch>
        <Switch on={s.umpire} set={(umpire) => change({ umpire })}>Score call</Switch>
        {s.umpire && (
          <div class="choice" role="group" aria-label="Language of the score call">
            <div class="ways">
              {([['en', 'English'], ['es', 'Español']] as const).map(([id, name]) => <button type="button" key={id} aria-pressed={s.umpireIn === id} onClick={() => change({ umpireIn: id })}>{name}</button>)}
            </div>
          </div>
        )}
        <Switch on={s.commentary} set={(commentary) => change({ commentary })}>Commentary<small>In Spanish</small></Switch>
        <Switch on={s.music} set={(music) => change({ music })}>Music</Switch>
        {s.music && screen.value !== 'match' && <OwnSong />}
        <Switch on={s.haptics} set={(haptics) => change({ haptics })}>Vibration</Switch>
        <Switch on={isCalm()} set={(calm) => { change({ calm }); theDirector().still = calm; }}>Less movement</Switch>
        <Switch on={s.numbers} set={(numbers) => change({ numbers })}>Chances in numbers</Switch>
        <div class="choice" role="group" aria-label="Speed of a rally">
          <span>Speed of a rally</span>
          <div class="ways">
            {(Object.keys(TEMPOS) as Tempo[]).map((t) => <button type="button" key={t} aria-pressed={s.tempo === t} onClick={() => change({ tempo: t })}>{TEMPOS[t].name}</button>)}
          </div>
        </div>
        <div class="choice" role="group" aria-label="Picture quality">
          <span>Picture</span>
          <div class="ways">
            {LEVELS.map(([name, level]) => (
              <button type="button" key={name} aria-pressed={s.quality === level} onClick={() => {
                change({ quality: level });
                const d = theDirector();
                d.fixed = level;
                d.setQuality(level ?? s.found ?? 2);
              }}>{name}</button>
            ))}
          </div>
        </div>
        {screen.value === 'match' && <button type="button" class="play" onClick={leaveMatch}>Leave the court</button>}
        {screen.value === 'match' && !unsaved.value && <p class="note">Your match is saved after every shot.</p>}
        {unsaved.value && <p class="note bad">This phone refuses to save. If you close the game now, your match is gone.</p>}
        {screen.value === 'home' && <Saves />}
        {screen.value === 'home' && <p class="note">{offlineReady.value ? 'Also works without a connection. ' : ''}Version of {version}.</p>}
      </div>
    </div>
  );
}
