/**
 * What people say. `any` fits everybody; the others are only for that character and are preferred.
 * Words in braces are filled in. {partner} can be "you", so keep it away from the start of a sentence.
 */
import { Rng, hash } from '../../sim/rng.ts';
import type { Personality } from '../types.ts';

type Lines = Partial<Record<Personality, readonly string[]>> & { any: readonly string[] };

export const LINES = {
  'ask.start': {
    any: ['I have washed my kit twice without playing in it. Can I start?', 'I would really like to play today.', 'Put me in. I brought two rackets and everything.'],
    calm: ['No drama, but I would like a match this week.', 'If there is a place today, I would enjoy it.'],
    fiery: ['If I sit on that bench once more, I am taking it home with me.', 'I did not drive forty minutes to hold the towels.'],
    joker: ['I have tried everything at the bar now. Can I play?', 'My racket has started talking to the other rackets. Let me play.'],
    proud: ['We both know I should be on court today.', 'I did not join this team to clap.'],
    grafter: ['I trained three times this week. Give me a go.', 'I swept all four courts. Let me use one.'],
    loyal: ['Whatever you decide is fine. But I would love to play.'],
    worrier: ['I am worried I will forget how it works if I sit out again.'],
    ambitious: ['My rating does not move from the bench. I need this match.', 'Other teams do let people play, I hear.'],
  },
  'ask.rest': {
    any: ['I cannot hit a thing at the moment. Leave me out today.', 'Give somebody else a go. My arm is on holiday.'],
    fiery: ['If I play like last week, that racket will not survive. Rest me.'],
    joker: ['Doctor’s orders: bar stool, ninety minutes, twice.'],
    proud: ['I would never say this out loud, but give me a week off.'],
    grafter: ['I will play if you need me. But I am running on fumes.'],
    worrier: ['Everything I hit goes in the net. Everything. Please, not today.'],
    ambitious: ['Bad form costs rating. I would rather skip this one.'],
  },
  'ask.side': {
    any: ['Put me on the {side}, please. The other side feels like driving in England.', 'Can I play on the {side}? The court makes sense from there.'],
    calm: ['I am a bit more useful on the {side}.'],
    fiery: ['On the {side}, or I will be hitting myself in the shins.'],
    proud: ['I am a {side}-side player. Ask anybody.'],
    worrier: ['On the wrong side I bump into the glass. On the {side}, please.'],
    joker: ['Only my good side today: the {side}. Same as in photos.'],
  },
  'ask.partner': {
    any: ['Can I play with {partner} today?', 'I would like to play with {partner}. We hardly need to talk.'],
    joker: ['Put me with {partner}. We have a new celebration.'],
    loyal: ['Eleven years of padel and I still play best with {partner}.', 'You know I like to play with {partner}.'],
    worrier: ['With {partner}, please. Then somebody else shouts "mine".'],
    ambitious: ['Give me a match with {partner} and I will give you a point.'],
  },
  'ask.top': {
    any: ['Let me have a go at their best pair.'],
    fiery: ['Match 1. Their best pair. Me. Now.'],
    proud: ['Match 1 is my match, I think we can agree on that.', 'You put your best player in match 1. Hello.'],
    ambitious: ['Give me match 1. Beating good players is how you become one.'],
  },
  'ask.avoidTop': {
    any: ['Anything but match 1 today, please.'],
    joker: ['Match 1? I would like to stay friends with my knees.'],
    worrier: ['Not match 1. I looked them up. I should not have looked them up.', 'If it is match 1, I need to know now. For the sleeping.'],
    grafter: ['I will run for you all day. Just not in match 1 this time.'],
  },

  benched: {
    any: ['So I am watching today. Fine. Which court has the heater?', 'Not in the team? I will keep the score, then.'],
    calm: ['I will bring the water.', 'No problem. I like watching too.'],
    fiery: ['On the bench? Me? Say that again slowly.', 'Fine. FINE. I am fine.'],
    joker: ['Excellent. I will play a deep role at the bar.', 'Then I will take charge of the bitterballen.'],
    proud: ['Interesting choice. We will see how that goes.', 'You are resting me for the big matches, I assume.'],
    grafter: ['All right. I will warm somebody up.'],
    loyal: ['If it helps the team, I will cheer. Loudly.'],
    worrier: ['Was it something I said? Was it the lob on Tuesday?'],
    ambitious: ['Nobody ever got better on a bench.', 'I will remember this when the phone rings.'],
  },
  benchedAgain: {
    any: ['Again? I am starting to know that bench quite well.', 'Another week of clapping, then.'],
    calm: ['That is a few times in a row now. I did notice.'],
    fiery: ['Again! I might as well come in my slippers!'],
    joker: ['They have named a bar stool after me. It is not funny any more.'],
    proud: ['I used to be asked for my autograph here. Once.'],
    grafter: ['I keep training. I only wonder what for.'],
    loyal: ['I will stay. But it stings a bit, you know.'],
    ambitious: ['One more week like this and I start answering messages from other clubs.'],
  },
  wrongSide: {
    any: ['On the {side}? I will need a map.', 'I do not really play on the {side}. Everything comes from the wrong way.'],
    calm: ['The {side} is not my side, but we will manage.'],
    fiery: ['The {side}?! Why not put me in goal?'],
    joker: ['On the {side}? I will bring a compass.'],
    proud: ['My talent is on the other side of the court.'],
    grafter: ['The {side}, then. I will just run a bit more.'],
    worrier: ['The {side} has a different corner. I do not trust that corner.'],
  },
  favourite: {
    any: ['With {partner}? Now we are talking.', 'Good. I know exactly where to stand with {partner}.'],
    calm: ['Nice and quiet with {partner}. Just how I like it.'],
    joker: ['Me and {partner} again! Poor opponents. Poor umpire. Poor bar.'],
    proud: ['Finally somebody on my level: I like playing with {partner}.'],
    loyal: ['Always happy to play with {partner}. Always.'],
    worrier: ['Oh, good. I sleep better before a match with {partner}.'],
  },
  stranger: {
    any: ['I have never played with {partner}. Who takes the middle?', 'We should at least shake hands first, me and {partner}.'],
    calm: ['New partner. We will find out who takes what.'],
    joker: ['A blind date with {partner}. I should have shaved.'],
    worrier: ['I do not know how to play with {partner}. What if we both say "yours"?'],
    grafter: ['Never played with {partner}, but I can cover two halves if needed.'],
    proud: ['Somebody should tell {partner} that the middle is mine.'],
  },
  settled: {
    any: ['Playing with {partner} is like putting on old shoes.', 'We do not even call the middle any more, me and {partner}.'],
    joker: ['Playing with {partner} is like a marriage, but with fewer bandejas at home.'],
    grafter: ['Good. I know which balls to leave for {partner}.'],
  },
  sameSide: {
    any: ['Two {side}-side players in one pair? That middle is going to be busy.', 'Me and {partner} both like the {side}. We will need traffic lights.'],
    fiery: ['Two people on the {side} and nobody at home on the other. Great plan.'],
    joker: ['Two {side}-side players. Somebody is going home with a black eye, and we are on the same team.'],
    worrier: ['We both play on the {side}. Who apologises to whom?'],
  },
  cannonFodder: {
    any: ['So we are the sacrifice. At least tell me the others will win.', 'Us against their best? I see what you are doing. I do not have to like it.'],
    calm: ['We will keep their best pair busy for you. Go and win the other two.'],
    fiery: ['You are feeding us to them! Then I will bite.'],
    joker: ['Cannon fodder reporting for duty. Do we get a medal or a beer?'],
    proud: ['I am nobody’s decoy.'],
    grafter: ['Someone has to do it. I will make them work for every ball.'],
    loyal: ['For the team, then. You owe me a beer.'],
    worrier: ['Their best pair. Against us. Have you seen us?'],
    ambitious: ['Lose for the team? My rating is also part of the team.'],
  },
  matchOne: {
    any: ['Match 1. Good. Let them come.'],
    fiery: ['YES. Match 1. Where are they?'],
    proud: ['Match 1. As it should be.', 'Good to see that somebody here has an eye for quality.'],
    ambitious: ['Match 1 is where you learn something. Thank you.'],
  },
  matchOneScared: {
    any: ['Match 1? Are you sure? You look sure. That worries me.'],
    worrier: ['Match 1. I will be in the changing room, breathing into a bag.', 'Their best pair? I just remembered I have a knee.'],
  },
  bestTogether: {
    any: ['Our two best together: one certain point. And the other two matches?', 'That is a lot of eggs in match {match}.'],
    grafter: ['The two best in one pair means the rest of us run double.'],
    ambitious: ['A top pair in match {match}. That is how serious teams do it.'],
    joker: ['The A-team in match {match}, and we are the band that plays afterwards.'],
  },
  noLob: {
    any: ['Lob first? My lobs are more of a gift.', 'You have seen my lob, right? They will be smashing all evening.'],
    joker: ['My lobs? I might as well write "smash me" on the ball.'],
    worrier: ['If I lob, it comes back. Fast. At me.'],
  },
  noNet: {
    any: ['To the net early? I am happier with some glass behind me.', 'I can get to the net. It is what happens there that worries me.'],
    grafter: ['I will run to the net. I will also be running back.'],
  },
  planFits: {
    any: ['{tactic}? Yes. I can do that with my eyes shut.', '{tactic}. Good, that is my kind of match.'],
    calm: ['{tactic}. Sensible.'],
    proud: ['{tactic}. You finally built a plan around me.'],
    fiery: ['{tactic}! Yes! Come on!'],
  },
  weakSpot: {
    any: ['I have watched {opponent}: {weak} is where it hurts.', '{opponent} is good, but {weak}? No.'],
    joker: ['{opponent} and {weak} are not on speaking terms.'],
    ambitious: ['I made notes. {opponent}, page two: {weak}.'],
    worrier: ['They say {opponent} has trouble with {weak}. They say that about me too.'],
  },
  withYou: {
    any: ['You and me, then. You talk, I run?', 'Good, I play with you. Do not tell the others I said that.'],
    calm: ['You and me. Nice.'],
    fiery: ['You and me! If I shout, it is not at you. Mostly.'],
    proud: ['You may play with me. Leave me the middle.'],
    worrier: ['With you? Good. You take the high ones, please.'],
    grafter: ['You and me. Leave the lines to me.'],
  },
} as const satisfies Record<string, Lines>;

export type Topic = keyof typeof LINES;

/** Picks a line that fits the character. The same seed always gives the same line. */
export function say(topic: Topic, who: Personality, seed: number, words: Record<string, string> = {}): string {
  const lines: Lines = LINES[topic];
  const rng = new Rng(hash(seed, 91));
  const own = lines[who];
  const text = rng.pick(own && rng.next() < 0.8 ? own : lines.any);
  const filled = text.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '');
  return filled.charAt(0).toUpperCase() + filled.slice(1);
}
