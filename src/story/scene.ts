/** What is going on this week: who could play a part in an event, and what is true. */
import { hash, hashText } from '../sim/rng.ts';
import { levelOf } from '../sim/levels.ts';
import type { Conditions } from '../sim/physics.ts';
import { clubOf, meIn, mySquad, strongest } from '../career/clubs.ts';
import { conditionsOf, nextTie, opponentOf } from '../career/day.ts';
import { DIVISIONS } from '../career/content/league.ts';
import { placeOf } from '../career/league.ts';
import { ME, type Career, type Club, type MatchRecord } from '../career/types.ts';
import { RIVALS } from '../content/rivals.ts';
import { chemistryOf } from '../team/squad.ts';
import type { Member, Squad } from '../team/types.ts';
import { ageOf, isRival, regardOf, rivalIn, tallyWith } from './rivals.ts';
import type { FoeRole, MateRole, Need, RivalId, RivalRole } from './types.ts';

/** Share of the teams that come from around the corner. */
const NEIGHBOURS = 0.28;

export interface Scene {
  c: Career;
  me: Member;
  squad: Squad;
  mates: Member[];
  /** This week's opponents, or null in the week of the tournament. */
  them: Club | null;
  home: boolean;
  weather: Conditions | null;
  /** Our place in the table, 0 before the first match day. */
  place: number;
  /** My own matches in this competition, the last one first. */
  recent: MatchRecord[];
}

export function sceneOf(c: Career): Scene {
  const squad = mySquad(c);
  const tie = nextTie(c);
  const first = c.calendar.count - c.calendar.week;
  return {
    c,
    me: meIn(c),
    squad,
    mates: squad.members.filter((m) => m.player.id !== ME),
    them: opponentOf(c),
    home: tie?.home === c.club,
    weather: conditionsOf(c),
    place: c.calendar.week === 0 ? 0 : placeOf(c.pool, c.club),
    recent: c.matches.filter((m) => m.week >= first).reverse(),
  };
}

const lastPartner = (s: Scene): string | undefined => s.recent.find((m) => m.kind === 'league')?.partner.id;

/** Neighbours stay neighbours: it follows from the two clubs. */
export const areNeighbours = (a: string, b: string): boolean => {
  const [x, y] = a < b ? [a, b] : [b, a];
  return (hash(hashText(x), hashText(y), 503) >>> 0) / 2 ** 32 < NEIGHBOURS;
};

/** Everybody who fits a part, in no particular order. */
export function matesFor(s: Scene, role: MateRole, mate?: Member): Member[] {
  const { mates, squad } = s;
  const last = lastPartner(s);
  const won = s.recent[0]?.won;
  const knows = (m: Member): number => chemistryOf(squad, ME, m.player.id);
  switch (role) {
    case 'anyone':
      return mates;
    case 'benched':
      return mates.filter((m) => m.benchRun > 0);
    case 'unhappy':
      return mates.filter((m) => m.mood < -0.18);
    case 'partner':
      return mates.filter((m) => m.player.id === last);
    case 'lostWith':
      return won === false ? mates.filter((m) => m.player.id === last) : [];
    case 'wonWith':
      return won === true ? mates.filter((m) => m.player.id === last) : [];
    case 'friend':
      return mates.filter((m) => knows(m) >= 0.4);
    case 'stranger':
      return mates.filter((m) => knows(m) < 0.15);
    case 'young':
      return mates.filter((m) => m.growth >= 0.3);
    case 'old':
      return mates.filter((m) => m.growth <= 0);
    case 'slump':
      return mates.filter((m) => m.form < -0.35);
    case 'hot':
      return mates.filter((m) => m.form > 0.35);
    case 'best':
      return strongest({ ...squad, members: mates }, 1);
    case 'weakest':
      return strongest({ ...squad, members: mates }, 9).slice(-1);
    case 'regular':
      return mates.filter((m) => m.played >= 2);
    case 'buddy':
      return mates.filter((m) => m.player.id === mate?.favourite);
  }
}

export function foesFor(s: Scene, role: FoeRole): Member[] {
  if (!s.them) return [];
  const members = s.them.squad.members.filter((m) => !isRival(m.player.id));
  return role === 'best' ? strongest({ ...s.them.squad, members }, 1) : members;
}

export function rivalsFor(s: Scene, role: RivalRole): RivalId[] {
  const inClub = (id: string): RivalId[] => clubOf(s.c, id).squad.members.map((m) => m.player.id).filter(isRival);
  if (role === 'next') return s.them ? inClub(s.them.squad.id) : [];
  if (role === 'around') return s.c.pool.clubs.filter((id) => id !== s.c.club).flatMap(inClub);
  return [role];
}

/** Whether something is true this week. `rival` is the one in the event, if any. */
export function holds(s: Scene, need: Need, rival?: RivalId): boolean {
  const { c, me, weather, recent } = s;
  if (typeof need === 'object') {
    if ('fact' in need) return (c.story.facts[need.fact] ?? 0) === need.is;
    if ('year' in need) return c.calendar.year >= need.year;
    if ('age' in need) {
      const age = rival && ageOf(c, rival);
      return age !== undefined && age >= need.age[0] && age <= need.age[1];
    }
    return c.bestLevel <= need.level[0] && c.bestLevel >= need.level[1];
  }
  const wind = weather && !weather.indoor ? Math.hypot(weather.windX, weather.windY) : 0;
  const tally = rival ? tallyWith(c, rival) : null;
  switch (need) {
    case 'matchDay':
      return s.them !== null;
    case 'tournament':
      return s.them === null;
    case 'firstWeek':
      return c.calendar.week === 0;
    case 'lastDay':
      return c.calendar.week === 4;
    case 'home':
      return s.them !== null && s.home;
    case 'away':
      return s.them !== null && !s.home;
    case 'indoor':
      return weather?.indoor === true;
    case 'outdoor':
      return weather?.indoor === false;
    case 'windy':
      return wind >= 2.5;
    case 'cold':
      return weather !== null && weather.temperature <= 9;
    case 'frost':
      return weather !== null && weather.temperature <= 1;
    case 'hot':
      return weather !== null && weather.temperature >= 26;
    case 'wet':
      return weather !== null && weather.damp >= 0.3;
    case 'winter':
    case 'spring':
    case 'summer':
    case 'autumn':
      return c.calendar.season === need;
    case 'derby':
      return s.them !== null && areNeighbours(c.club, s.them.squad.id);
    case 'oldClub':
      return s.them !== null && c.seasons.some((x) => x.club === s.them!.squad.id);
    case 'race':
      return s.them !== null && c.calendar.week >= 3 && s.place <= 2;
    case 'drop':
      return s.them !== null && c.calendar.week >= 2 && s.place >= 5 && c.pool.division > 0;
    case 'twoUp':
      return c.pool.division + 2 < DIVISIONS;
    case 'wonLast':
      return recent[0]?.won === true;
    case 'lostLast':
      return recent[0]?.won === false;
    case 'closeLast':
      return recent[0]?.sets.length === 3;
    case 'streak':
      return recent.length >= 3 && recent.slice(0, 3).every((m) => m.won);
    case 'slump':
      return recent.length >= 2 && recent.slice(0, 3).every((m) => !m.won);
    case 'tired':
      return c.fatigue >= 0.35;
    case 'fresh':
      return c.fatigue <= 0.12;
    case 'newHere':
      return c.seasons.length > 0 && c.bond < 0.12;
    case 'settled':
      return c.bond >= 0.35;
    case 'deepSquad':
      return s.squad.members.length > 6;
    case 'leftSide':
      return me.player.side === 'left';
    case 'rightSide':
      return me.player.side === 'right';
    case 'rivalNext':
      return rival !== undefined && s.them?.squad.members.some((m) => m.player.id === rival) === true;
    case 'stopped':
      return rival !== undefined && c.story.rivals?.[rival]?.stopped === true;
    case 'metOnce':
      return tally !== null && tally.won + tally.lost >= 1;
    case 'metTwice':
      return tally !== null && tally.won + tally.lost >= 2;
    case 'metOften':
      return tally !== null && tally.won + tally.lost >= 4;
    case 'leads':
      return tally !== null && tally.won > tally.lost;
    case 'trails':
      return tally !== null && tally.won < tally.lost;
    case 'likes':
      return rival !== undefined && regardOf(c, rival) >= 0.35;
    case 'dislikes':
      return rival !== undefined && regardOf(c, rival) <= -0.05;
    case 'canJoin':
      return rival !== undefined && RIVALS[rival].joins !== undefined;
    case 'behindRival':
      return rival !== undefined && levelOf(rivalIn(c, rival)!.player.rating) < levelOf(me.player.rating);
  }
}
