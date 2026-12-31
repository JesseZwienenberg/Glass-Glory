import type { Score } from '../sim/score.ts';
import { pointsText } from '../sim/score.ts';
import { teamOf } from '../sim/court.ts';

interface Props {
  score: Score;
  server: number;
  names: readonly string[];
  me: number;
  /** While a point is played: only the score of this game, on one small line. */
  slim?: boolean;
}

/** The scoreboard, as on television: us on top, sets, games, points. */
export function ScoreBoard({ score, server, names, me, slim }: Props) {
  const us = teamOf(me);
  const points = pointsText(score);
  const live = score.winner === null;
  if (slim && live) {
    const side = (team: 0 | 1) => <span class={`${team === us ? 'us' : 'them'}${Math.floor(server / 2) === team ? ' serving' : ''}`}>{points[team]}</span>;
    const them = us === 0 ? 1 : 0;
    return (
      <div class="score slim" role="group" aria-label={`Score: ${points[us]} ${points[them]}, games ${score.games[us]} ${score.games[them]}`}>
        {side(us)}{side(them)}{score.mode !== 'super' && <small>{score.games[us]}-{score.games[them]}</small>}
      </div>
    );
  }
  const row = (team: 0 | 1) => {
    const pair = names.slice(team * 2, team * 2 + 2);
    return (
      <div class={team === us ? 'us' : 'them'}>
        <span class={`who${live && Math.floor(server / 2) === team ? ' serving' : ''}`}><i>{pair[0]}</i>{' / '}<i>{pair[1]}</i></span>
        {score.sets.map((s, i) => (
          <span key={i} class={s[team]! > s[1 - team]! ? 'set won' : 'set'}>{s[team]}</span>
        ))}
        {live && score.mode !== 'super' && <span class="games">{score.games[team]}</span>}
        {live && <span class="pts" key={`${score.played}`}>{points[team]}</span>}
      </div>
    );
  };
  const columns = score.sets.length + (live ? (score.mode === 'super' ? 1 : 2) : 0);
  return (
    <div class="score" role="group" aria-label="Score" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${columns}, auto)` }}>
      {row(us)}
      {row(us === 0 ? 1 : 0)}
    </div>
  );
}
