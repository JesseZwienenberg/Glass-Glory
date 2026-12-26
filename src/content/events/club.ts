/** Events about the club: sponsors, committees, and things that need sweeping. */
import type { EventSpec } from '../../story/types.ts';
import { club, fact, form, fresher, learn, mood, tired, together, vouchers } from '../effects.ts';

export const CLUB_EVENTS: readonly EventSpec[] = [
  {
    id: 'sponsor', title: 'De Gouden Frituur', theme: 'club', weight: 1.6, rest: 120, needs: [{ fact: 'sponsor', is: 0 }],
    text: 'The owner of the snack bar wants his name on your shirt. "I pay for extra court time. You come and fry with me on Thursdays."',
    choices: [
      {
        label: 'Sign, and learn to fry', hint: 'Eight weeks of extra practice, and eight heavy Thursdays.',
        result: {
          line: 'You sign on a napkin. It is legally binding and slightly transparent.', effects: [fact('sponsor', 1), mood('everybody', 0.06)],
          lasting: { weeks: 8, effects: [learn('coach', 0.29), tired(0.045)], end: 'The deal with De Gouden Frituur has ended. Your shirts still smell of it.' },
          later: { event: 'sponsorNight', weeks: 4 },
        },
      },
      {
        label: 'Only the logo, no Thursdays', hint: 'A bit of money for the team, and a remark about people who are too good for a fryer.',
        result: { line: 'It pays for new balls. The logo is a chip with a face.', effects: [mood('everybody', 0.1), club(-0.03)] },
      },
      {
        label: 'Decline: the shirt stays clean', hint: 'The old members will love it. The team would have loved the chips.',
        result: { line: 'The oldest member shakes your hand and does not let go for a while.', effects: [club(0.07), mood('everybody', -0.08)] },
      },
    ],
  },
  {
    id: 'sponsorNight', title: 'The grand reopening', theme: 'club', step: true, mate: 'anyone',
    text: 'De Gouden Frituur has a new counter, and the contract says that somebody from the team cuts the ribbon. It is the night before you play.',
    choices: [
      {
        label: 'Go yourself', hint: 'He will not forget it, and neither will your stomach.',
        result: { line: 'You cut the ribbon, shake 60 hands and eat what you are given. He gives you a private hour with a trainer.', effects: [tired(0.16), learn('coach', 0.8)] },
      },
      {
        label: 'Send {mate}', hint: '{mate} may like that more than you do.',
        result: {
          chance: 0.6, lever: 'mood',
          good: { line: '{mate} is in the local paper, holding a croquette like a trophy.', effects: [mood('mate', 0.3), club(0.02)] },
          bad: { line: '{mate} cut the wrong ribbon. It was holding something up.', effects: [mood('mate', -0.2), club(-0.04)] },
        },
      },
      {
        label: 'Stay at home', hint: 'Fresh for the match. A man alone with a big pair of scissors.',
        result: { line: 'He says that it does not matter. He says it four times.', effects: [fresher(0.08), mood('everybody', -0.12), club(-0.03)] },
      },
    ],
  },
  {
    id: 'demoDay', title: 'The man with the van', theme: 'club', rest: 90,
    text: 'A man with forty rackets in a van has parked in front of the entrance. He needs somebody who hits the ball while he does the talking.',
    choices: [
      {
        label: 'Hit the ball for him', hint: 'An afternoon of smashing on command. He pays in vouchers.',
        result: { line: 'You smash for three hours. Forty people now own a racket that is too good for them.', effects: [vouchers(8), tired(0.16)] },
      },
      {
        label: 'Ask for something for the whole team', hint: 'A little for you, a little for everybody.',
        result: { line: '"For the whole team," he repeats, and looks in his van for the smallest box.', effects: [vouchers(3), mood('everybody', 0.08)] },
      },
      {
        label: 'Tell people to take a lesson first', hint: 'The trainer will hear about it. So will the man.',
        result: { line: 'He sells two headbands. Your trainer buys you a coffee and explains your grip.', effects: [learn('coach', 0.5), club(0.03)] },
      },
    ],
  },
  {
    id: 'committee', title: 'Any volunteers?', theme: 'club',
    text: 'The chairman asks who wants to join the committee. Everybody looks at the floor. You were half a second too slow.',
    choices: [
      {
        label: '"All right, then"', hint: 'Six weeks of meetings. The club will never forget you.',
        result: {
          line: 'There is an agenda. The first item is the previous agenda.', effects: [club(0.03)],
          lasting: { weeks: 6, effects: [club(0.018), tired(0.035)], end: 'Your time on the committee is over. The coffee machine works now. That was you.' },
        },
      },
      {
        label: 'Offer one day of odd jobs', hint: 'One tiring day and it is done.',
        result: { line: 'You paint a fence. Then you paint the part that you sat on.', effects: [club(0.05), tired(0.13)] },
      },
      {
        label: 'Study your shoelace', hint: 'It works. People see it work.',
        result: { line: 'Somebody else sighs and raises a hand. You have a very well-tied shoe.', effects: [club(-0.05), form('me', 0.15)] },
      },
    ],
  },
  {
    id: 'algae', title: 'Court 2 is green', theme: 'club', needs: ['outdoor', 'home'], weight: 1.3,
    text: 'There is so much moss on court 2 that something has built a nest in it. You play there this week.',
    choices: [
      {
        label: 'Scrub it yourself', hint: 'A clean court and a broken back.',
        result: { line: 'By nine it is blue again. You are green.', effects: [club(0.07), tired(0.16), mood('everybody', 0.06)] },
      },
      {
        label: 'Call everybody together', hint: 'It depends on how much they like you here.',
        result: {
          chance: 0.6, lever: 'bond',
          good: { line: 'Eleven people, six brooms, one radio. It turns into a good evening.', effects: [club(0.06), mood('everybody', 0.14)] },
          bad: { line: 'Eleven people say yes. You are there with your broom, and a dog.', effects: [mood('me', -0.15), tired(0.12), club(0.03)] },
        },
      },
      {
        label: 'Practise on it', hint: 'Nobody else will know how it bounces. You may fall.',
        result: { line: 'You know every slippery spot now. You found two of them with your knee.', effects: [learn('glass', 0.8), learn('anticipation', 0.3), form('me', -0.2)] },
      },
    ],
  },
  {
    id: 'kids', title: 'Wednesday afternoon', theme: 'club',
    text: 'The youth trainer is ill, and there are fourteen children with rackets behind the door. You can hear them through it.',
    choices: [
      {
        label: 'Open the door', hint: 'Good for your hands, your patience and the club. Not for your energy.',
        result: { line: 'You learn that a drop shot works better when you make a noise with it.', effects: [learn('touch', 0.6), learn('composure', 0.4), club(0.04), tired(0.16)] },
      },
      {
        label: 'Two courts, one tournament, you as umpire', hint: 'Less work. Fourteen children who all know the rules better.',
        result: { line: 'You are overruled eleven times. By the end you see things that nobody else sees.', effects: [learn('anticipation', 0.5), club(0.03), tired(0.07)] },
      },
      {
        label: 'Turn round quietly', hint: 'You save your legs. One of them has seen you.',
        result: { line: '"That is the one who walked away," says a small voice, every Wednesday from now on.', effects: [fresher(0.1), club(-0.05)] },
      },
    ],
  },
  {
    id: 'mascot', title: 'It is a dog', theme: 'club', once: true, mate: 'anyone',
    text: 'A dog has been stealing your balls for two weeks. It is fast, it reads the game well, and nobody knows whose it is.',
    choices: [
      {
        label: 'It is ours now', hint: 'The team is delighted. Somebody has to walk it.',
        result: {
          line: 'It is called Por Tres, because the ball never comes back.', effects: [mood('everybody', 0.18)],
          lasting: { weeks: 5, effects: [tired(0.03), learn('speed', 0.13)], end: 'Por Tres has a home, with the lady from the bar. You still get up at six.' },
        },
      },
      {
        label: 'Chase it', hint: 'Best sprint training in the country.',
        result: { line: 'You get two balls back, and one that was never yours.', effects: [learn('speed', 0.7), tired(0.12)] },
      },
      {
        label: 'Find the owner', hint: 'The right thing to do. Not the popular one.',
        result: { line: 'It belongs to the chairman. He is very grateful. {mate} is not.', effects: [club(0.07), mood('everybody', -0.08), mood('mate', -0.15)] },
      },
    ],
  },
  {
    id: 'reporter', title: 'A quote for the paper', theme: 'club', foe: 'best', needs: ['matchDay'], weight: 1.2,
    text: 'The local paper calls about the match with {opponents}. "Something with a bit of fire, please. The page is half empty."',
    choices: [
      {
        label: '"We are going to win"', hint: 'If you do, the town loves you. {foe} reads the paper too.',
        result: {
          line: 'It is in the headline, with a photo in which you are chewing.', effects: [form('foe', 0.3), mood('everybody', 0.05)],
          promise: {
            check: 'day', reminder: 'You told the paper that the team is going to win.',
            kept: { line: 'The paper calls you a prophet. The cutting is up in the bar before noon.', effects: [club(0.07), mood('everybody', 0.2)] },
            broken: { line: '{opponents} have framed the article. They sent you a copy.', effects: [club(-0.04), mood('me', -0.3)] },
          },
        },
      },
      {
        label: 'Talk about the club, not the match', hint: 'Friendly. Nobody will cut it out.',
        result: { line: 'Page 14, under the lost cat. But everybody at the club has read it.', effects: [club(0.05), tired(0.04)] },
      },
      {
        label: 'Do not pick up', hint: 'Head on the match. The paper calls somebody else.',
        result: { line: 'They call the chairman, who talks about parking for eleven minutes.', effects: [form('me', 0.2), club(-0.03)] },
      },
    ],
  },
  {
    id: 'song', title: 'New people sing', theme: 'club', needs: ['newHere'], weight: 4, mate: 'anyone',
    text: 'It is a tradition here: who is new, sings. On the bar. {mate} is already moving the glasses.',
    choices: [
      {
        label: 'Sing, all verses', hint: 'It can only go very well or very badly.',
        result: {
          chance: 0.55, lever: 'composure',
          good: { line: 'They sing along from the second verse. You belong here now.', effects: [mood('everybody', 0.2), club(0.08)] },
          bad: { line: 'You forgot the words, then the tune, then where the edge of the bar was.', effects: [mood('everybody', 0.1), mood('me', -0.3), tired(0.05)] },
        },
      },
      {
        label: 'Buy the whole bar a drink instead', hint: 'Safe, late and expensive.',
        result: { line: 'Nobody has ever asked for the song again so politely.', effects: [mood('everybody', 0.1), tired(0.12)] },
      },
      {
        label: '"I came here to play"', hint: 'You keep your focus. They keep their opinion.',
        result: { line: 'The glasses go back. It is quiet enough to hear them.', effects: [form('me', 0.25), mood('everybody', -0.12), club(-0.03)] },
      },
    ],
  },
  {
    id: 'roof', title: 'A drop on the baseline', theme: 'club', needs: ['indoor', 'home'],
    text: 'The roof leaks, exactly where you like to stand. The repair costs as much as the new coffee machine. The members have to choose, and they look at you.',
    choices: [
      {
        label: 'The roof', hint: 'Better for padel. Worse for everything before eleven o’clock.',
        result: { line: 'It is dry. The coffee tastes of roof.', effects: [club(0.05), form('me', 0.15), mood('everybody', -0.12)] },
      },
      {
        label: 'The coffee machine', hint: 'Ask anybody. Then learn to step round the bucket.',
        result: { line: 'You learn to play round a bucket. It turns out to be good practice for bodies.', effects: [mood('everybody', 0.16), learn('anticipation', 0.4), club(-0.03)] },
      },
      {
        label: 'Repair the roof yourself', hint: 'Both. And a ladder.',
        result: {
          chance: 0.55, lever: 'speed',
          good: { line: 'It holds. They name the ladder after you.', effects: [club(0.1), mood('everybody', 0.1), tired(0.14)] },
          bad: { line: 'You came down faster than you went up. Nothing broken, except the bucket.', effects: [club(0.05), tired(0.2), form('me', -0.3)] },
        },
      },
    ],
  },
  {
    id: 'coachRaise', title: 'The trainer looks tired', theme: 'club', mate: 'anyone',
    text: 'The trainer works six evenings a week and has started to yawn during your forehand. "One evening free would help," you hear.',
    choices: [
      {
        label: 'Take over an evening', hint: 'Teaching is learning. It is also work.',
        result: {
          line: 'You explain the bandeja to ten people. Halfway you understand it yourself.', effects: [learn('overhead', 0.4)],
          lasting: { weeks: 4, effects: [learn('composure', 0.23), club(0.012), tired(0.04)], end: 'The trainer is back on Tuesdays, with a tan and new ideas.' },
        },
      },
      {
        label: 'Ask {mate} to do it', hint: '{mate} gets better at it. You get a favour to return.',
        result: { line: '{mate} turns out to be strict. There is a whistle now.', effects: [learn('composure', 2, 'mate'), together('mate', -0.05), club(0.03)] },
      },
      {
        label: 'Bring strong coffee', hint: 'You need that trainer awake, on your evenings.',
        result: { line: 'You get the best training of the month. Then the trainer falls asleep in the ball cart.', effects: [learn('coach', 0.8), club(-0.04)] },
      },
    ],
  },
  {
    id: 'quiz', title: 'The pub quiz', theme: 'club', needs: ['settled'],
    text: 'Your team is one point behind in the club quiz. Last question: how high is the net in the middle? You know this. You are the only one, and you have promised to be home by ten.',
    choices: [
      {
        label: 'Stay and answer', hint: 'Eternal glory, on a weeknight.',
        result: { line: 'Eighty-eight centimetres. They carry you round the bar. It is half past one.', effects: [mood('everybody', 0.18), club(0.04), tired(0.14)] },
      },
      {
        label: 'Write it on a beer mat and go', hint: 'Good for sleep. Your handwriting is a risk.',
        result: {
          chance: 0.6, lever: 'composure',
          good: { line: 'They could read it. You win in your sleep.', effects: [mood('everybody', 0.14), fresher(0.05)] },
          bad: { line: 'They read it as 38. There is a photo of the scoreboard on your locker.', effects: [mood('everybody', -0.08), fresher(0.05)] },
        },
      },
    ],
  },
];
