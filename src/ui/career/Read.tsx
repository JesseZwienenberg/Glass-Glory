/** Everything there is to read after something has happened. */
import { callThem, shownName } from '../../app/people.ts';
import { career, turnPage } from '../../app/career.ts';
import { ME, type Career } from '../../career/types.ts';
import type { Page as Sheet } from '../../career/desk.ts';
import type { DayReport } from '../../career/day.ts';
import type { RoundReport } from '../../career/tournament.ts';
import type { Proof, WeekReport } from '../../career/training.ts';
import { clubOf, mySquad } from '../../career/clubs.ts';
import { summitOf } from '../../career/summit.ts';
import { firstName } from '../../career/people.ts';
import { ROUND_NAMES } from '../../career/content/tournaments.ts';
import { Changes, Meter, Page, RatingCard, Top, useMe } from './parts.tsx';
import { RatingLine } from './tabs.tsx';
import { SKILL_LABELS } from '../../content/skills.ts';
import { shown } from '../../data/stats.ts';
import { knownFor } from '../../data/traits.ts';
import { notesOn } from '../../team/scouting.ts';
import { SEASON_WORDS, chemistryWords, legsWords, noteWords, nth, pairNames, rated, setsText, short, whenWords } from './words.ts';

export function Read({ page }: { page: Sheet }) {
  const c = career.value!;
  const go = (label: string) => <button type="button" class="play" onClick={turnPage}>{label}</button>;
  // A match day is reported after the calendar has moved on, so only what happens in the week itself says when.
  const top = (title: string, dated = true) => <Top title={title} sub={dated ? whenWords(c) : undefined} />;
  switch (page.kind) {
    case 'week':
      return <Page top={top(page.report.title)} base={go(c.phase === 'matchDay' ? 'To the match day' : 'To the tournament')}><Week report={page.report} c={c} /></Page>;
    case 'event':
      return (
        <Page top={top(page.title)} base={go('Go on')}>
          <div class="told">
            <p class="line">{page.answer.line}</p>
            <Changes list={page.answer.changes} />
            {page.answer.reminder && <p class="hint">{page.answer.reminder}</p>}
          </div>
        </Page>
      );
    case 'talk':
      if (page.next) return <Welcome c={c} line={page.line} next={page.next} />;
      return <Page top={top(page.title)} base={go('Go on')}><div class="told"><p class="line">{page.line}</p></div></Page>;
    case 'top':
      return <AtTheTop c={c} />;
    case 'special':
      return (
        <Page top={top('Friday night')} base={go('Go on')}>
          <Verdict won={page.mine.record.won} sets={page.mine.record.sets} />
          <p class="line">{page.line}</p>
          <Changes list={page.changes} />
          <RatingCard mine={page.mine} />
        </Page>
      );
    case 'round':
      return <Page top={top(ROUND_NAMES[page.report.round]!)} base={go(page.report.reached ? 'Back to the draw' : 'To the next round')}><Round report={page.report} /></Page>;
    case 'day':
      return <Page top={top(`Against ${page.them}`, false)} base={go(c.calendar.week === 5 ? 'To the last week' : 'Next week')}><Day report={page.report} names={page.names} first={c.calendar.week === 1} /></Page>;
  }
}

/** The start of a career, after the trial evening. */
function Welcome({ c, line, next }: { c: Career; line: string; next: string }) {
  useMe(c, 0.6);
  return (
    <Page open top={<Top title="You are in" sub={clubOf(c).squad.name} />} base={<button type="button" class="play" onClick={turnPage}>To the first week</button>}>
      <div class="hole" />
      <div class="over-court"><p class="line">{line}</p><p class="line">{next}</p></div>
    </Page>
  );
}

/** Level 1. The career goes on after this, so it looks back and not ahead. */
function AtTheTop({ c }: { c: Career }) {
  useMe(c, 1);
  const { won, lost, cups, promotions, lines } = summitOf(c);
  const { year } = c.calendar;
  return (
    <Page open top={<Top title="Level 1" sub={`Year ${year}, ${SEASON_WORDS[c.calendar.season]}`} />} base={<button type="button" class="play" onClick={turnPage}>Go on</button>}>
      <div class="hole stage" />
      <div class="over-court">
        <p class="verdict won"><strong>This is the top</strong></p>
        <p class="line">There is no level after this one. You looked it up.</p>
        <div class="figures3">
          <div><strong>{won}–{lost}</strong><span>Won and lost</span></div>
          <div><strong>{promotions}</strong><span>{promotions === 1 ? 'Promotion' : 'Promotions'}</span></div>
          <div><strong>{cups}</strong><span>{cups === 1 ? 'Tournament' : 'Tournaments'} won</span></div>
        </div>
        <RatingLine c={c} />
        {lines.map((x) => <p class="line" key={x}>{x}</p>)}
        <p class="note">Nobody is going to stop you from playing on. There is a match next week, and somebody has to bring the balls.</p>
      </div>
    </Page>
  );
}

const Verdict = ({ won, sets }: { won: boolean; sets: readonly (readonly [number, number])[] }) => (
  <p class={won ? 'verdict won' : 'verdict'}><strong>{won ? 'Won' : 'Lost'}</strong><span>{setsText(sets)}</span></p>
);

// ---- A week --------------------------------------------------------------------------------

function Week({ report, c }: { report: WeekReport; c: Career }) {
  const { gains, proof, fatigue, chemistry, scouted } = report;
  const mate = chemistry && mySquad(c).members.find((m) => m.player.id === chemistry.with);
  return (
    <div class="told">
      <p class="line">{report.line}</p>
      {proof && <Drawing proof={proof} />}
      {gains.length > 0 && (
        <ul class="gains">
          {gains.map((g) => {
            const [from, to] = [shown(g.from), shown(g.to)];
            return (
              <li key={g.attribute}>
                <span>{SKILL_LABELS[g.attribute]}</span>
                <Meter value={Math.min(from, to) / 100} then={Math.max(from, to) / 100} />
                <b class={to >= from ? 'good' : 'bad'}>{to >= from ? '+' : '−'}{Math.abs(to - from).toFixed(1)}</b>
              </li>
            );
          })}
        </ul>
      )}
      {chemistry && mate && (
        <div class="fact"><span>You and {short(mate)}</span><Meter value={chemistry.from} then={chemistry.to} /><b>{chemistryWords(chemistry.to)}</b></div>
      )}
      {scouted.length > 0 && <Learned c={c} ids={scouted} />}
      <div class="fact"><span>Your legs</span><Meter value={1 - fatigue.to} tone="legs" /><b>{legsWords(fatigue.to)}</b></div>
    </div>
  );
}

/** What a week of scouting has shown, the most telling first. */
function Learned({ c, ids }: { c: Career; ids: readonly string[] }) {
  const people = Object.values(c.clubs).flatMap((x) => x.squad.members).filter((m) => ids.includes(m.player.id))
    .map((m) => ({ m, known: c.knowledge[m.player.id] ?? 0 })).sort((a, b) => a.m.player.rating - b.m.player.rating);
  return (
    <>
      <p class="note">{c.phase === 'matchDay' ? 'You find this under their names when you make the line-up.' : 'The best four of every team in the pool. You find this again when you meet them.'}</p>
      <ul class="learned">
        {people.map(({ m, known }) => (
          <li key={m.player.id}>
            <strong>{shownName(m.player)}</strong><b>{rated(m.player.rating)}</b>
            <span>{[knownFor(m.player), ...notesOn(m.player, known).map((n) => noteWords(n).toLowerCase())].join(', ')}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The training on court: how far you get, or how small the landing spot has become. */
function Drawing({ proof }: { proof: Proof }) {
  const { before, after } = proof;
  const most = Math.max(before, after);
  // The difference is a few centimetres, so the picture is drawn large and honest about the scale.
  const reach = proof.kind === 'reach';
  const a = (100 * before) / most;
  const b = (100 * after) / most;
  return (
    <figure class="proof">
      <svg viewBox="0 0 340 130" aria-hidden="true">
        <path class="turf" d="M0 0H340V130H0Z" />
        {reach ? (
          <>
            <path class="lines" d="M0 108H340M170 108V130" />
            <circle class="ball" cx={30 + 2.8 * b} cy="58" r="7" />
            <path class="was" d={`M30 74H${30 + 2.8 * a}`} />
            <path class="is" d={`M30 58H${30 + 2.8 * b - 10}`} />
            <circle class="me" cx="30" cy="66" r="11" />
          </>
        ) : (
          <>
            <path class="lines" d="M0 14H340M326 14V130" />
            <ellipse class="was" cx="170" cy="70" rx={1.5 * a} ry={0.5 * a} />
            <ellipse class="is" cx="170" cy="70" rx={1.5 * b} ry={0.5 * b} />
          </>
        )}
      </svg>
      <figcaption><strong>{proof.line}</strong><small>{reach ? `${after.toFixed(2)} m, was ${before.toFixed(2)} m` : `Lands within ${after.toFixed(2)} m, was ${before.toFixed(2)} m`}</small></figcaption>
    </figure>
  );
}

// ---- A match day ---------------------------------------------------------------------------

function Day({ report, names, first }: { report: DayReport; names: Record<string, string>; first: boolean }) {
  const { result, mine, place } = report;
  const called = callThem(Object.entries(names).filter(([id]) => id !== ME).map(([id, name]) => ({ id, name })));
  const name = (id: string): string => (id === ME ? 'You' : (called[id] ?? 'Somebody'));
  const moods = result.moods.filter((m) => m.id !== ME && Math.abs(m.delta) >= 0.04).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  // One line per person: the reason that weighed most.
  const told = moods.filter((m, i) => moods.findIndex((x) => x.id === m.id) === i).slice(0, 5);
  return (
    <>
      <p class={result.dayWon ? 'verdict won' : 'verdict'}><strong>{result.dayWon ? 'We won the day' : 'We lost the day'}</strong><span>{result.matchesWon}–{3 - result.matchesWon}</span></p>
      <ul class="results">
        {result.matches.map((m) => (
          <li key={m.match} class={m.won ? 'won' : 'lost'}>
            <div><strong>{pairNames(name(m.ours[0]), name(m.ours[1]))}</strong><small>against {name(m.theirs[0])} and {name(m.theirs[1])}</small></div>
            <b>{setsText(m.sets)}</b>
          </li>
        ))}
      </ul>
      <div class="fact two"><span>Points</span><b>{result.points.us} for us, {result.points.them} for them</b></div>
      <div class="fact two"><span>Table</span><b class={first || place.to === place.from ? '' : place.to < place.from ? 'good' : 'bad'}>{first ? nth(place.to) : place.to === place.from ? `Still ${nth(place.to)}` : `${nth(place.to)}, was ${nth(place.from)}`}</b></div>
      <RatingCard mine={mine} />
      {told.length > 0 && (
        <section>
          <h2>In the bar</h2>
          <Changes list={told.map((m) => ({ good: m.delta > 0, line: `${name(m.id)}: ${m.why}` }))} />
        </section>
      )}
    </>
  );
}

function Round({ report }: { report: RoundReport }) {
  const { mine, chemistry } = report;
  const partner = firstName(mine.record.partner.name);
  return (
    <>
      <Verdict won={report.won} sets={mine.record.sets} />
      <p class="line">{report.line}</p>
      <div class="fact"><span>You and {partner}</span><Meter value={chemistry.from} then={chemistry.to} /><b>{chemistryWords(chemistry.to)}</b></div>
      <RatingCard mine={mine} />
    </>
  );
}
