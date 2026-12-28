import { useState } from 'preact/hooks';
import { career } from '../app/career.ts';
import { forecastOf } from '../career/conditions.ts';
import { settings } from '../app/settings.ts';
import { helpOpen, play } from '../app/state.ts';
import { HELP, PARTS, SERVE_HELP, shotHelp, type Entry, type Part } from '../content/help.ts';
import { atFoot } from '../sim/contact.ts';
import { Badge } from './Badge.tsx';
import { Slip } from './career/parts.tsx';
import { inReach } from './career/Week.tsx';
import { Question } from './icons.tsx';

/** The button that explains the screen it is on. */
export const HelpButton = ({ topic }: { topic: keyof typeof HELP }) => (
  <button type="button" class="tool ask-button" aria-label="Explain this screen" onClick={() => { helpOpen.value = topic; }}><Question /></button>
);

const Row = ({ e }: { e: Entry }) => (
  <li>
    {e.sign && <i class={`sign ${e.sign}`} aria-hidden="true" />}
    <div>
      <strong>{e.marks && <span class="marks">{e.marks.map((l) => <Badge key={l} label={l} />)}</span>}{e.name}</strong>
      <p>{e.text}</p>
    </div>
  </li>
);

const List = ({ entries }: { entries: readonly Entry[] }) => <ul class="help">{entries.map((e) => <Row key={e.name} e={e} />)}</ul>;

/** The explanation itself, on top of whatever was asked about. */
export function Help() {
  const topic = helpOpen.value!;
  if (topic === 'match') return <MatchHelp />;
  const { title, hint } = HELP[topic];
  // Nothing about a button that is not there yet.
  const reach = topic === 'week' && career.value ? inReach(career.value) : { canScout: true, canPractise: true };
  const entries = HELP[topic].entries.filter((e) => (e.name !== 'Scout' || reach.canScout) && (e.name !== 'Together' || reach.canPractise));
  return (
    <Slip title={title} close={() => { helpOpen.value = null; }}>
      {hint && <p class="line">{hint}</p>}
      <List entries={entries} />
    </Slip>
  );
}

/** A match has the most to explain, so it is split up, and opens at what I am busy with. */
function MatchHelp() {
  const p = play.value;
  const d = p?.decision.value;
  const way = d?.ways.find((w) => w.kind === d.choice.contact);
  const ball = !way ? [] : d!.choice.shot === 'serve' ? SERVE_HELP : shotHelp(way.shots, way.kind, atFoot(way.contact));
  const parts = (Object.keys(PARTS) as Part[]).filter((x) => x !== 'ball' || ball.length > 0);
  const [part, setPart] = useState(parts[0]!);
  const listed = HELP.match.entries.filter((e) => e.part === part && (!e.needs || !p || p.shows(e.needs)) && (!e.only || e.only === settings.value.controls));
  // The evening itself: what it was called before the match, and what it does to the ball.
  const weather = p && p.session.save.setup.conditions;
  const tonight = weather && part === 'match' ? forecastOf(weather) : null;
  const entries = tonight ? [{ name: `Tonight: ${tonight.title.toLowerCase()}`, text: tonight.notes.map((n) => n.line).join(' ') }, ...listed] : listed;
  return (
    <Slip
      title={HELP.match.title} part={part} close={() => { helpOpen.value = null; }}
      base={<div class="ways" role="group" aria-label="What about">{parts.map((x) => <button type="button" key={x} aria-pressed={x === part} onClick={() => setPart(x)}>{PARTS[x]}</button>)}</div>}
    >
      <List entries={part === 'ball' ? ball : entries} />
    </Slip>
  );
}
