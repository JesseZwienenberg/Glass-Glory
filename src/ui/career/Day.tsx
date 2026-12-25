/** The match day after the line-up: your own match, then the two others. */
import { busy, endDay, justTheResult, lookBack, leaveCareer, playMine, watching } from '../../app/career.ts';
import { matchDayOf, opponentOf } from '../../career/day.ts';
import type { Career } from '../../career/types.ts';
import { scoreText } from '../../sim/score.ts';
import { greetingOf, isRival } from '../../story/rivals.ts';
import { mySeat } from '../../team/day.ts';
import { memberOf } from '../../team/squad.ts';
import { Hint, Page, Top } from './parts.tsx';
import { planName } from './tactics.tsx';
import { pairNames, setsText, shortIn, whenWords } from './words.ts';

export function Day({ c }: { c: Career }) {
  const day = matchDayOf(c);
  const { lineUp, results, live } = c.day!;
  const short = shortIn(day.us.members, day.them.members);
  const mine = mySeat(day, lineUp!).match;
  const mates = [0, 1, 2].filter((i) => i !== mine);
  const played = results.filter((r) => r !== null);
  const won = played.filter((r) => r.won).length;
  const all = played.length === 3;
  const card = (i: number) => {
    const p = lineUp![i]!;
    const t = day.theirLineUp[i]!;
    const foes = [memberOf(day.them, t.left), memberOf(day.them, t.right)] as const;
    const r = results[i];
    const rival = i === mine && !r ? [t.left, t.right].find(isRival) : undefined;
    const now = i === mine && live && !r ? live.state.score : null;
    return (
      <section class={`game${r ? (r.won ? ' won' : ' lost') : ''}${i === mine ? ' mine' : ''}`} key={i}>
        <header><h2>{i === mine ? 'Your match' : `Match ${i + 1}`}</h2>{r && <b>{r.won ? 'Won' : 'Lost'}</b>}</header>
        <p class="names"><strong>{pairNames(short(memberOf(day.us, p.left)), short(memberOf(day.us, p.right)))}</strong><span>against {short(foes[0])} and {short(foes[1])}</span></p>
        {r ? <p class="sets2">{setsText(r.sets)}</p> : <small>{now ? `Now ${[scoreText(now), `${now.games[0]}–${now.games[1]}`].filter(Boolean).join(' ')}` : planName(p, [short(foes[0]), short(foes[1])])}</small>}
        {rival && <p class="quote"><b>{short(memberOf(day.them, rival))}</b> {greetingOf(c, rival)}</p>}
        {i === mine && r && c.desk?.mine?.live && <div class="ways"><button type="button" onClick={lookBack}>Look at the analysis again</button></div>}
        {i !== mine && results[mine] && (
          <div class="ways">
            <button type="button" onClick={() => { watching.value = i; }}>{r ? 'Watch the story' : c.day!.calls[i]!.length ? 'Go on watching' : 'Watch from the bench'}</button>
            {!r && <button type="button" onClick={() => justTheResult(i)}>Just the result</button>}
          </div>
        )}
      </section>
    );
  };
  return (
    <Page top={<Top title={opponentOf(c)!.squad.name} sub={whenWords(c)} back={leaveCareer} label="Front page" />}
      base={!results[mine] ? <button type="button" class="play" onClick={playMine}>{live && live.state.score.winner !== null ? 'Back to the analysis' : live ? 'Go on with your match' : 'Play your match'}</button>
        : all ? <button type="button" class="play" disabled={busy.value} onClick={() => void endDay()}>{busy.value ? 'The other courts are finishing' : 'To the bar'}</button> : undefined}>
      <p class="tally" role="status"><strong>{won}–{played.length - won}</strong><span>{all ? (won >= 2 ? 'The day is ours' : 'The day is theirs') : played.length ? 'in matches so far' : 'Three matches, two make a day'}</span></p>
      {results[mine] && !all && <Hint id="bench">From the bench you see the points that matter, and once or twice they look at you for help.</Hint>}
      {card(mine)}
      {mates.map(card)}
    </Page>
  );
}
