import type { Attributes, Style } from '../../sim/types.ts';
import type { Member, Personality, Trait } from '../types.ts';

/** A trade-off: every candidate has something you want and something you will regret. */
export interface Deal {
  id: string;
  pitch: readonly string[];
  catch: readonly string[];
  /** Rating compared with the average of the squad. Negative is stronger. */
  rating: readonly [number, number];
  /** Attribute points on top of what the rating promises. */
  hidden?: number;
  /** Something they are clearly worse at than the rest of their game. */
  attributes?: Partial<Attributes>;
  traits?: readonly Trait[];
  styles?: readonly Style[];
  personalities: readonly Personality[];
  member: Partial<Pick<Member, 'oneSided' | 'expects' | 'availability' | 'growth' | 'mood'>>;
  /** Comes along with a friend from the squad, at this chemistry. */
  friend?: number;
}

export const DEALS: readonly Deal[] = [
  {
    id: 'shift',
    pitch: ['Clearly better than most of us.', 'Would walk into any team in this league.'],
    catch: ['Works night shifts. Misses about one match day in three.', 'Three children, one car. Misses about one match day in three.'],
    rating: [-0.55, -0.35],
    personalities: ['calm', 'joker', 'grafter'],
    member: { availability: 0.66 },
  },
  {
    id: 'star',
    pitch: ['The best player who ever wanted to join us.', 'Won the club championship twice. Will mention it.'],
    catch: ['Match 1, every match day, or there will be a conversation.', 'Plays the first match or sulks. Then leaves.'],
    rating: [-0.55, -0.4],
    personalities: ['proud'],
    traits: ['headliner'],
    member: { expects: 1, mood: 0.2 },
  },
  {
    id: 'talent',
    pitch: ['Nineteen years old and better every week.', 'Give it a year and nobody here wins a set off this one.'],
    catch: ['Not good enough yet, and in a hurry to be somewhere else.', 'Loses matches now. And the bigger clubs are already watching.'],
    rating: [0.3, 0.5],
    personalities: ['ambitious', 'fiery'],
    member: { growth: 0.95, expects: 0.8 },
  },
  {
    id: 'veteran',
    pitch: ['Has seen every lob ever hit.', 'Hands of gold and thirty years of tricks.'],
    catch: ['The knees are from 1968. It only goes down from here.', 'Every season a little slower.'],
    rating: [-0.4, -0.2],
    styles: ['magician', 'wall', 'lobber'],
    personalities: ['calm', 'joker', 'loyal'],
    member: { growth: -0.45, expects: 0.5 },
  },
  {
    id: 'friend',
    pitch: ['Has played with {friend} for years. They hardly need words.', 'Comes with {friend}’s warmest recommendation, and it shows on court.'],
    catch: ['Less good without {friend}, and not that good to begin with.', 'A bit below our level, unless {friend} is there too.'],
    rating: [0.15, 0.35],
    personalities: ['loyal', 'worrier'],
    member: { expects: 0.6 },
    friend: 0.75,
  },
  {
    id: 'oneSide',
    pitch: ['On the {side} side there is nobody better at this level.', 'Owns the {side} side like a parking space.'],
    catch: ['Put them on the other side and they are lost.', 'Has not seen the other half of the court since 2017.'],
    rating: [-0.35, -0.2],
    personalities: ['proud', 'calm', 'worrier'],
    member: { oneSided: 1 },
  },
  {
    id: 'hidden',
    pitch: ['Just came over from tennis. The rating has not caught up yet.', 'Hardly played matches last year. Far better than the number says.'],
    catch: ['Goes to pieces on big points, and then it is the partner’s fault.', 'Loses badly. Ask any former partner. There are several.'],
    rating: [0.1, 0.3],
    hidden: 5,
    attributes: { composure: -9 },
    traits: ['loud'],
    styles: ['exTennis', 'bomber'],
    personalities: ['fiery'],
    member: { expects: 0.8 },
  },
  {
    id: 'glue',
    pitch: ['Plays with anybody, on any side, on any day.', 'Never complains. Not about sides, not about the bench, not about you.'],
    catch: ['Will lose more matches than they win at this level.', 'Everybody’s friend, nobody’s match winner.'],
    rating: [0.2, 0.4],
    personalities: ['grafter', 'loyal'],
    member: { oneSided: 0, expects: 0.2, availability: 1, growth: 0.05, mood: 0.4 },
  },
  {
    id: 'mercenary',
    pitch: ['Strong, fit, and free to start tomorrow.', 'Ready to go, and a level up from what we have.'],
    catch: ['Fourth club in three years. Do not order the shirt with a name on it.', 'Leaves as soon as somebody better calls. Somebody always calls.'],
    rating: [-0.5, -0.3],
    traits: ['courted'],
    personalities: ['ambitious'],
    member: { mood: -0.2, expects: 0.9 },
  },
];

export const NEWS_LINES = {
  improved: ['{name} has been training in secret. You can see it.', 'Something clicked for {name}. The ball sounds different now.'],
  slipped: ['{name} has lost half a step and will not talk about it.', '{name} is not quite the player of last season.'],
  leaves: ['{name} is leaving. The locker is already empty.', '{name} has found another club. No hard feelings, mostly.'],
  offer: ['Another club has called {name}. They have not said no.', '{name} got an offer and wants to hear what you think.'],
  stayed: ['{name} stays. "Do not make it weird."', '{name} turned them down. You owe somebody a match.'],
  left: ['{name} went anyway. It was a nice talk, though.', '{name} listened, nodded, and left.'],
} as const;
