/** The people you keep running into. All of them are invented. */
import type { RivalId, RivalSpec } from '../story/types.ts';

/**
 * What they say before a match is chosen by what happened between you:
 * - `first`: you have never played each other
 * - `lost`, `won`: seen from them, the last match
 * - `close`: the last one went to a super tiebreak; `third`: to a whole third set (without words for that: `close`)
 * - `beatenOften`, `winsOften`: three or more apart, again seen from them
 * - `longAgo`: more than a year; `friend`, `grudge`: they like you, or they do not
 */
export const RIVALS: Record<RivalId, RivalSpec> = {
  'rival-merel': {
    name: 'Merel Drost', pronoun: 'she', style: 'counterpuncher', traits: ['quick', 'targetFinder'], side: 'other', personality: 'ambitious',
    about: 'Started in the same week as you, at the same level. Runs everything down and writes everything down.',
    from: 0, lead: [-0.05, 0], pace: 0.75,
    words: {
      first: ['"Same week, same rating. One of us is going to be first, and I brought a pen."', '"I have an empty page with your name on it. It looks a bit sad. Shall we?"'],
      lost: ['"I read back what went wrong. It was four pages. Good evening."', '"You beat me last time. I have underlined it."'],
      won: ['"Last time went well. For the notebook, I mean."', '"I would not change anything, if I were you. That helps me."'],
      close: ['"Last time it was two points. I know which two."', '"I have dreamt about that tiebreak. You were in it. You netted it."', '"Ten points. I have drawn all of them. Number seven is not nice for you."'],
      third: ['"Three sets, last time. I have read back all three. The last one twice."', '"Our third set is eleven pages. You are on every one of them."'],
      beatenOften: ['"It is {won}-{lost} for you. I am running out of notebook, not of ideas."', '"{won}-{lost}. My mother asks who you are. I say: a chapter."'],
      winsOften: ['"{lost}-{won}. I could show you the graph, but it is not a nice graph."', '"You still look at the ball too late. I am only saying it because I like to win fairly."'],
      longAgo: ['"I had to go back two notebooks to find you."', '"It has been a while. Your page has gone yellow."'],
      passing: ['"Same pool, other court, again. I have a theory about it. It has footnotes."', '"You keep choosing another match. I am not offended. I have only written it down."', '"I watched you from court 3 last time. Two pages, and one drawing."'],
      friend: ['"I hope you play well. I hope I play better. Coffee after?"'],
      grudge: ['"Page one. Your name. Underlined twice."'],
    },
    works: ['Every Tuesday on the back court with {what}, notebook on the bench.', 'Has written eleven pages about {what} and is now practising them.', 'Can explain in three colours of ink what is wrong with {what}, and has started on it.'],
    joins: {
      pitch: 'Knows your game better than you do, and wants to use it for you this time.',
      catch: 'Wants to play every match day, and it will be noted down when that does not happen.',
      member: { expects: 1, oneSided: 0.6 },
    },
  },
  'rival-guus': {
    name: 'Guus Baltus', pronoun: 'he', style: 'bomber', traits: ['smasher', 'bodyHunter'], side: 'left', personality: 'proud',
    about: 'Wears sunglasses indoors. Announces his smashes, then hits them, then tells you about them.',
    from: 1, lead: [-0.45, 0.25], pace: 0.6,
    words: {
      first: ['"Stand a bit further back. No, further. It is for your own safety."', '"You may have heard of me. If not, you are going to hear me."'],
      lost: ['"The sun was in my eyes. Yes, inside."', '"I let you win last time. It is good for the sport."'],
      won: ['"They are still looking for that last ball."', '"Did you bring a helmet this time?"'],
      close: ['"Close? I was resting. Between points. For two hours."', '"I wanted to give the people a long match. You are welcome."'],
      beatenOften: ['"I have a new racket. The old one could not beat you."', '"{won}-{lost}. But who counts? I do not count. It is {won}-{lost}."'],
      winsOften: ['"I feel bad about it, you know. Not on court. But later, for a minute."', '"Same as always? I hit it, you look at it?"'],
      longAgo: ['"Have we met? I do not see much, with these on."', '"I know that face! No. Wait. Yes. You are the one who ducks."'],
      passing: ['"You again! On the other court again. Very sensible."', '"People ask why we never play each other. I say: have you seen my smash?"', '"I looked for you last time. With these on, so it took a while."'],
      friend: ['He takes off the sunglasses. "Do not tell anybody. Good luck."'],
      grudge: ['"Every smash tonight is for you. I have written your name on the balls."'],
    },
    works: ['Has been seen working on {what}, with his sunglasses off. So it is serious.', 'Says that he does not practise {what}. Four people have seen him do it.', 'Tells everybody that {what} is for people without a smash. Has booked six lessons in it.'],
    joins: {
      pitch: 'Nobody hits a ball harder at this level, and he will tell your opponents beforehand.',
      catch: 'Every lost point is the partner’s. And he plays left, whatever you say.',
      member: { expects: 0.9, oneSided: 1, traits: ['loud'] },
    },
  },
  'rival-truus': {
    name: 'Truus Akkerman', pronoun: 'she', style: 'lobber', traits: ['lobber', 'stationary'], side: 'right', personality: 'calm',
    age: 67, about: '{age}, a new hip, and a lob that comes down with snow on it. Has never been seen running.',
    from: 1, lead: [-0.75, 0.3], pace: 0.08, until: 5,
    words: {
      first: ['"Oh, you are new. Do you like running, dear?"', '"What nice shoes, dear. Good for running, I hope."'],
      lost: ['"You were very quick last time. It must be exhausting."', '"Well played last time. I have thought of something."'],
      won: ['"Did your neck recover, dear? All that looking up."', '"I have knitted a sleeve since then. That was a long second set, for you."'],
      close: ['"That was exciting. I had to sit down afterwards. I had been standing all that time."', '"So close, last time. I nearly had to move."'],
      beatenOften: ['"You have solved me. It took my husband forty years."', '"You again. I have brought a cushion, it never takes long."'],
      winsOften: ['"I keep telling them not to be hard on you."', '"Shall I play them a little lower today? No? Good for you."'],
      longAgo: ['"You have grown. Or I have shrunk."', '"Oh, it is you. I thought that you had given up, dear. So many do."'],
      passing: ['"I always see you running on the other court, dear. It looks tiring."', '"One day we will play again. I am in no hurry. I never am."'],
      friend: ['"I baked something. It is in your bag. Now go and stand at the back, please."'],
      grudge: ['"I am not angry, dear. I am going to lob you until you apologise."'],
    },
    works: ['Has been sitting next to the court, watching others work on {what}. Nodding.', 'Tried out something new with {what}, and then had tea.', 'Had one look at {what} and said: "Oh, is that all?"'],
  },
  'rival-evertjan': {
    name: 'Evert-Jan Bolhuis', pronoun: 'he', style: 'exTennis', traits: ['tennisPlayer', 'glassShy', 'hothead'], side: 'right', personality: 'fiery',
    about: 'Six identical rackets, twenty years of tennis, and a personal conflict with the back glass.',
    from: 3, lead: [-0.15, 0.1], pace: 0.7,
    words: {
      first: ['"In tennis that wall would not be there. I just want to have said it."', '"Twenty years of tennis. How hard can it be? Do not answer that."'],
      lost: ['"In tennis I would have won that."', '"The glass was on your side. I mean that literally."'],
      won: ['"You see? Just hit through it."', '"I hardly touched the glass last time. That is the secret."'],
      close: ['"A match to ten points is not a set. I have written to somebody about it."', '"In tennis we would still be playing. I would like that. I would be ahead by now."'],
      third: ['"A whole third set. Somebody must have read my letter."', '"Three sets, the way it should be. In tennis we call that a warm-up."'],
      beatenOften: ['"I am on my fifth racket because of you."', '"The rackets are afraid of you. I have asked them."'],
      winsOften: ['"I am starting to like this sport."', '"In tennis people would shake my hand and find another sport."'],
      longAgo: ['"Since we last met I have learned to wait for the ball. It is horrible."', '"It has been so long that I have other rackets now. Six of them."'],
      passing: ['"Always another court. In tennis there is a draw for that."', '"I could hear you play last time. You could hear me too, they say."', '"Are you hiding, or am I? Do not tell me."'],
      friend: ['"Good luck. And if it comes off the glass, take your time. You told me that."'],
      grudge: ['"I have six rackets, and tonight all six are for you."'],
    },
    works: ['Has rented a court, alone, at night, for {what}. You could hear it.', 'Now has a trainer just for {what}. The trainer looks pale.', 'Is learning {what} from a book. The book has been thrown twice.'],
    joins: {
      pitch: 'Drives from the back like nobody else here, and has finally made peace with the glass. Almost.',
      catch: 'Wants match 1, like he had in tennis. Otherwise he will be on the phone.',
      member: { expects: 0.9, oneSided: 0.5, traits: ['headliner'] },
    },
  },
  'rival-bo': {
    name: 'Bo Wijnands', pronoun: 'she', style: 'netHunter', traits: ['tapOutMerchant', 'iceCold'], side: 'other', personality: 'ambitious',
    age: 17, about: '{age}, extremely polite, and better every time you look. Does homework between sets.',
    from: 4, lead: [0.45, -0.35], pace: 1.05,
    words: {
      first: ['"It is an honour. My mother says that you have been playing for ages."', '"Hello! I have seen all your matches. It did not take long, there is one online."'],
      lost: ['"Thank you for last time. I learned such a lot. I have fixed most of it."', '"You were so good last time. Is your knee better?"'],
      won: ['"I am sorry about last time. I had an exam, so I had to be quick."', '"Would you like the side with less running? I do not mind."'],
      close: ['"My teacher let me write an essay about our tiebreak. I got an eight."', '"I was really nervous in that tiebreak. You were too, right? You were holding my racket."'],
      third: ['"My teacher let me write an essay about our third set. I got an eight."', '"I was really nervous in that third set. You were too, right? You were holding my racket."'],
      beatenOften: ['"I have you as my background picture. For motivation."', '"My friends ask why I keep playing against you. I say: you only get this from older people."'],
      winsOften: ['"You must not give up. That is what I tell everybody."', '"Shall we just enjoy it? I always tell my grandfather that too."'],
      longAgo: ['"I was only little when we last played. A year ago."', '"You still play! That is so good for you."'],
      passing: ['"We keep missing each other! I always wave. You are always picking up a ball."', '"I asked for your match again. They told me to be nice."', '"Shall we just play each other this time? I will ask very nicely."'],
      friend: ['"If I win, will you still help me with the bandeja?"'],
      grudge: ['"Good evening." Nothing else. From Bo that is a declaration of war.'],
    },
    works: ['Skipped a school party for {what}. Did not even mind.', 'Has been working on {what} before school. Before school!', 'Got a nine for a school talk about {what}, and is now busy with the ten.'],
    older: {
      age: 19,
      about: '{age}, extremely polite, and better every time you look. Studies something with numbers, mostly on the bench.',
      words: {
        won: ['"I am sorry about last time. I had a train to catch, so I had to be quick."', '"Would you like the side with less running? I do not mind."'],
        close: ['"I used our tiebreak for my statistics course. You were lucky. Significantly."', '"I was really nervous in that tiebreak. You were too, right? You were holding my racket."'],
        third: ['"I used our third set for my statistics course. You were lucky. Significantly."', '"I was really nervous in that third set. You were too, right? You were holding my racket."'],
        longAgo: ['"I still had braces when we last played. You have not changed at all. Hardly."', '"You still play! That is so good for you."'],
      },
      works: ['Has put {what} into her timetable, between two lectures.', 'Skipped a party for {what}. All students do that, she says. They do not.', 'Is writing a paper about {what}. The field work is going well.'],
    },
    joins: {
      pitch: 'The best volleys of her age in the whole region, and still getting better.',
      catch: 'Bigger clubs call her every week. One day she will pick up, politely.',
      member: { expects: 0.9, oneSided: 0.4, traits: ['courted'] },
    },
  },
  'rival-mirror': {
    // A placeholder: the player can change it, see `renameRival`.
    name: 'Sven Spiegel', pronoun: 'he', style: 'allRounder', traits: ['quick', 'wall', 'hothead'], side: 'left', personality: 'fiery',
    about: 'Left side, very fast, gets everything back. A víbora that hisses and a smash that leaves the building. On a good day.',
    // Everything you can want from a left-side player, except peace of mind.
    shape: { speed: 15, anticipation: 6, glass: 11, stamina: 2, overhead: 12, smash: 10, composure: -22, touch: -8, serve: -8, net: -6, ground: -6, lob: -6 },
    talent: 1.5,
    from: 0, lead: [0, 0], pace: 0.85,
    words: {
      first: ['"They say that you play like me. I say that you play like me a bit slower."', '"So you are the other one."'],
      lost: ['"I was not myself last time. That is the problem with us, right?"', '"Last time I beat myself. You were standing in the way."'],
      won: ['"Last time everything went in. I do not know why either."', '"I had one of those evenings. You know them. I hope that you do not have one now."'],
      close: ['"I looked at you in that tiebreak and thought: now comes the mistake. Then I made it. Or was it you?"', '"The barman could not tell who was winning. Neither could I. Neither could you."'],
      third: ['"I looked at you in that third set and thought: now comes the mistake. Then I made it. Or was it you?"', '"Three sets, and the barman still could not tell us apart."'],
      beatenOften: ['"It is annoying to lose to somebody who makes the same faces."'],
      winsOften: ['"It is strange. I know everything that you are going to do. I would do it too."'],
      longAgo: ['"I had almost forgotten what I look like."', '"I kept thinking that I saw you. It was always a window."'],
      passing: ['"We keep ending up on different courts. That is better for the rackets."', '"I saw you last time, two courts away. Same mistake, same face."', '"If I were you, I would avoid me too."'],
      friend: ['"If we ever play together, who says sorry first?"'],
      grudge: ['"There is only room for one of us in this club, and you know how stubborn we are."'],
    },
    works: ['Broke two rackets over {what}, and then it worked.', 'Works on {what} until it goes well, or until it gets dark.', 'Did {what} perfectly for one evening, and has been looking for it ever since.'],
    joins: {
      pitch: 'Fast, gets everything back, and on a good evening nobody touches him.',
      catch: 'Not every evening is good. And he plays on the left. Only on the left.',
      member: { expects: 0.9, oneSided: 1 },
    },
  },
};
