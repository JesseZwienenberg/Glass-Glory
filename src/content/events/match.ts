/** Events around a match day: neighbours, old friends, the table, and the weather. */
import type { EventSpec } from '../../story/types.ts';
import { club, form, fresher, know, learn, mood, offer, tired, together } from '../effects.ts';

export const MATCH_EVENTS: readonly EventSpec[] = [
  {
    id: 'derby', title: 'The neighbours have a banner', theme: 'match', foe: 'best', needs: ['matchDay', 'derby'], weight: 4, rest: 45,
    text: 'This week it is {opponents}, from across the ditch. They have hung up a banner: "Welcome to the second-best club in the village."',
    choices: [
      {
        label: 'Hang up a bigger one', hint: 'Your team wakes up. So does theirs.',
        result: { line: 'Yours is nine metres long and has one spelling mistake. {foe} has noticed both.', effects: [mood('everybody', 0.2), form('foe', 0.35), tired(0.06)] },
      },
      {
        label: 'Bet: the losers sweep all the courts', hint: 'For the winners of the day. Both clubs will come and watch.',
        result: {
          line: 'The two chairmen shake hands and squeeze.', effects: [mood('everybody', 0.05)],
          promise: {
            check: 'day', reminder: 'Losers of the derby sweep all the courts.',
            kept: { line: '{foe} sweeps court 1 in full kit, while your whole club watches with a drink.', effects: [mood('everybody', 0.2), club(0.07)] },
            broken: { line: 'You sweep their courts. They have six. You thought it was four.', effects: [tired(0.15), mood('everybody', -0.1)] },
          },
        },
      },
      {
        label: '"It is just a match"', hint: 'You stay cool. The rest wanted a war.',
        result: { line: 'You sleep well. In the group chat they are drawing battle plans without you.', effects: [learn('composure', 0.5), form('me', 0.15), mood('everybody', -0.08)] },
      },
    ],
  },
  {
    id: 'dinner', title: 'Dinner with another team', theme: 'match', needs: ['race', 'twoUp'], weight: 4, rest: 40,
    text: 'You play for promotion this week. A team from two divisions up invites you to dinner tonight. "Nothing official. The steak is good."',
    choices: [
      {
        label: 'Go to dinner', hint: 'They will make an offer after the season. If somebody sees you, your team will hear it.',
        result: { line: 'The steak was good. The waiter plays in your second team.', effects: [offer(2), mood('everybody', -0.2), form('me', -0.1)] },
      },
      {
        label: '"Call me after the season"', hint: 'Your head stays here. They may still remember you by then.',
        result: {
          chance: 0.5, lever: 'composure',
          good: { line: '"Good answer," they say, and write down your number.', effects: [offer(1), form('me', 0.15)] },
          bad: { line: '"Of course," they say. You can hear them turn the page.', effects: [form('me', 0.15)] },
        },
      },
      {
        label: 'Read the message out to your team', hint: 'No offer. A team that will run for you.',
        result: { line: 'They cheer until the glass shakes. Somebody orders steak.', effects: [mood('everybody', 0.25), club(0.09)] },
      },
    ],
  },
  {
    id: 'crisis', title: 'A meeting about the table', theme: 'match', needs: ['drop'], weight: 4, rest: 40,
    text: 'You read the table from the bottom up now. It is quicker. Somebody has put chairs in a circle, which is never a good sign.',
    choices: [
      {
        label: 'Speak first', hint: 'Good words can turn a season. Shaky words as well.',
        result: {
          chance: 0.55, lever: 'composure',
          good: { line: 'You only say six sentences. After the last one somebody puts the chairs back.', effects: [mood('everybody', 0.3), form('everybody', 0.2)] },
          bad: { line: 'You start with "without naming names". It goes downhill from there.', effects: [mood('everybody', -0.15)] },
        },
      },
      {
        label: 'Extra training, tonight', hint: 'Everybody sharper, everybody tired. You most of all.',
        result: { line: 'It rains, it is late, and nobody goes home. That is something.', effects: [form('everybody', 0.25), form('me', 0.2), tired(0.2)] },
      },
      {
        label: 'Cancel it and go bowling', hint: 'It clears the heads. It does not fix a backhand.',
        result: { line: 'It turns out that you can also miss a lane.', effects: [mood('everybody', 0.2), club(0.03), form('me', -0.15)] },
      },
    ],
  },
  {
    id: 'thirdSet', title: 'That one ball', theme: 'match', needs: ['closeLast'], foe: 'anyone', weight: 1.6, rest: 60,
    text: 'People still talk about that one ball in the tiebreak. You know exactly whether it was in. You are the only one who does.',
    choices: [
      {
        label: 'Tell the truth', hint: 'You will sleep well. Your team would rather you slept badly.',
        result: { line: 'You say it at the bar. It is quiet, and then somebody pays for your drink.', effects: [learn('composure', 0.7), club(0.03), mood('everybody', -0.12)] },
      },
      {
        label: '"I had the sun in my eyes"', hint: 'The team laughs. It was indoors, or at night, or both.',
        result: { line: 'It becomes a saying at the club. You smile each time, a little less.', effects: [mood('everybody', 0.12), mood('me', -0.15)] },
      },
      {
        label: 'Go and train that exact ball', hint: 'Next time you will not need to know.',
        result: { line: 'Fifty times, same ball, same corner. Forty-one in.', effects: [learn('glass', 0.5), learn('serve', 0.5), tired(0.12)] },
      },
    ],
  },
  {
    id: 'oldMug', title: 'They kept your mug', theme: 'match', needs: ['matchDay', 'oldClub'], foe: 'best', weight: 5, rest: 40,
    text: 'This week you play your old team. They send a photo of your mug, still on its hook. Nobody has washed it.',
    choices: [
      {
        label: 'Go and have a coffee there', hint: 'You will see how they play now. And you will feel it.',
        result: { line: 'Same stool, same stories. You almost go into the wrong changing room.', effects: [know('foe', 0.5), mood('me', 0.2), form('me', -0.2)] },
      },
      {
        label: 'Ask them to bring it, after you win', hint: 'Win your own match and the mug comes home.',
        result: {
          line: '"Come and get it," says {foe}. With a smile, but still.', effects: [form('foe', 0.15)],
          promise: {
            check: 'win', reminder: 'Your old mug is at stake in your own match.',
            kept: { line: 'The mug hangs in your new club, on a hook of its own.', effects: [mood('me', 0.3), club(0.07)] },
            broken: { line: 'They drink from it, in turns, while you pack your bag.', effects: [mood('me', -0.3)] },
          },
        },
      },
      {
        label: 'Leave it there', hint: 'You play here now.',
        result: { line: 'You buy a new mug. It says "Best Dad". It was the only one left.', effects: [form('me', 0.2), club(0.03), mood('me', -0.1)] },
      },
    ],
  },
  {
    id: 'notebook', title: 'Found on a bench', theme: 'match', foe: 'best', needs: ['matchDay'],
    text: 'There is a notebook on the bench, from {opponents}. "Tactics," says the cover. "Private," says a smaller sticker.',
    choices: [
      {
        label: 'Read it', hint: 'You will know everything. Also about yourself.',
        result: { line: 'Page three is about {foe}. Page four is about you, and it is one word.', effects: [know('foe', 0.7), learn('composure', -0.8)] },
      },
      {
        label: 'Hand it in, unread', hint: 'You know nothing, and you know that you are a good person.',
        result: { line: '{foe} looks at the notebook, then at you, and is thrown by it for days.', effects: [form('foe', -0.3), club(0.03), mood('everybody', -0.05)] },
      },
      {
        label: 'Add a page and hand it in', hint: 'It works if you can keep a straight face.',
        result: {
          chance: 0.5, lever: 'composure',
          good: { line: 'They lob your best smasher all evening. It was on page five.', effects: [form('foe', -0.6), mood('everybody', 0.12)] },
          bad: { line: '"Nice handwriting," says {foe}, and compares it with your scorecard.', effects: [form('foe', 0.25), mood('me', -0.2)] },
        },
      },
    ],
  },
  {
    id: 'windTraining', title: 'The ball goes home by itself', theme: 'match', needs: ['matchDay', 'windy'], weight: 2.5, rest: 30, mate: 'anyone',
    text: 'It is going to blow this week. On the outside court a lob has just landed on its own side. {mate} is holding on to a lamp post.',
    choices: [
      {
        label: 'Go out and practise in it', hint: 'Cold, silly, and nobody else does it.',
        result: { line: 'After an hour you can feel the wind turn. After two you cannot feel your ears.', effects: [learn('ground', 0.7), learn('lob', 0.3), tired(0.14)] },
      },
      {
        label: 'Take {mate} out with you', hint: 'You learn half of it, and how to shout.',
        result: { line: '"YOURS!" "WHAT?" "YOURS!" By nine o’clock it works.', effects: [together('mate', 0.12), learn('ground', 0.3), tired(0.12), mood('mate', -0.06)] },
      },
      {
        label: 'Train inside, in a T-shirt', hint: 'Good rhythm. A surprise on match day.',
        result: { line: 'You hit it beautifully, in a hall, without a breath of wind.', effects: [form('me', 0.25), learn('lob', -0.4)] },
      },
    ],
  },
  {
    id: 'heat', title: '{degrees} in the shade', theme: 'match', needs: ['matchDay', 'hot'], weight: 2.5, rest: 30,
    text: 'The turf is too hot to touch. The balls jump like popcorn. The bar has run out of ice, and of patience.',
    choices: [
      {
        label: 'Train at noon to get used to it', hint: 'Tough now, tougher later.',
        result: { line: 'You leave a puddle on the baseline, in the shape of a person.', effects: [learn('stamina', 1), tired(0.2)] },
      },
      {
        label: 'Train at six in the morning', hint: 'Fresh and lively. You will see less of your evenings.',
        result: { line: 'Just you, a heron, and balls that fly. You smash one into the car park and nobody is awake.', effects: [learn('smash', 0.6), tired(0.05), mood('me', -0.08)] },
      },
      {
        label: 'Ice cream for the whole team', hint: 'Popular. Not a training.',
        result: { line: 'Seven cones and no plan. It is the best team talk of the year.', effects: [mood('everybody', 0.16), fresher(0.08), form('me', -0.1)] },
      },
    ],
  },
  {
    id: 'frozen', title: 'The lock is frozen', theme: 'match', needs: ['frost', 'home'], weight: 8, rest: 40,
    text: 'The gate to the courts is frozen shut. Behind it lies a perfect white court that nobody has walked on.',
    choices: [
      {
        label: 'Hot water and an hour of shovelling', hint: 'You can train. You already have.',
        result: { line: 'The balls stay as low as a dachshund. You learn to bend.', effects: [learn('ground', 0.7), learn('stamina', 0.3), tired(0.16)] },
      },
      {
        label: 'Talk tactics in the canteen', hint: 'Warm, wise, and no rhythm at all.',
        result: { line: 'Salt cellars against pepper pots. The salt wins 6-4.', effects: [learn('anticipation', 0.6), mood('everybody', 0.06), form('me', -0.2)] },
      },
      {
        label: 'Snowball fight', hint: 'It is not nothing. Overhead, with feeling.',
        result: { line: 'Best overheads of the year, and somebody lost a glove.', effects: [mood('everybody', 0.14), learn('overhead', 0.3), tired(0.08)] },
      },
    ],
  },
  {
    id: 'coldBalls', title: 'Balls that think about it', theme: 'match', needs: ['matchDay', 'cold', 'outdoor'], weight: 2.5, rest: 40,
    text: 'It is going to be {degrees} degrees, and the balls have stopped bouncing. They land, and then they think about it.',
    choices: [
      {
        label: 'Keep a can under your jumper', hint: 'You will have the only warm balls on court. You will also be hugging a can all day.',
        result: { line: 'For three games yours are the only balls that come up. You look as if you had a large lunch.', effects: [form('me', 0.25), tired(0.07)] },
      },
      {
        label: 'Train on low balls', hint: 'Bend, bend, and bend again.',
        result: { line: 'You find muscles that nobody had told you about.', effects: [learn('ground', 0.8), tired(0.14)] },
      },
      {
        label: 'Pea soup for everybody', hint: 'Warm people play for each other. Nobody gets quicker from it.',
        result: { line: 'The spoon stands up by itself, and after two bowls so does the team.', effects: [mood('everybody', 0.16), club(0.03), form('me', -0.12)] },
      },
    ],
  },
  {
    id: 'campsite', title: 'A tent for eight', theme: 'match', needs: ['tournament'], weight: 1.8, rest: 40,
    text: 'The tournament is far away. The team has found a campsite next to the courts. There is also a hotel, with walls.',
    choices: [
      {
        label: 'The tent', hint: 'You will never be closer. Also literally.',
        result: { line: 'Four people snore, in turns, like a rally. Nobody makes a mistake.', effects: [mood('everybody', 0.22), club(0.05), tired(0.16)] },
      },
      {
        label: 'The hotel', hint: 'A bed. And a remark at breakfast.',
        result: { line: 'You sleep like a stone and find a tent peg in your racket bag.', effects: [fresher(0.15), mood('everybody', -0.12)] },
      },
      {
        label: 'Drive up in the morning', hint: 'Your own bed, and an alarm at five.',
        result: { line: 'Two hours of motorway and one good playlist.', effects: [tired(0.07), form('me', 0.2)] },
      },
    ],
  },
  {
    id: 'finalNight', title: 'One more match day', theme: 'match', needs: ['matchDay', 'lastDay'], weight: 1.6, rest: 60,
    text: 'The last match day of the competition. The chairman asks if you want to say something to the team, or shall he?',
    choices: [
      {
        label: 'Say something', hint: 'If you find the words, they will run through walls. Glass ones.',
        result: {
          chance: 0.6, lever: 'composure',
          good: { line: 'You keep it short. People stand up before you have finished.', effects: [mood('everybody', 0.22), form('everybody', 0.12)] },
          bad: { line: 'You thank everybody by name and forget one.', effects: [mood('everybody', -0.08), club(0.02)] },
        },
      },
      {
        label: 'Let the chairman do it', hint: 'Forty minutes. He is proud that you asked him.',
        result: { line: 'He begins in 1987. By 2004 half of the team is stretching.', effects: [club(0.06), tired(0.05)] },
      },
      {
        label: 'Say nothing, and train', hint: 'Talk is talk. Your serve could use an hour.',
        result: { line: 'A bucket of balls, and quiet. The others watch, and go and get a bucket as well.', effects: [learn('serve', 0.7), tired(0.1), form('everybody', 0.08)] },
      },
    ],
  },
  {
    id: 'favourites', title: 'Everybody says you will win', theme: 'match', needs: ['matchDay', 'race', 'wonLast'], weight: 2, rest: 50,
    text: 'The barman has already put a bottle in the fridge. The table looks good, the team feels good, and nobody has trained since Tuesday.',
    choices: [
      {
        label: 'Take the bottle out again', hint: 'Sharp, and a little less fun.',
        result: { line: 'You put it back in the cellar yourself. People go and get their shoes.', effects: [form('everybody', 0.2), mood('everybody', -0.1)] },
      },
      {
        label: 'Leave it there, and say so', hint: 'Win the day and it was confidence. Lose it and it was a bottle.',
        result: {
          line: 'You put a second one next to it.', effects: [mood('everybody', 0.12)],
          promise: {
            check: 'day', reminder: 'There are two bottles in the fridge for a win.',
            kept: { line: 'The bottles last six minutes.', effects: [mood('everybody', 0.18), club(0.05)] },
            broken: { line: 'Nobody touches the bottles. They are still there in spring.', effects: [mood('everybody', -0.2), form('everybody', -0.1)] },
          },
        },
      },
    ],
  },
  {
    id: 'umpire', title: 'Somebody has to do it', theme: 'match', needs: [],
    text: 'A match of the first team needs an umpire tonight. High chair, whistle, and four people who disagree with you.',
    choices: [
      {
        label: 'Take the chair', hint: 'You see good padel from above, and you have to stay calm.',
        result: { line: 'From up there you suddenly see how early they move.', effects: [learn('anticipation', 0.6), learn('composure', 0.4), tired(0.1)] },
      },
      {
        label: 'Ask if you may hit with them first', hint: 'A cheeky question.',
        result: {
          chance: 0.5, lever: 'serve',
          good: { line: 'Twenty minutes with people who never miss. Your ears are still ringing.', effects: [learn('net', 0.9), learn('serve', 0.4), tired(0.1)] },
          bad: { line: 'They let you feed the balls. And collect them.', effects: [tired(0.1), club(0.03)] },
        },
      },
      {
        label: 'You have a thing tonight', hint: 'The thing is your sofa.',
        result: { line: 'It was a very good match, everybody says. Everybody.', effects: [fresher(0.12), club(-0.03)] },
      },
    ],
  },
];
