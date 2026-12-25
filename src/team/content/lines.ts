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
  'ask.apart': {
    any: ['Anybody but {partner} today, please.', 'Not with {partner}. I still hear last time.', 'Can I skip {partner} this week? I would like to enjoy a mistake again.'],
    calm: ['I would rather not play with {partner} for a while. I like quiet.'],
    fiery: ['Me and {partner} on one court? Then bring a referee.'],
    joker: ['Give me any partner but {partner}. The ball machine will do.'],
    proud: ['Last time {partner} explained my backhand to me. In front of people. No.'],
    grafter: ['I ran for {partner} for two hours and it was still my fault. Somebody else, please.'],
    loyal: ['I play with everybody. But {partner}, not this week.'],
    worrier: ['If I play with {partner} and we lose, it will be me again. Please, somebody else.'],
    ambitious: ['I lose points when {partner} starts talking. Put me with somebody else.'],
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
    any: ['I will hold the jackets.', 'Fine. Somebody has to shout "out".', 'My turn to watch? Then I am bringing a chair with a back.', 'So I am watching today. Fine. Which court has the heater?', 'Not in the team? I will keep the score, then.'],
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
    any: ['I could draw that bench from memory.', 'Shall I just leave my racket at home next week?', 'Again? I am starting to know that bench quite well.', 'Another week of clapping, then.'],
    calm: ['That is a few times in a row now. I did notice.'],
    fiery: ['Again! I might as well come in my slippers!'],
    joker: ['They have named a bar stool after me. It is not funny any more.'],
    proud: ['I used to be asked for my autograph here. Once.'],
    grafter: ['I keep training. I only wonder what for.'],
    loyal: ['I will stay. But it stings a bit, you know.'],
    ambitious: ['One more week like this and I start answering messages from other clubs.'],
  },
  wrongSide: {
    any: ['The {side}? Then my best shot stays in the bag.', 'I will do the {side}, but do not film it.', 'On the {side}? I will need a map.', 'I do not really play on the {side}. Everything comes from the wrong way.'],
    calm: ['The {side} is not my side, but we will manage.'],
    fiery: ['The {side}?! Why not put me in goal?'],
    joker: ['On the {side}? I will bring a compass.'],
    proud: ['My talent is on the other side of the court.'],
    grafter: ['The {side}, then. I will just run a bit more.'],
    worrier: ['The {side} has a different corner. I do not trust that corner.'],
  },
  favourite: {
    any: ['Me and {partner}. No excuses today.', 'With {partner}? Now we are talking.', 'Good. I know exactly where to stand with {partner}.'],
    calm: ['Nice and quiet with {partner}. Just how I like it.'],
    joker: ['Me and {partner} again! Poor opponents. Poor umpire. Poor bar.'],
    proud: ['Finally somebody on my level: I like playing with {partner}.'],
    loyal: ['Always happy to play with {partner}. Always.'],
    worrier: ['Oh, good. I sleep better before a match with {partner}.'],
  },
  granted: {
    any: ['You listened. Now I have to play well.', 'Thank you. I will try to make it look like a good idea.', 'I asked, I got it. No excuses today.'],
    calm: ['Thanks. That helps.'],
    fiery: ['YES. You will not regret it. Probably.'],
    joker: ['It worked! Next week I ask for a massage.'],
    proud: ['A wise decision. I would have made it sooner.'],
    grafter: ['Good. I will run for two.'],
    loyal: ['I will not forget that.'],
    worrier: ['Oh, you said yes. Now I am nervous about that.'],
    ambitious: ['Good. Watch the scoreboard.'],
  },
  stranger: {
    any: ['Can somebody introduce me to {partner}?', 'First time with {partner}. We need a word for "help".', 'I have never played with {partner}. Who takes the middle?', 'We should at least shake hands first, me and {partner}.'],
    calm: ['New partner. We will find out who takes what.'],
    joker: ['A blind date with {partner}. I should have shaved.'],
    worrier: ['I do not know how to play with {partner}. What if we both say "yours"?'],
    grafter: ['Never played with {partner}, but I can cover two halves if needed.'],
    proud: ['Somebody should tell {partner} that the middle is mine.'],
  },
  settled: {
    any: ['After all these matches I can hear what {partner} is thinking.', 'Playing with {partner} is like putting on old shoes.', 'We do not even call the middle any more, me and {partner}.'],
    joker: ['Playing with {partner} is like a marriage, but with fewer bandejas at home.'],
    grafter: ['Good. I know which balls to leave for {partner}.'],
  },
  sameSide: {
    any: ['We both live on the {side}. Who is moving house?', 'Two {side}-side players in one pair? That middle is going to be busy.', 'Me and {partner} both like the {side}. We will need traffic lights.'],
    fiery: ['Two people on the {side} and nobody at home on the other. Great plan.'],
    joker: ['Two {side}-side players. Somebody is going home with a black eye, and we are on the same team.'],
    worrier: ['We both play on the {side}. Who apologises to whom?'],
  },
  cannonFodder: {
    any: ['I have read the line-up twice. It still says match 1.', 'So we are the sacrifice. At least tell me the others will win.', 'Us against their best? I see what you are doing. I do not have to like it.'],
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
    any: ['Match 1 it is. Better to lose to good players than to win ugly. Better still to win.', 'Match 1. Good. Let them come.'],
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
    any: ['Fine by me. But you buy the balls.', 'Us two? I will take my side, you take the blame.', 'You and me, then. You talk, I run?', 'Good, I play with you. Do not tell the others I said that.'],
    calm: ['You and me. Nice.'],
    fiery: ['You and me! If I shout, it is not at you. Mostly.'],
    proud: ['You may play with me. Leave me the middle.'],
    worrier: ['With you? Good. You take the high ones, please.'],
    grafter: ['You and me. Leave the lines to me.'],
  },
  guest: {
    any: ['Hello, second team here. They said there would be beer.', 'I was on the sofa twenty minutes ago. Which one of you is my partner?', 'Just tell me where to stand and when to duck.'],
  },
  windy: {
    any: ['With this wind every lob is a surprise. For us as well.', 'My lob went over the fence in the warm-up. And came back.', 'Keep it low tonight. The wind plays for whoever does.', 'I tied my cap on. That should tell you enough about the lobs.'],
    joker: ['I hit one lob in the warm-up. It lives in the next village now.', 'In this wind I play doubles with the weather.'],
    worrier: ['The nets are flapping. Are nets supposed to flap?'],
    grafter: ['Wind is only running with extra steps. I can run.'],
  },
  cold: {
    any: ['The balls are frozen. Do not expect anything to jump up.', 'Nobody smashes one out of the cage in this cold.', 'I can see my own breath. I cannot see my own fingers.', 'Low balls and stiff knees tonight.'],
    joker: ['I am wearing everything I own. Do not ask me to turn my head.'],
    fiery: ['Cold? I will be warm after one bad call.'],
    loyal: ['We played here in the snow once. Good times. Blue toes.'],
    proud: ['My touch does not depend on the temperature. My mood does.'],
  },
  hot: {
    any: ['The ball flies tonight. Smash if you dare, duck if you must.', 'Bring water. Then bring more water.', 'In this heat a long rally costs you the next two.'],
    joker: ['I am already sweating and I have only paid for parking.'],
    worrier: ['Is there shade? Is there a doctor?'],
    grafter: ['Heat is fine. They get tired too.'],
  },
  wet: {
    any: ['The glass is wet. Whatever hits it stays down.', 'Do not wait for the glass tonight. It gives nothing back.', 'I nearly went through the side door in the warm-up. Careful with the turf.'],
    joker: ['I brought goggles.'],
    worrier: ['Wet glass, wet turf, wet shoes. I have read about ankles.'],
    calm: ['Wet court. Short steps and patience.'],
  },
  tough: {
    any: ['On paper they are better than us. Good thing we play on turf.', 'That is a strong pair. We will need a plan, or luck, or both.', 'If we steal this one, I am framing the ball.', 'Nobody expects anything from us there. I like that.'],
    calm: ['They are better. We can still be annoying.'],
    fiery: ['Better than us? We will see who is still smiling in an hour.'],
    joker: ['I looked at their ratings. Then I looked for the exit.', 'We have one advantage: they have no idea what I am going to do. Neither have I.'],
    worrier: ['Those two? They beat my cousin 6-0. My cousin is good.'],
    grafter: ['We make them hit one more ball. Every time. That is the plan.'],
    ambitious: ['Beat those two and people will notice.'],
  },
  easy: {
    any: ['We should win that one. I said should.', 'That one is ours to lose. Let us not.', 'I would sign for that match now.'],
    calm: ['Looks fine. No tricks, just play.'],
    joker: ['Can I book the table for after already?'],
    proud: ['I will try not to embarrass them.'],
    worrier: ['Everybody says we will win. That is when it goes wrong.'],
    ambitious: ['A win gives us nothing if it is close. So let it not be close.'],
  },
  inForm: {
    any: ['Everything goes in at the moment. Do not wake me up.', 'I am hitting it well. Use it while it lasts.', 'I hit a víbora on Thursday that people still talk about.'],
    calm: ['It is going rather well lately.'],
    joker: ['I do not know what I am doing, but it works. Nobody touch anything.'],
    proud: ['You may have noticed my week.'],
    fiery: ['I am ON FIRE. Give me a racket. Give me two.'],
  },
  outOfForm: {
    any: ['Do not look at me for miracles today.', 'My smash has left me. We are not on speaking terms.', 'I will keep it simple today. Simple is all I have.'],
    joker: ['I hit the umpire twice this week. We do not even have an umpire.'],
    worrier: ['I have forgotten how to hit a bandeja. Can you forget that? I have.'],
    proud: ['There is something wrong with my racket. Clearly.'],
    grafter: ['Nothing works, so I will run more.'],
    fiery: ['One more ball in the net and I start playing with the frame.'],
  },
} as const satisfies Record<string, Lines>;

export type Topic = keyof typeof LINES;

/** A line, with the key to remember it by. */
export interface Spoken {
  key: string;
  line: string;
}

/**
 * Picks a line that fits the character. The same seed always gives the same line. Keys in `said`
 * are lines this person used lately, the oldest first; those are kept for when nothing else is left.
 */
export function speak(topic: Topic, who: Personality, seed: number, words: Record<string, string> = {}, said: readonly string[] = []): Spoken {
  const lines: Lines = LINES[topic];
  const rng = new Rng(hash(seed, 91));
  const own = (lines[who] ?? []).map((text, i) => ({ text, key: `${topic}.${who}.${i}` }));
  const any = lines.any.map((text, i) => ({ text, key: `${topic}.any.${i}` }));
  const fresh = (list: typeof own): typeof own => list.filter((l) => !said.includes(l.key));
  const characterFirst = rng.next() < 0.75;
  const pool = [characterFirst ? own : any, characterFirst ? any : own].map(fresh).find((l) => l.length > 0);
  const { text, key } = pool ? rng.pick(pool) : [...own, ...any].sort((a, b) => said.lastIndexOf(a.key) - said.lastIndexOf(b.key))[0]!;
  const filled = text.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '');
  return { key, line: filled.charAt(0).toUpperCase() + filled.slice(1) };
}

export const say = (topic: Topic, who: Personality, seed: number, words: Record<string, string> = {}): string => speak(topic, who, seed, words).line;
