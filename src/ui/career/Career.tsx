/** Shows the career where it is. Every screen follows from the career itself, so nothing gets lost. */
import { offerOf } from '../../career/signatures.ts';
import { career, shopping, styling, tab, watching } from '../../app/career.ts';
import { LAYER } from '../../app/back.ts';
import { useBack } from '../back.ts';
import { Bench } from './Bench.tsx';
import { Break } from './Break.tsx';
import { Cup } from './Cup.tsx';
import { Day } from './Day.tsx';
import { LineUp } from './LineUp.tsx';
import { Styling } from './Looks.tsx';
import { Rackets } from './Rackets.tsx';
import { Choose } from './Signatures.tsx';
import { Read } from './Read.tsx';
import { Special, showing } from './Special.tsx';
import { League, Me, Team } from './tabs.tsx';
import { Trial } from './Trial.tsx';
import { Week } from './Week.tsx';

export function CareerScreen() {
  const c = career.value;
  // From another tab the week comes first.
  const onTab = c?.phase === 'week' && tab.value !== 'week' && !c.desk?.page && !shopping.value && !styling.value;
  useBack(onTab ? () => { tab.value = 'week'; } : undefined, LAYER.tab);
  if (!c) return null;
  const page = c.desk?.page;
  if (page) return <Read page={page} key={`read${c.calendar.count}${page.kind}`} />;
  if (c.trial) return <Trial c={c} key="trial" />;
  const offer = offerOf(c);
  if (offer && c.desk?.later !== offer.level) return <Choose c={c} offer={offer} key={`sign${offer.level}`} />;
  if (styling.value) return <Styling c={c} key="styling" />;
  if (shopping.value) return <Rackets c={c} key="rackets" />;
  // A new screen starts at the top, not where the last one was scrolled to.
  switch (c.phase) {
    case 'week':
      if (showing.value && c.story.showdown) return <Special c={c} key="special" />;
      return tab.value === 'week' ? <Week c={c} key={`week${c.calendar.count}`} /> : tab.value === 'team' ? <Team c={c} key="team" /> : tab.value === 'league' ? <League c={c} key="league" /> : <Me c={c} key="me" />;
    case 'matchDay':
      if (!c.day!.lineUp) return <LineUp c={c} key="lineup" />;
      return watching.value !== null ? <Bench match={watching.value} key={`bench${watching.value}`} /> : <Day c={c} key="day" />;
    case 'tournament':
      return <Cup c={c} key="cup" />;
    case 'break':
      return <Break c={c} key="break" />;
  }
}
