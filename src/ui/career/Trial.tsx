/** The evening before the career starts, for somebody who has never played. */
import { useEffect } from 'preact/hooks';
import { closeTrial, leaveCareer, playTrial } from '../../app/career.ts';
import { castFor, theDirector } from '../../app/state.ts';
import { bodyFrom } from '../../data/looks.ts';
import { TRIAL_PAIR } from '../../data/cast.ts';
import { clubOf } from '../../career/clubs.ts';
import { firstName } from '../../career/people.ts';
import { careerTrial, trialMate } from '../../career/trial.ts';
import type { Career } from '../../career/types.ts';
import { Page, Top } from './parts.tsx';

export function Trial({ c }: { c: Career }) {
  const { live } = c.trial!;
  const mate = firstName(trialMate(c).player.name);
  useEffect(() => {
    const d = theDirector();
    const { made, seat } = careerTrial(c);
    castFor(made.setup, seat, bodyFrom(c.look));
    d.parade(1, { lift: 0.27 });
    d.setTags(TRIAL_PAIR.players.map((p, i) => ({ seat: 2 + i, text: p.name, tone: 'them' })));
    return () => d.setTags([]);
  }, []);
  const label = !live ? 'Walk on court' : live.state.score.winner !== null ? 'Back to the analysis' : 'Go on with the match';
  return (
    <Page open top={<Top title="Trial evening" sub={clubOf(c).squad.name} back={leaveCareer} label="Front page" />}
      base={<><button type="button" class="play" onClick={playTrial}>{label}</button><button type="button" class="quiet small" onClick={() => closeTrial()}>{live ? 'Leave it at this' : 'Skip, I know how this works'}</button></>}>
      <div class="hole" />
      <div class="over-court trial">
        <p class="line">{TRIAL_PAIR.line}</p>
        <p class="line">Before they go for a beer, you and {mate} play them. First to ten points. You learn on the way, and it does not count.</p>
      </div>
    </Page>
  );
}
