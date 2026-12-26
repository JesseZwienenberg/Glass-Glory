/** Events about the player: the body, the head and the shots. */
import type { EventSpec } from '../../story/types.ts';
import { club, form, fresher, know, learn, mood, tired, together, vouchers } from '../effects.ts';

export const MY_EVENTS: readonly EventSpec[] = [
  {
    id: 'foundRacket', title: 'Somebody else\'s racket', theme: 'club', rest: 120,
    text: 'Behind court 4 you find a racket in the bushes. Expensive, hardly used, and wet on one side.',
    choices: [
      {
        label: 'Hand it in at the bar', hint: 'Honest. Sometimes that pays.',
        result: { line: 'It belongs to the chairman, who had told everybody it was stolen. You get vouchers, and a request to forget this.', effects: [vouchers(5)] },
      },
      {
        label: 'Put it in the group chat', hint: 'Good for a laugh with the team.',
        result: { line: 'Eleven people say that it is theirs. One of them knows what colour it is.', effects: [mood('everybody', 0.1)] },
      },
      {
        label: 'Hit a few balls with it first', hint: 'It would do your arm good. Somebody may recognise it.',
        result: { line: 'It plays beautifully. The owner, who is standing behind you, agrees.', effects: [form('me', 0.3), club(-0.03)] },
      },
    ],
  },
  {
    id: 'cardboard', title: 'You, in cardboard', theme: 'club', needs: [{ level: [6, 1] }], rest: 160,
    text: 'The club shop wants a life-size photo of you between the shoes and the grips. "People trust somebody who sweats," says the man behind the counter.',
    choices: [
      {
        label: 'Pose for it', hint: 'Vouchers for you. The others will have something to say about it.',
        result: { line: 'You stand next to the till. By Sunday you have a moustache.', effects: [vouchers(9), mood('everybody', -0.1)] },
      },
      {
        label: 'Only with the whole team', hint: 'Less for you, and a very wide piece of cardboard.',
        result: { line: 'It does not fit through the door, so you all stand in the car park.', effects: [vouchers(3), mood('everybody', 0.12)] },
      },
      {
        label: 'Say that you would rather train', hint: 'You mean it, and you had better show it.',
        result: { line: 'You train. The cardboard has become somebody from the second team, who has never sold so many socks.', effects: [learn('best', 0.6), tired(0.05)] },
      },
    ],
  },
  {
    id: 'niggle', title: 'The elbow makes a sound', theme: 'body', needs: ['tired'], weight: 3, rest: 60,
    text: 'When you bend your arm, your elbow sounds like a bag of crisps. It does not hurt. It is only trying to tell you something.',
    choices: [
      {
        label: 'Listen: no smashes this week', hint: 'You rest a little and lose a little.',
        result: { line: 'You bandeja everything. It is almost elegant.', effects: [fresher(0.18), learn('smash', -0.8), learn('overhead', 0.26)] },
      },
      {
        label: 'Tape and play on', hint: 'Your rhythm stays. If you are too tired, the sound comes back.',
        result: {
          chance: 0.6, lever: 'fresh',
          good: { line: 'The tape holds. You have more trust in tape than in doctors now.', effects: [form('me', 0.25)] },
          bad: { line: 'It holds until Thursday.', effects: [tired(0.12), form('me', -0.1)], later: { event: 'niggleBack', weeks: 1 } },
        },
      },
      {
        label: 'See the physio', hint: 'Boring exercises, an evening gone, and a better body.',
        result: { line: 'You get a rubber band and a serious look. Both work.', effects: [learn('stamina', 0.6), fresher(0.06), form('me', -0.25)] },
      },
    ],
  },
  {
    id: 'niggleBack', title: 'The crisps are back', theme: 'body', step: true,
    text: 'It hurts now. You notice it when you open doors, jars, and a conversation about padel.',
    choices: [
      {
        label: 'Three weeks of soft balls', hint: 'It heals. Your smash will feel far away.',
        result: {
          line: 'You discover that the net also has a top.', effects: [learn('smash', -1.2)],
          lasting: { weeks: 3, effects: [fresher(0.05), learn('touch', 0.26)], end: 'The elbow is quiet again. You smash one ball, to be sure, and then nine more.' },
        },
      },
      {
        label: 'Painkillers until the break', hint: 'Fine on court, and you pay with the rest of your body.',
        result: { line: 'You feel nothing. That is what they are for, and also the problem.', effects: [form('me', 0.15), tired(0.25), learn('overhead', -1)] },
      },
    ],
  },
  {
    id: 'cold', title: 'A cold', theme: 'body', needs: ['winter'], weight: 1.5,
    text: 'Half the club has a cold. You are now in that half. Your nose serves better than you do.',
    choices: [
      {
        label: 'To bed with soup', hint: 'Fresh on match day. No rhythm.',
        result: { line: 'You sleep eleven hours and wake up as a different person. That one has not touched a racket.', effects: [fresher(0.2), form('me', -0.25)] },
      },
      {
        label: 'Sweat it out on court', hint: 'It works for people with good lungs.',
        result: {
          chance: 0.5, lever: 'stamina',
          good: { line: 'It works. Do not tell a doctor.', effects: [form('me', 0.15), learn('stamina', 0.4)] },
          bad: { line: 'It does not work. Now the other half has it too.', effects: [tired(0.25), mood('everybody', -0.06)] },
        },
      },
      {
        label: 'Come and only watch', hint: 'You learn a bit, they catch a bit.',
        result: { line: 'From behind the glass everything looks easy. You take notes and paracetamol.', effects: [learn('anticipation', 0.5), fresher(0.05), mood('everybody', -0.08)] },
      },
    ],
  },
  {
    id: 'cannotSleep', title: '3:14 in the morning', theme: 'body', foe: 'best', needs: ['matchDay'],
    text: 'You are awake and thinking about {foe} from {opponents}. {foe} is probably asleep.',
    choices: [
      {
        label: 'Get up and watch videos', hint: 'You will know {foe} better than your neighbours. You will also be tired.',
        result: { line: 'At five you know every serve {foe} has hit since March.', effects: [know('foe', 0.5), tired(0.14)] },
      },
      {
        label: 'Stay in bed and breathe', hint: 'For people who can stay calm. You are about to find out.',
        result: {
          chance: 0.5, lever: 'composure',
          good: { line: 'In for four, out for four. You wake up on your racket bag, rested.', effects: [learn('composure', 0.6), fresher(0.05)] },
          bad: { line: 'You count 2,114 lobs. None of them were yours.', effects: [tired(0.15)] },
        },
      },
      {
        label: 'Go for a run', hint: 'Good legs later, heavy legs tomorrow.',
        result: { line: 'The baker greets you as if you do this every day. It feels good to be mistaken for that person.', effects: [learn('speed', 0.5), learn('stamina', 0.26), tired(0.16)] },
      },
    ],
  },
  {
    id: 'shoes', title: 'New shoes', theme: 'game',
    text: 'Your old shoes have a hole in the exact shape of Limburg. The shop has a pair so light that it feels like a mistake.',
    choices: [
      {
        label: 'Buy the light ones', hint: 'Quick feet, and blisters until they give in.',
        result: { line: 'You reach balls that you used to wave at. Then you sit down and look at your heel.', effects: [learn('speed', 0.9), form('me', -0.3)] },
      },
      {
        label: 'Buy the heavy, solid ones', hint: 'Not fast. They will outlive you.',
        result: { line: 'They grip like a tractor. You also corner like one.', effects: [learn('stamina', 0.7), learn('glass', 0.4), learn('speed', -0.5)] },
      },
      {
        label: 'Glue the old ones', hint: 'What feels good, feels good.',
        result: { line: 'They hold. The smell of glue gives you a lead at the net.', effects: [form('me', 0.25), tired(0.05)] },
      },
    ],
  },
  {
    id: 'grip', title: 'Worn to the wood', theme: 'game',
    text: 'Your grip is finished. The man in the shop holds up two rolls. "Thick is for hitting. Thin is for feeling. Which one are you?"',
    choices: [
      {
        label: 'Thick', hint: 'More behind the ball, less in the fingers.',
        result: { line: 'You hit one over the fence and apologise to a cyclist.', effects: [learn('smash', 0.9), learn('touch', -0.7)] },
      },
      {
        label: 'Thin', hint: 'More in the fingers, less behind the ball.',
        result: { line: 'You drop one so softly that both opponents clap. One of them ironically.', effects: [learn('touch', 0.9), learn('smash', -0.7)] },
      },
      {
        label: 'The same as before', hint: 'No surprises. Those are nice as well.',
        result: { line: '"Ah," says the man, a little disappointed.', effects: [form('me', 0.2)] },
      },
    ],
  },
  {
    id: 'deadline', title: 'Work, also a thing', theme: 'body', needs: ['matchDay'],
    text: 'There is a deadline at work. Your boss has heard of padel and thinks that it is a kind of boat.',
    choices: [
      {
        label: 'Work late, take Friday off later', hint: 'Heavy now. In two weeks you get it back.',
        result: { line: 'You send the last mail at 23:58. Your racket is where you left it, looking at you.', effects: [tired(0.18)], later: { event: 'fridayOff', weeks: 2 } },
      },
      {
        label: 'Leave at five', hint: 'Your swing is fine. Your conscience has some questions.',
        result: { line: 'You play well, until your phone buzzes at 5-5.', effects: [form('me', 0.25), mood('me', -0.25)] },
      },
      {
        label: 'Take your boss to the club', hint: 'A risk. It could solve it for ever.',
        result: {
          chance: 0.5, lever: 'touch',
          good: { line: 'You feed soft balls for an hour. Your boss is a member now, and very flexible about Fridays.', effects: [club(0.06), mood('me', 0.2), fresher(0.05)] },
          bad: { line: 'You hit your boss with a volley. Not hard, but in the face.', effects: [mood('me', -0.25), tired(0.12)] },
        },
      },
    ],
  },
  {
    id: 'fridayOff', title: 'A free Friday', theme: 'body', step: true,
    text: 'The deadline is behind you and the Friday is yours. The courts are empty until four.',
    choices: [
      {
        label: 'Train on what you do worst', hint: 'Nobody there to see it.',
        result: { line: 'Three hours of {worst}. It is still not pretty, but it is less ugly.', effects: [learn('worst', 1.2), tired(0.12)] },
      },
      {
        label: 'Sauna', hint: 'Your legs forgive you for last month.',
        result: { line: 'You do nothing at ninety degrees. It is remarkable what that does.', effects: [fresher(0.3)] },
      },
    ],
  },
  {
    id: 'socks', title: 'The socks', theme: 'game', needs: ['streak'], weight: 3, rest: 50,
    text: 'You have won three in a row in the same socks. You have not washed them, for scientific reasons.',
    choices: [
      {
        label: 'Science goes on', hint: 'You feel unbeatable. The changing room feels sick.',
        result: { line: 'The bench next to you is free. So are the next two.', effects: [form('me', 0.3), mood('everybody', -0.12)] },
      },
      {
        label: 'Wash them', hint: 'The real test of a cool head.',
        result: {
          chance: 0.55, lever: 'composure',
          good: { line: 'They are clean and you still win your training games. It was you, all along.', effects: [learn('composure', 0.8)] },
          bad: { line: 'You miss the first ball and look down. They look back, very white.', effects: [form('me', -0.35), mood('everybody', 0.06)] },
        },
      },
      {
        label: 'Frame them for the bar', hint: 'The club gets a story. You get cold feet.',
        result: { line: 'They hang between the trophies, behind glass. That was a condition.', effects: [club(0.06), mood('everybody', 0.1), form('me', -0.15)] },
      },
    ],
  },
  {
    id: 'readingUp', title: 'The internet knows why you lose', theme: 'game', mate: 'anyone', needs: ['slump'], weight: 3, rest: 45,
    text: 'After another defeat you read until two about your own swing. Your elbow is wrong, your feet are wrong, and you hold a fork the wrong way.',
    choices: [
      {
        label: 'Change everything', hint: 'Your worst shot improves. The rest falls apart for a while.',
        result: { line: 'You look like somebody who is assembling a cupboard. But the cupboard is getting better.', effects: [learn('worst', 1.7), form('me', -0.45)] },
      },
      {
        label: 'Play with the kids on Wednesday', hint: 'No tactics. Your legs will not like it.',
        result: { line: 'You lose 11-3 to a girl of nine and laugh for the first time in weeks.', effects: [mood('me', 0.35), form('me', 0.25), tired(0.12)] },
      },
      {
        label: 'Ask {mate} for the truth', hint: 'You will get it.',
        result: { line: '"You are scared of the glass, and you talk too much." It helps. It does.', effects: [learn('glass', 0.7), together('mate', 0.06), mood('me', -0.2)] },
      },
    ],
  },
  {
    id: 'oats', title: 'Oat-based', theme: 'body',
    text: 'Somebody at the club lost six kilos and now talks about it. You look at your bitterbal. The bitterbal looks at you.',
    choices: [
      {
        label: 'Six weeks without', hint: 'Lighter on your feet, heavier in your mood.',
        result: {
          line: 'You order a tomato juice. The barman asks if everything is all right at home.', effects: [mood('me', -0.1)],
          lasting: { weeks: 6, effects: [learn('speed', 0.23), mood('me', -0.06)], end: 'Six weeks are over. You are faster, and tonight you are having a dozen.' },
        },
      },
      {
        label: 'Order a round for the table', hint: 'The team loves you. The scales do not.',
        result: { line: 'Mustard on the left, friends on the right. You will run it off. Somewhere.', effects: [mood('everybody', 0.12), mood('me', 0.15), learn('speed', -0.5)] },
      },
    ],
  },
  {
    id: 'raffle', title: 'First prize', theme: 'club', mate: 'weakest',
    text: 'You bought one ticket for the club raffle, out of politeness, and won. You may choose. The man with the drum is waiting.',
    choices: [
      {
        label: 'An hour with a former pro', hint: 'Bandeja, víbora, and arms like spaghetti.',
        result: { line: 'She says forty words in an hour, and thirty-nine are "again".', effects: [learn('overhead', 1.1), tired(0.12)] },
      },
      {
        label: 'A massage', hint: 'You will float to the next match.',
        result: { line: 'You fall asleep and are woken up by the bill for the parking.', effects: [fresher(0.32)] },
      },
      {
        label: 'Give it to {mate}', hint: 'Nothing for you. The whole club sees it.',
        result: { line: '{mate} comes back with a new volley and tells everybody who will listen, and some who will not.', effects: [learn('net', 3, 'mate'), mood('mate', 0.3), club(0.05)] },
      },
    ],
  },
  {
    id: 'supermarket', title: 'The wall behind the supermarket', theme: 'game',
    text: 'It is long, flat, free and lit until ten. The wall has never missed a ball. Between the trolleys nobody knows you.',
    choices: [
      {
        label: 'Work on your best shot', hint: 'A weapon gets sharper.',
        result: { line: 'Two hundred times the same ball. A boy with a frozen pizza says "respect".', effects: [learn('best', 0.7), tired(0.08)] },
      },
      {
        label: 'Work on your worst shot', hint: 'Ugly, useful, and heavy going.',
        result: { line: 'The wall is patient. The manager is less so.', effects: [learn('worst', 1), tired(0.12)] },
      },
      {
        label: 'Buy the pizza', hint: 'An evening off is also a plan.',
        result: { line: 'Four cheeses, zero backhands.', effects: [fresher(0.14), mood('me', 0.1), form('me', -0.1)] },
      },
    ],
  },
  {
    id: 'coachPlan', title: 'The trainer has a plan', theme: 'game', weight: 1.3,
    text: 'The trainer is known for {coach}, and thinks that you should build your game around it. "Forget the rest for a while."',
    choices: [
      {
        label: 'Follow the plan', hint: 'A big step in one thing. Everything else gets rusty.',
        result: { line: 'You do nothing else for a week. You dream about it. In one of the dreams it works.', effects: [learn('coach', 1.6), form('me', -0.3)] },
      },
      {
        label: 'Take half of the plan', hint: 'Half the gain, none of the rust.',
        result: { line: 'The trainer sighs with one half of the face.', effects: [learn('coach', 0.7), tired(0.05)] },
      },
      {
        label: '"I have a plan of my own"', hint: 'Better at what you are good at. The trainer has feelings too.',
        result: { line: '"Good," says the trainer, and writes something down for a long time.', effects: [learn('best', 0.7), club(-0.05)] },
      },
    ],
  },
  {
    id: 'glasses', title: 'Number seven, or is it one?', theme: 'body', once: true,
    text: 'You have argued about the score three times this month. The optician round the corner is not surprised.',
    choices: [
      {
        label: 'Get sports glasses', hint: 'You will see everything earlier, once you are used to it.',
        result: { line: 'The ball has seams. Nobody ever told you.', effects: [learn('anticipation', 1.1), form('me', -0.35)] },
      },
      {
        label: 'Squint', hint: 'It has worked so far, and it keeps you relaxed.',
        result: { line: 'You trust your feeling. Your feeling says: 30-15. It was 15-30.', effects: [form('me', 0.15), learn('touch', 0.3)] },
      },
    ],
  },
  {
    id: 'crosscourt', title: 'Swim, bike or nap', theme: 'body', needs: ['fresh'],
    text: 'You have energy left this week. That is so rare that you look up what it means.',
    choices: [
      {
        label: 'Swim', hint: 'Lungs for the third set.',
        result: { line: 'A lady of eighty laps you twice, and says hello both times.', effects: [learn('stamina', 0.8), tired(0.12)] },
      },
      {
        label: 'Skip with a rope', hint: 'Quick feet. The neighbours below will hear about it.',
        result: { line: 'You get to 114. The neighbours get to the front door.', effects: [learn('speed', 0.7), tired(0.12), mood('me', -0.06)] },
      },
      {
        label: 'Invite the team to eat', hint: 'Your energy goes to the dishes.',
        result: { line: 'Nine people, one oven. Nobody goes home before the lasagne does.', effects: [mood('everybody', 0.14), club(0.04), tired(0.08)] },
      },
    ],
  },
];
