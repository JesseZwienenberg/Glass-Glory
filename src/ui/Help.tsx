import { career } from '../app/career.ts';
import { helpOpen, play } from '../app/state.ts';
import { HELP, shotHelp, type Entry } from '../content/help.ts';
import { Slip } from './career/parts.tsx';
import { inReach } from './career/Week.tsx';
import { Question } from './icons.tsx';

/** The button that explains the screen it is on. */
export const HelpButton = ({ topic }: { topic: keyof typeof HELP }) => (
  <button type="button" class="tool ask-button" aria-label="Explain this screen" onClick={() => { helpOpen.value = topic; }}><Question /></button>
);

const Row = ({ e }: { e: Entry }) => (
  <li>{e.sign && <i class={`sign ${e.sign}`} aria-hidden="true" />}<div><strong>{e.name}</strong><p>{e.text}</p></div></li>
);

/** The explanation itself, on top of whatever was asked about. */
export function Help() {
  const topic = helpOpen.value!;
  const { title, hint } = HELP[topic];
  // Nothing about a button that is not there yet.
  const reach = topic === 'week' && career.value ? inReach(career.value) : { canScout: true, canPractise: true };
  const entries = HELP[topic].entries.filter((e) => (e.name !== 'Scout' || reach.canScout) && (e.name !== 'Together' || reach.canPractise));
  const d = topic === 'match' ? play.value?.decision.value : null;
  const shots = shotHelp(d?.ways.find((w) => w.kind === d.choice.contact)?.shots ?? []);
  return (
    <Slip title={title} close={() => { helpOpen.value = null; }}>
      {hint && <p class="line">{hint}</p>}
      {shots.length > 0 && <><h3>With this ball</h3><ul class="help">{shots.map((e) => <Row key={e.name} e={e} />)}</ul><h3>On the court</h3></>}
      <ul class="help">{entries.map((e) => <Row key={e.name} e={e} />)}</ul>
    </Slip>
  );
}
