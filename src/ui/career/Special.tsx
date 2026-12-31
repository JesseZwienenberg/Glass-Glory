/** Friday night: the match against somebody who plays exactly like you. */
import { shownName } from '../../app/people.ts';
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { playSpecial } from '../../app/career.ts';
import { meIn, mySquad, strongest } from '../../career/clubs.ts';
import { forecastOf } from '../../career/conditions.ts';
import { firstName } from '../../career/people.ts';
import { signsOnCourt } from '../../career/signatures.ts';
import { ME, type Career, type Side } from '../../career/types.ts';
import { showdownOf } from '../../story/mirror.ts';
import { chemistryOf } from '../../team/squad.ts';
import { Meter, Page, SideMark, Top } from './parts.tsx';
import { RacketPick } from './Rackets.tsx';
import { SignPick } from './Signatures.tsx';
import { Tactics, type Plan } from './tactics.tsx';
import { chemistryWords, rated, whenWords } from './words.ts';

export const showing = signal(false);

export function Special({ c }: { c: Career }) {
  const view = showdownOf(c)!;
  const running = !!c.story.showdown?.live;
  const squad = mySquad(c);
  const [partner, setPartner] = useState<string | null>(view.plan?.partner ?? null);
  const [side, setSide] = useState<Side>(view.plan?.side ?? meIn(c).player.side);
  const [plan, setPlan] = useState<Plan>(view.plan ?? { tactic: 'balanced' });
  const [mirror, second] = view.opponents;
  const forecast = forecastOf(view.conditions);
  const back = (): void => { showing.value = false; };
  return (
    <Page top={<Top title="Friday night" sub={whenWords(c)} back={back} help="special" />}
      base={<button type="button" class="play" disabled={!partner} onClick={() => playSpecial({ partner: partner!, side, tactic: plan.tactic, ...(plan.tactic === 'targetOne' ? { target: plan.target ?? 0 } : {}) })}>{running ? 'Go on with the match' : partner ? 'Walk on court' : 'Choose your partner'}</button>}>
      <div class="versus them"><p><SideMark side="left" /><strong>{shownName(mirror)}</strong><b>{rated(mirror.rating)}</b></p><p><SideMark side="right" /><strong>{shownName(second)}</strong><b>{rated(second.rating)}</b></p></div>
      <p class="line">{mirror.name} plays the way you do, with your racket{signsOnCourt(c).length > 0 && ' and your signatures'}. {forecast.title}.</p>
      <h2>Who comes along?</h2>
      <ul class="people">
        {strongest(squad, 9).filter((m) => m.player.id !== ME).map((m) => {
          const k = chemistryOf(squad, ME, m.player.id);
          return (
            <li key={m.player.id}>
              <button type="button" disabled={running} aria-pressed={partner === m.player.id} onClick={() => setPartner(m.player.id)}>
                <SideMark side={m.player.side} /><span class="about"><strong>{shownName(m.player)}</strong><small>{chemistryWords(k)}</small></span><Meter value={k} /><b class="rating">{rated(m.player.rating)}</b>
              </button>
            </li>
          );
        })}
      </ul>
      {!running && <RacketPick c={c} evening={view.conditions} />}
      {!running && <SignPick c={c} />}
      <h2>Your side</h2>
      <Sides side={side} set={setSide} locked={running} />
      <h2>The plan</h2>
      <Tactics value={plan} set={setPlan} locked={running} foes={[firstName(mirror.name), firstName(second.name)]} />
    </Page>
  );
}

export const Sides = ({ side, set, locked = false }: { side: Side; set: (s: Side) => void; locked?: boolean }) => (
  <div class="ways" role="group" aria-label="Your side">
    {(['left', 'right'] as const).map((s) => <button type="button" key={s} disabled={locked} aria-pressed={side === s} onClick={() => set(s)}>{s === 'left' ? 'Left' : 'Right'}</button>)}
  </div>
);
