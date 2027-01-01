/** The week: what is coming up, what has happened, and what to do with it. */
import { shownName } from '../../app/people.ts';
import { useState } from 'preact/hooks';
import { answer, leaveCareer, spend } from '../../app/career.ts';
import { meIn, clubOf, mySquad, strongest } from '../../career/clubs.ts';
import { forecastOf } from '../../career/conditions.ts';
import { SESSION_SPECS } from '../../career/content/training.ts';
import { conditionsOf, nextTie, opponentOf } from '../../career/day.ts';
import { placeOf } from '../../career/league.ts';
import { tournamentOf } from '../../career/tournament.ts';
import { TRAINING, gainsOf, specialOf } from '../../career/training.ts';
import { ME, type Career, type Session, type WeekPlan } from '../../career/types.ts';
import { eventOf, type WeekEvent } from '../../story/events.ts';
import { showdownOf } from '../../story/mirror.ts';
import { clamp, chemistryOf } from '../../team/squad.ts';
import { Next } from '../icons.tsx';
import { ClubSlip } from './people.tsx';
import { Changes, Hint, Meter, Page, SideMark, Slip, Top, useMe } from './parts.tsx';
import { ShopNews } from './Rackets.tsx';
import { SignNews } from './Signatures.tsx';
import { TabBar } from './TabBar.tsx';
import { showing } from './Special.tsx';
import { SKILL_LABELS } from '../../content/skills.ts';
import { shown } from '../../data/stats.ts';
import { chemistryWords, legsWords, nth, rated, whenWords } from './words.ts';

/** Rows of four: body and head, at the net, at the back. */
const PLAN: readonly Session[] = ['legs', 'endurance', 'reading', 'nerves', 'volley', 'overhead', 'smash', 'touch', 'glass', 'lob', 'drive', 'serve'];

/** What somebody new can do with a week already: the line-up shows why you would scout, and a match why you would practise. */
export const inReach = (c: Career): { canScout: boolean; canPractise: boolean } =>
  ({ canScout: !c.desk?.first || c.calendar.count > 0, canPractise: !c.desk?.first || c.calendar.count > 1 });

/** Last week's plan again, as long as that is still possible. */
function usualPlan(c: Career): WeekPlan {
  const p = c.desk?.plan;
  if (p?.kind === 'train') return p;
  return { kind: 'train', session: [...PLAN].sort((a, b) => gainsOf(c, SESSION_SPECS[b].trains)[0]![1] - gainsOf(c, SESSION_SPECS[a].trains)[0]![1])[0]! };
}

export function Week({ c }: { c: Career }) {
  const [plan, setPlan] = useState<WeekPlan>(() => usualPlan(c));
  const [open, setOpen] = useState<'event' | 'club' | 'mates' | null>(null);
  const me = meIn(c);
  const event = eventOf(c);
  const special = specialOf(c);
  const friday = showdownOf(c);
  const them = opponentOf(c);
  const cup = tournamentOf(c);
  const news = c.desk?.news ?? [];
  const first = !!c.desk?.first;
  const { canScout, canPractise } = inReach(c);

  useMe(c, 0);

  const about = ((): { name: string; line: string; load: number; button: string } => {
    switch (plan.kind) {
      case 'train': {
        const s = SESSION_SPECS[plan.session];
        return { name: s.label, line: s.about, load: s.load, button: `Train: ${s.label}` };
      }
      case 'rest':
        return { name: 'Rest', line: 'Fresh legs and a little more form. You learn nothing new.', load: 0, button: 'Take the week off' };
      case 'scout':
        return { name: 'Scout', line: them ? `See what ${them.squad.name} can do, and what not. The line-up gets easier.` : 'Watch the best players of the pool before the tournament.', load: 0.02, button: them ? 'Go and watch them' : 'Go and watch' };
      case 'practise': {
        const m = mySquad(c).members.find((x) => x.player.id === plan.with)!;
        return { name: 'Practise together', line: `You and ${shownName(m.player)} get to know each other better. A light week.`, load: 0.08, button: `Practise with ${m.player.name.split(' ')[0]}` };
      }
      case 'special':
        return { name: special!.title, line: `${special!.text} ${special!.catch}`, load: special!.load, button: 'Do it' };
    }
  })();
  const after = clamp(c.fatigue * (plan.kind === 'rest' ? TRAINING.rested : TRAINING.carry) + about.load, 0, 1);
  const chosen = (k: WeekPlan['kind']): boolean => plan.kind === k;

  return (
    <Page open top={<Top title={clubOf(c).squad.name} sub={whenWords(c)} back={leaveCareer} label="Front page" help="week" />}
      base={<><button type="button" class="play" onClick={() => spend(plan)}>{about.button}</button><TabBar /></>}>
      <div class="hole" />
      <div class="week">
        {news.map((n) => <div class="news" key={n.line}><p>{n.line}</p><Changes list={n.changes} /></div>)}
        {them ? (
          <button type="button" class="strip-button them" onClick={() => setOpen('club')}>
            <span><strong>{them.squad.name}</strong><small>{nextTie(c)!.home === c.club ? 'At home' : 'Away'}{c.calendar.week > 0 ? `, ${nth(placeOf(c.pool, them.squad.id))} in the table` : ''}. {forecastOf(conditionsOf(c)!).title}</small></span><Next />
          </button>
        ) : cup && (
          <div class="strip-button cup"><span><strong>{cup.name}</strong><small>This weekend. {forecastOf(cup.conditions).title}</small></span></div>
        )}
        {friday && (
          <button type="button" class="strip-button event" onClick={() => { showing.value = true; }}>
            <span><strong>Friday night, centre court</strong><small>You against {friday.opponents[0].name}. {c.story.showdown?.live ? 'The match is still going on.' : 'Whenever you are ready.'}</small></span><Next />
          </button>
        )}
        <SignNews c={c} />
        <ShopNews c={c} />
        {event && <button type="button" class="strip-button event" onClick={() => setOpen('event')}><span><strong>{event.title}</strong><small>Something for you to decide</small></span><Next /></button>}
        {/* Somebody new gets one more thing to choose from every week. */}
        <Hint id="week" />
        {first && canScout && <Hint id="scout" />}
        {first && canPractise && <Hint id="together" />}
        <div class="tiles" role="group" aria-label="Train">
          {PLAN.map((s) => {
            const [k, by] = gainsOf(c, SESSION_SPECS[s].trains)[0]!;
            const now = shown(me.player.attributes[k]);
            return (
              <button type="button" class="tile" key={s} aria-pressed={plan.kind === 'train' && plan.session === s} onClick={() => setPlan({ kind: 'train', session: s })}>
                <span>{SKILL_LABELS[k]}</span><b>{Math.round(now)}<i>+{(shown(me.player.attributes[k] + by) - now).toFixed(1)}</i></b>
                <Meter value={now / 100} />
              </button>
            );
          })}
        </div>
        <div class="ways others" role="group" aria-label="Or something else">
          <button type="button" aria-pressed={chosen('rest')} onClick={() => setPlan({ kind: 'rest' })}>Rest</button>
          {canScout && <button type="button" aria-pressed={chosen('scout')} onClick={() => setPlan({ kind: 'scout' })}>Scout</button>}
          {canPractise && <button type="button" aria-pressed={chosen('practise')} onClick={() => setOpen('mates')}>Together</button>}
          {special && <button type="button" class="offer" aria-pressed={chosen('special')} onClick={() => setPlan({ kind: 'special' })}>Offer</button>}
        </div>
        <div class="about-plan">
          <p><b>{about.name}.</b> {about.line}</p>
          <div class="fact"><span>Legs after</span><Meter value={1 - after} tone={after > 0.45 ? 'legs heavy' : 'legs'} /><b>{legsWords(after)}</b></div>
        </div>
      </div>
      {open === 'club' && them && <ClubSlip c={c} club={them} close={() => setOpen(null)} />}
      {open === 'event' && event && <Event event={event} close={() => setOpen(null)} />}
      {open === 'mates' && (
        <Slip title="With whom?" close={() => setOpen(null)}>
          <ul class="people">
            {strongest(mySquad(c), 9).filter((m) => m.player.id !== ME).map((m) => {
              const k = chemistryOf(mySquad(c), ME, m.player.id);
              return (
                <li key={m.player.id}>
                  <button type="button" onClick={() => { setPlan({ kind: 'practise', with: m.player.id }); setOpen(null); }}>
                    <SideMark side={m.player.side} /><span class="about"><strong>{shownName(m.player)}</strong><small>{chemistryWords(k)}</small></span><Meter value={k} /><b class="rating">{rated(m.player.rating)}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </Slip>
      )}
    </Page>
  );
}

/** Something happens, and you say what you do. */
function Event({ event, close }: { event: WeekEvent; close: () => void }) {
  return (
    <Slip title={event.title} close={close}>
      <p class="line">{event.text}</p>
      <div class="choices">
        {event.choices.map((x, i) => (
          <button type="button" key={x.label} onClick={() => answer(i)}>
            <strong>{x.label}</strong><small>{x.hint}</small>{x.odds && <em>{x.odds}</em>}
          </button>
        ))}
      </div>
    </Slip>
  );
}

