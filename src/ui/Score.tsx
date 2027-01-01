import type { Score } from '../sim/score.ts';
import { deciderOf, pointsText } from '../sim/score.ts';
import { teamOf } from '../sim/court.ts';

interface Props {
  score: Score;
  server: number;
  names: readonly string[];
  me: number;
  /** While a point is played: only the score of this game, on one small line. */
  slim?: boolean;
}

/** A name of so many letters always fits. */
const SHORT = 8;

/** The scoreboard, as on television: us on top, sets, games, points. */
export function ScoreBoard({ score, server, names, me, slim }: Props) {
  const us = teamOf(me);
  const points = pointsText(score);
  const live = score.winner === null;
  // Three times 40-40 look the same, and only the last one decides the game.
  const decides = live && deciderOf(score) ? ' decides' : '';
  if (slim && live) {
    const side = (team: 0 | 1) => <span class={`${team === us ? 'us' : 'them'}${Math.floor(server / 2) === team ? ' serving' : ''}`}>{points[team]}</span>;
    const them = us === 0 ? 1 : 0;
    return (
      <div class={`score slim${decides}`} role="group" aria-label={`Score: ${points[us]} ${points[them]}, games ${score.games[us]} ${score.games[them]}`}>
        {side(us)}{side(them)}{score.mode !== 'super' && <small>{score.games[us]}-{score.games[them]}</small>}
      </div>
    );
  }
  const row = (team: 0 | 1) => {
    const pair = names.slice(team * 2, team * 2 + 2);
    // A long name makes room for a short one.
    const gives = (name: string): number => (name.length > SHORT || pair.every((n) => n.length <= SHORT) ? 1 : 0);
    const [first, second] = pair.map((name) => <i style={{ flexShrink: gives(name) }}>{name}</i>);
    return (
      <div class={team === us ? 'us' : 'them'}>
        <span class={`who${live && Math.floor(server / 2) === team ? ' serving' : ''}`}>{first}{' / '}{second}</span>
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
    <div class={`score${decides}`} role="group" aria-label="Score" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${columns}, auto)` }}>
      {row(us)}
      {row(us === 0 ? 1 : 0)}
    </div>
  );
}
