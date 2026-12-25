/**
 * Events with the rivals. Besides names there are {they}, {them} and {their} for the rival, and
 * {won} and {lost} for the matches between you.
 */
import type { EventSpec } from '../../story/types.ts';
import { club, fact, form, fresher, join, know, learn, mood, regard, tired, together } from '../effects.ts';

export const RIVAL_EVENTS: readonly EventSpec[] = [
  // ---- Merel ----
  {
    id: 'merel.first', title: 'Page one', theme: 'rival', rival: 'rival-merel', needs: ['rivalNext'], first: true, once: true,
    text: 'Merel Drost of {opponents} started padel in the same week as you, at the same rating. She has a notebook, and you are on page one.',
    choices: [
      {
        label: 'Start a page about her', hint: 'If you beat her this week, she will respect it. You have to meet her on court first.',
        result: {
          line: '"Two l’s?" you ask. "One," she says, and writes that down.', effects: [form('me', 0.1)],
          promise: {
            check: 'beat', reminder: 'You have a page about Merel to fill: beat her on court.',
            kept: { line: 'Merel shakes your hand, looks at the score and turns to page two.', effects: [regard(0.15), mood('me', 0.2)] },
            broken: { line: '"Thank you," says Merel. "That was very useful." The pen is already moving.', effects: [regard(0.05), mood('me', -0.15)] },
            void: { line: 'You played other people this week. Merel wrote that down too.', effects: [regard(-0.06)] },
          },
        },
      },
      {
        label: '"What does it say?"', hint: 'You learn something about both of you.',
        result: { line: '"Late on the backhand side," she reads. "Asks questions." It is all correct.', effects: [learn('worst', 0.5), know('rival', 0.3), mood('me', -0.12)] },
      },
      {
        label: 'Wish her luck, and mean it', hint: 'A good start with somebody whom you will meet often. She plays better when she is relaxed.',
        result: { line: 'She looks for the trick, does not find it, and smiles.', effects: [regard(0.2), form('rival', 0.2)] },
      },
    ],
  },
  {
    id: 'merel.notebook', title: 'It is lying there, open', theme: 'rival', rival: 'rival-merel', needs: ['metOnce'], weight: 2.5, once: true,
    text: 'Merel has gone to get tea. Her notebook is on the table, open at a page with your name and a drawing of your backhand.',
    choices: [
      {
        label: 'Read it', hint: 'It is the best analysis you will ever get. She counts her pages.',
        result: { line: 'She has drawn it well. It is worse than you thought, and now you can fix it.', effects: [learn('worst', 1.3), regard(-0.25)] },
      },
      {
        label: 'Close it', hint: 'You will never know. She will.',
        result: { line: 'She comes back, sees the closed notebook, and pushes the biscuits towards you.', effects: [regard(0.25), learn('composure', 0.3)] },
      },
      {
        label: 'Correct the drawing', hint: 'It will make her laugh, or it will make her a better player.',
        result: { line: '"The elbow is higher," you wrote. Next week she serves to the other side.', effects: [regard(0.15), mood('me', 0.15), learn('serve', 1.5, 'rival')] },
      },
    ],
  },
  {
    id: 'merel.score', title: '{won}-{lost}, by her count', theme: 'rival', rival: 'rival-merel', needs: ['metOften', 'rivalNext'], weight: 4, rest: 100,
    text: 'Merel has counted: {won}-{lost} between the two of you. "This week," she says. "You and me, same match. The loser carries the bags all season."',
    choices: [
      {
        label: '"Deal"', hint: 'You have to be in her match, and win it.',
        result: {
          line: 'She holds out the notebook. You sign.', effects: [regard(0.08)],
          promise: {
            check: 'beat', reminder: 'Merel is waiting for you: same match, the loser carries the bags.',
            kept: { line: 'Merel carries your bag to the car. "What is in here?" Six bricks. You had time.', effects: [mood('me', 0.3), form('me', 0.2), regard(0.1)] },
            broken: { line: 'Her bag is heavy. You think there are notebooks in it. All of them.', effects: [tired(0.1), regard(0.15), mood('me', -0.1)] },
            void: { line: '"You played somewhere else," says Merel. "I had cleared a page for it."', effects: [regard(-0.2)] },
          },
        },
      },
      {
        label: '"I do what is best for the team"', hint: 'Your line-up stays free, and she keeps an empty page.',
        result: { line: 'She nods slowly and writes for quite a long time.', effects: [regard(-0.08), club(0.04)] },
      },
    ],
  },

  // ---- Guus ----
  {
    id: 'guus.first', title: 'Sunglasses, indoors', theme: 'rival', rival: 'rival-guus', needs: ['rivalNext'], first: true, once: true,
    text: 'Guus Baltus of {opponents} smashes a ball over the fence in the warm-up, lowers his sunglasses and looks at you. "Could you get that?"',
    choices: [
      {
        label: 'Get it', hint: 'You stay calm. He tells everybody.',
        result: { line: 'You bring it back and thank him for the walk. It confuses him more than you expected.', effects: [learn('composure', 0.6), mood('me', -0.1), regard(-0.05)] },
      },
      {
        label: '"You know the way"', hint: 'He likes people who talk back. And he plays better when he is angry.',
        result: { line: 'He grins, walks off, and comes back with leaves in his hair.', effects: [regard(0.2), form('rival', 0.25)] },
      },
      {
        label: 'Beat him to it: smash one over yourself', hint: 'If it goes over, you will have a friend. If not, a nickname.',
        result: {
          chance: 0.45, lever: 'smash',
          good: { line: 'It lands on the roof of his car. He applauds. Then he hears the alarm.', effects: [regard(0.3), form('me', 0.2)] },
          bad: { line: 'It comes back off the lamp and lands at your feet. He calls you Boomerang now.', effects: [mood('me', -0.2), regard(0.05)] },
        },
      },
    ],
  },
  {
    id: 'guus.trade', title: 'A smash for a secret', theme: 'rival', rival: 'rival-guus', needs: ['metOnce'], weight: 2, once: true,
    text: 'Guus wants to trade. He teaches you his smash, and you tell him how to get a ball off the back glass. "Asking for a friend," he says.',
    choices: [
      {
        label: 'Trade', hint: 'You both leave as better players. You will meet the result.',
        result: { line: 'Yours goes over the fence. His comes off the glass. You both pretend to be bored.', effects: [learn('smash', 1.3), learn('glass', 4, 'rival'), regard(0.25), tired(0.1)] },
      },
      {
        label: 'Take the lesson, teach him nonsense', hint: 'You win twice. Until he tries it.',
        result: { line: '"Turn round twice, then hit." He does it in a match. There is a video.', effects: [learn('smash', 1), form('rival', -0.4), regard(-0.35), tired(0.08)] },
      },
      {
        label: 'No trade', hint: 'Both of you keep what you have.',
        result: { line: '"My friend will be sad," says Guus.', effects: [regard(-0.05), learn('composure', 0.3)] },
      },
    ],
  },
  {
    id: 'guus.off', title: 'He has taken them off', theme: 'rival', rival: 'rival-guus', needs: ['metTwice', 'leads'], weight: 3, once: true,
    text: 'Guus sits outside without his sunglasses. His eyes are smaller than you thought. "I cannot beat you any more," he says. "What am I doing wrong?"',
    choices: [
      {
        label: 'Tell him: everybody lobs you', hint: 'Fair. He will do something about it, and it will hurt you.',
        result: { line: 'He is quiet for a whole minute. The bar staff come out to look.', effects: [regard(0.4), learn('overhead', 3, 'rival'), learn('composure', 2, 'rival')] },
      },
      {
        label: '"Come and train with me"', hint: 'You will both get better, and it takes energy.',
        result: { line: 'He is there on time. He has brought a spare pair of sunglasses. For you.', effects: [regard(0.3), learn('smash', 0.7), learn('glass', 0.4), tired(0.15)] },
      },
      {
        label: '"Nothing, you are unlucky"', hint: 'Kind, untrue, and good for your next result.',
        result: { line: '"That is what I thought," says Guus, and puts them back on.', effects: [regard(0.02), form('rival', -0.2), form('me', 0.15)] },
      },
    ],
  },

  // ---- Truus ----
  {
    id: 'truus.first', title: '{age}', theme: 'rival', rival: 'rival-truus', needs: ['rivalNext'], first: true, once: true,
    text: 'Truus Akkerman of {opponents} is {age}, has a new hip, and has never run for a ball. "No, dear," she says. "That is what you are for."',
    choices: [
      {
        label: 'Ask her about the lob', hint: 'She will tell you. While you talk she looks at your feet.',
        result: { line: '"High," she says. That was the lesson. But she shows it forty times.', effects: [learn('lob', 1), form('rival', 0.25), regard(0.1)] },
      },
      {
        label: '"This week you will have to run"', hint: 'Meet her on court and win, and she will remember you. Others have tried.',
        result: {
          line: '"That would be nice," says Truus. "The doctor would be so pleased."', effects: [form('me', 0.1)],
          promise: {
            check: 'beat', reminder: 'You told Truus that she would have to run.',
            kept: { line: 'She ran. Three steps, in the second set. The whole club stood up.', effects: [regard(0.25), mood('me', 0.3), club(0.03)] },
            broken: { line: 'You ran eleven kilometres. Truus walked to the bar and back.', effects: [tired(0.12), learn('stamina', 0.5), regard(0.05)] },
            void: { line: '"I kept a place free for you, dear," says Truus. "Next time, perhaps."', effects: [regard(-0.05)] },
          },
        },
      },
      {
        label: 'Carry her bag to the court', hint: 'Polite. She does not play any softer for it.',
        result: { line: 'There is a thermos, a cushion and a trophy in it. The trophy is from last week.', effects: [regard(0.22), tired(0.03)] },
      },
    ],
  },
  {
    id: 'truus.cards', title: 'Cards on Thursday', theme: 'rival', rival: 'rival-truus', needs: ['metOnce', { level: [8, 6] }], weight: 2, once: true,
    text: 'Truus invites you to play cards on Thursday. "It is the same game, dear. You wait until the other one cannot."',
    choices: [
      {
        label: 'Go and play cards', hint: 'No training that evening. Or was it one?',
        result: { line: 'You lose everything, including your scarf. On Friday you suddenly wait for a ball, and it comes.', effects: [learn('anticipation', 0.8), learn('composure', 0.8), regard(0.2), form('me', -0.2)] },
      },
      {
        label: 'Ask her to come and play padel instead', hint: 'A real lesson. Bring something to drink.',
        result: { line: 'She stands still for an hour. You do not.', effects: [learn('lob', 0.8), learn('stamina', 0.4), regard(0.1), tired(0.16)] },
      },
      {
        label: '"Thursday is my training night"', hint: 'Sensible. She will not ask twice.',
        result: { line: '"Of course, dear. All that hitting." You train well, and think of cards.', effects: [form('me', 0.25), regard(-0.15)] },
      },
    ],
  },
  {
    id: 'truus.last', title: 'The other hip', theme: 'rival', rival: 'rival-truus', needs: ['stopped', 'metOnce'], first: true, once: true,
    text: 'Truus has stopped. "The other hip, dear. I am not going to get a third." She wants to give away one thing, and she has chosen you.',
    choices: [
      {
        label: 'Her lob', hint: 'Thirty years of practice, with a bit of snow on it.',
        result: { line: '"Wait," she says. "Longer. Now." It goes up, and for a moment nobody at the club says anything.', effects: [learn('lob', 2)] },
      },
      {
        label: 'Her patience', hint: 'You could use it at 9-9.',
        result: { line: 'She makes you wait for an hour before she starts. That was the lesson.', effects: [learn('composure', 2)] },
      },
      {
        label: 'Her Saturdays', hint: 'She comes and sits on your bench. With cake, and with remarks.',
        result: {
          line: 'She brings her own cushion. By the second match your whole team is asking her for advice.', effects: [mood('everybody', 0.25), club(0.08)],
          lasting: { weeks: 10, effects: [mood('everybody', 0.03), learn('anticipation', 0.1)], end: 'Truus has moved to a warmer place. The cushion is still on your bench. Nobody sits on it.' },
        },
      },
    ],
  },

  // ---- Evert-Jan ----
  {
    id: 'evertjan.first', title: 'In tennis', theme: 'rival', rival: 'rival-evertjan', needs: ['rivalNext'], first: true, once: true,
    text: 'Evert-Jan Bolhuis of {opponents} has six identical rackets and has just hit the glass with one of them. "In tennis," he says, "that is a winner."',
    choices: [
      {
        label: '"In padel it is my ball"', hint: 'It will annoy him. That can go two ways, for him.',
        result: {
          chance: 0.55, lever: 'composure',
          good: { line: 'He hits the next four into the same glass, to prove something.', effects: [form('rival', -0.4), regard(-0.08)] },
          bad: { line: 'He hits the next four past you, to prove something.', effects: [form('rival', 0.3), regard(-0.08)] },
        },
      },
      {
        label: 'Ask him about tennis', hint: 'It takes an hour, and there is a good drive in it.',
        result: { line: 'You hear about a final in 2003. In between, he fixes your forehand.', effects: [learn('ground', 1), regard(0.18), tired(0.08)] },
      },
      {
        label: 'Say nothing and look at the glass', hint: 'Whoever looks well learns where he will miss.',
        result: { line: 'He moves too early, each time, to the same side. Good to know.', effects: [know('rival', 0.4), learn('anticipation', 0.3)] },
      },
    ],
  },
  {
    id: 'evertjan.glass', title: 'After dark', theme: 'rival', rival: 'rival-evertjan', needs: ['metOnce'], weight: 2.2, once: true,
    text: 'Late in the evening you hear swearing on court 4. Evert-Jan is alone in there with the back glass. The glass is winning. Then he sees you.',
    choices: [
      {
        label: 'Go in and help', hint: 'He will finally learn it. You used to win points with that.',
        result: { line: '"You just let it go past?" He says it as if you had told him there is no Father Christmas.', effects: [regard(0.4), learn('glass', 6, 'rival'), learn('glass', 0.5), tired(0.08)] },
      },
      {
        label: 'A swap: glass for a serve', hint: 'Fair for both, a bit of each.',
        result: { line: 'His serve has twenty years in it. Your glass has two. He says that you got the better deal.', effects: [regard(0.18), learn('serve', 1.2), learn('glass', 3, 'rival'), tired(0.1)] },
      },
      {
        label: 'Switch off the light', hint: 'Funny. For a week.',
        result: { line: 'A long silence. Then a racket. Then the glass.', effects: [mood('me', 0.25), regard(-0.35), form('rival', -0.25)] },
      },
    ],
  },
  {
    id: 'evertjan.back', title: 'An offer from tennis', theme: 'rival', rival: 'rival-evertjan', needs: ['metTwice'], weight: 2, once: true,
    text: 'His old tennis club wants Evert-Jan back. He asks you what to do, of all people. He has the brochure in his hand. There is grass on it.',
    choices: [
      {
        label: '"Stay. You are getting good at this"', hint: 'You keep a rival who will play better for it.',
        result: { line: 'He folds up the brochure until it is very small. "You are a strange person," he says warmly.', effects: [regard(0.35), form('rival', 0.3), learn('net', 2, 'rival')] },
      },
      {
        label: '"Do both"', hint: 'He will be tired, and he may ask you to come along.',
        result: { line: 'You lose 6-1 on grass. Your forehand will never be the same, in a good way.', effects: [regard(0.15), learn('ground', 0.9), form('me', -0.25), form('rival', -0.2)] },
      },
      {
        label: '"Lovely grass"', hint: 'It would be one less to worry about.',
        result: { line: 'He looks at you a little too long. He stays. Now he stays because of you.', effects: [regard(-0.3), form('rival', 0.35), form('me', 0.1)] },
      },
    ],
  },

  // ---- Bo ----
  {
    id: 'bo.first', title: 'Homework', theme: 'rival', rival: 'rival-bo', needs: ['rivalNext'], first: true, once: true,
    text: 'Bo Wijnands of {opponents} is {age} and is doing maths on the bench. "I looked you up," she says politely. "You are the one with the experience."',
    choices: [
      {
        label: 'Help with question 4', hint: 'Nice of you. It frees her head for the match.',
        result: { line: 'It takes you both twenty minutes. The answer is 40-15.', effects: [regard(0.25), form('rival', 0.2), tired(0.03)] },
      },
      {
        label: 'Let her feel that experience', hint: 'You have to find her on court this week, and win.',
        result: {
          line: '"I am looking forward to it," says Bo. She even means it.', effects: [form('me', 0.1)],
          promise: {
            check: 'beat', reminder: 'Show Bo what experience is: beat her on court.',
            kept: { line: '"Wow," says Bo. "Can you show me that again?" You cannot. But she does not need to know.', effects: [regard(0.2), mood('me', 0.25)] },
            broken: { line: '"You had really good moments," says Bo, and packs her maths.', effects: [mood('me', -0.25), regard(0.05), learn('composure', 0.5)] },
            void: { line: 'Bo waited at the wrong court, with a pen and paper for tips.', effects: [regard(-0.06)] },
          },
        },
      },
      {
        label: 'Watch her warm up', hint: 'You will know what is coming. It may not cheer you up.',
        result: { line: 'She does not miss a volley for six minutes. Then she says sorry for the one.', effects: [know('rival', 0.45), learn('net', 0.3), mood('me', -0.1)] },
      },
    ],
  },
  {
    id: 'bo.school', title: 'School or padel', theme: 'rival', rival: 'rival-bo', needs: ['metOnce', { age: [17, 18] }], weight: 8, once: true,
    text: 'Bo wants to stop school and play all day. Her mother has asked you, as "somebody of a certain age", to talk to her.',
    choices: [
      {
        label: '"Finish school"', hint: 'Good advice. She will be angry, then grateful. It takes time.',
        result: { line: 'She does not greet you for two weeks. Then you get a photo of a report card.', effects: [regard(0.3), form('rival', -0.25), club(0.03)] },
      },
      {
        label: '"Follow your heart"', hint: 'She will love you for it, and train twice as much.',
        result: { line: 'She plays six hours a day now. Her mother does not send a card this year.', effects: [regard(0.4), learn('net', 4, 'rival'), learn('overhead', 3, 'rival')] },
      },
      {
        label: '"Play me for it"', hint: 'You train together, and somebody loses an argument.',
        result: {
          chance: 0.5, lever: 'stamina',
          good: { line: 'You win, just. She goes back to school with a sunburn and a new respect for certain ages.', effects: [regard(0.35), learn('speed', 0.5), tired(0.18)] },
          bad: { line: 'She wins. "But you were right about school," she says. It is unbearable.', effects: [regard(0.25), tired(0.2), mood('me', -0.15), learn('speed', 0.3)] },
        },
      },
    ],
  },
  {
    id: 'bo.moves', title: 'Four floors up', theme: 'rival', rival: 'rival-bo', needs: ['metOnce', { age: [19, 99] }], weight: 2.2, once: true,
    text: 'Bo has a room of her own now, on the fourth floor, without a lift. She asks very politely whether you happen to know somebody with a van. You have a van.',
    choices: [
      {
        label: 'Carry the washing machine', hint: 'Good for her, good for your legs, and you will feel it.',
        result: { line: 'Four floors. Bo carries the lamp and tells you that you are doing really well.', effects: [regard(0.35), learn('stamina', 0.8), tired(0.2)] },
      },
      {
        label: 'Send your team', hint: 'They will do it for you, and they will not forget it.',
        result: { line: 'They come back with blisters and a very high opinion of Bo.', effects: [regard(0.2), mood('everybody', -0.1), know('rival', 0.3)] },
      },
      {
        label: '"One sofa, one volley lesson"', hint: 'A fair trade. She thinks so too.',
        result: { line: 'You get the volley, she gets the sofa. Both take an hour and a lot of turning.', effects: [learn('net', 1), regard(0.1), tired(0.12)] },
      },
    ],
  },
  {
    id: 'bo.passed', title: 'She has passed you', theme: 'rival', rival: 'rival-bo', needs: ['metOnce', 'behindRival'], weight: 4, once: true,
    text: 'It is official: Bo stands a whole level above you. She sends a message with eleven hearts. "All thanks to you!"',
    choices: [
      {
        label: 'Ask her for a lesson', hint: 'You swallow something, and you learn something.',
        result: { line: 'She explains it very clearly, twice, and slowly. You want to be angry, but it works.', effects: [learn('net', 1.2), learn('overhead', 0.5), mood('me', -0.2), regard(0.2)] },
      },
      {
        label: 'Train until you catch up', hint: 'Four heavy weeks.',
        result: {
          line: 'You put the hearts on your fridge.', effects: [form('me', 0.1)],
          lasting: { weeks: 4, effects: [learn('worst', 0.5), tired(0.07)], end: 'Four weeks of catching up are over. Bo has been training as well. But you are closer.' },
        },
      },
      {
        label: 'Send one heart back', hint: 'It is only a number. Isn’t it?',
        result: { line: 'You mean it, almost. You sleep better than you expected.', effects: [regard(0.15), learn('composure', 0.6), fresher(0.05)] },
      },
    ],
  },

  // ---- The Mirror ----
  {
    id: 'mirror.rumour', title: 'Somebody who looks like you', theme: 'rival', rival: 'rival-mirror', needs: [{ fact: 'mirror', is: 1 }], first: true, once: true,
    text: 'Three people have said it this week. There is a player at your level, on the left side, who gets everything back and gets angry with himself in exactly your way. {rival}, they call him.',
    choices: [
      {
        label: 'Look for videos', hint: 'You will know how he plays. You may not like how it looks.',
        result: { line: 'Fast, brilliant, brilliant, in the net, brilliant, out. You recognise the shoulders.', effects: [know('rival', 0.5), mood('me', -0.1)], later: { event: 'mirror.invite', weeks: 1 } },
      },
      {
        label: 'Ask the people who lost to him', hint: 'You hear where it hurts, and you hear it from people who also know you.',
        result: { line: '"Make him wait," they say. "He cannot wait." A pause. "Like you."', effects: [know('rival', 0.35), learn('composure', 0.5)], later: { event: 'mirror.invite', weeks: 1 } },
      },
      {
        label: '"There is only one of me"', hint: 'You stay in your own rhythm, and will find out later.',
        result: { line: 'It is quiet for a moment. "That is what he said," says somebody.', effects: [form('me', 0.3)], later: { event: 'mirror.invite', weeks: 1 } },
      },
    ],
  },
  {
    id: 'mirror.invite', title: 'Friday, centre court', theme: 'rival', rival: 'rival-mirror', step: true,
    text: 'A poster in the canteen: you against {rival}, Friday evening, lights on, stands open. Nobody has asked you. The tickets are gone.',
    choices: [
      {
        label: 'Friday it is', hint: 'One special match, with a partner of your choice. It counts for your rating.',
        result: { line: 'You take a pen and sign the poster. Now you have to go and find a partner.', effects: [fact('mirror', 2), mood('me', 0.1)] },
      },
      {
        label: 'Not this month', hint: 'A few weeks to rest and prepare. The poster stays up, and he can read as well.',
        result: { line: 'Somebody writes "soon" on the poster. Somebody else writes "scared?"', effects: [fresher(0.1), regard(-0.1), mood('me', -0.12)], later: { event: 'mirror.again', weeks: 4 } },
      },
    ],
  },
  {
    id: 'mirror.again', title: 'The poster has a beard now', theme: 'rival', rival: 'rival-mirror', step: true,
    text: 'Somebody has drawn a beard on the poster. On your half. {rival} has already signed his, and the chairman is standing next to it with a pen. "Friday?"',
    choices: [
      {
        label: 'Sign it', hint: 'Friday evening, with a partner of your choice. It counts for your rating.',
        result: { line: 'The chairman blows on the ink. "Finally," he says, to nobody in particular.', effects: [fact('mirror', 2), form('me', 0.15)] },
      },
      {
        label: 'Sign it, and draw something on his half', hint: 'Friday as well. Your team will enjoy it more than he does.',
        result: { line: 'It is a small drawing. Everybody understands it at once.', effects: [fact('mirror', 2), mood('everybody', 0.15), regard(-0.1)] },
      },
    ],
  },
  {
    id: 'mirror.practice', title: 'The same drill', theme: 'rival', rival: 'rival-mirror', needs: ['metOnce'], weight: 2.2, rest: 110,
    text: 'You walk onto court 1 and {rival} is on court 2, doing your drill, in your order, with your swear words. He looks up. "One of us should stop."',
    choices: [
      {
        label: 'Play it out, first to eleven', hint: 'Fast, hard and very tiring. You both learn from it.',
        result: { line: 'It ends 11-9. You disagree about who had the eleven.', effects: [learn('speed', 0.7), learn('overhead', 0.5), regard(0.2), tired(0.18)] },
      },
      {
        label: 'Do the opposite of what he does', hint: 'Work on everything that he, and you, cannot do.',
        result: { line: 'You practise {worst} for an hour. He watches, and gets a little nervous.', effects: [learn('worst', 1.1), tired(0.1), regard(-0.05)] },
      },
      {
        label: 'Ask him what goes on in his head', hint: 'It might help both of you. That is the risk.',
        result: { line: '"Mostly shouting," he says. "You too?" You talk until the lights go off.', effects: [learn('composure', 1), learn('composure', 3, 'rival'), regard(0.3)] },
      },
    ],
  },

  // ---- Any of them ----
  {
    id: 'rival.bet', title: 'Loser pays', theme: 'rival', rival: 'next', needs: ['metOnce'], weight: 2.4, rest: 45,
    text: '{rival} plays for {opponents} this week and has already booked a table. "The loser pays. But then you should be on my court, not hiding in match 3."',
    choices: [
      {
        label: 'Take the bet', hint: 'You have to choose the same match as {rival}, and win it.',
        result: {
          line: 'You shake hands. {they} orders the menu in advance.', effects: [regard(0.06)],
          promise: {
            check: 'beat', reminder: 'Dinner with {rival}: be on {their} court, and win.',
            kept: { line: '{rival} pays, and asks for the receipt. It was a good evening, all in all.', effects: [regard(0.15), mood('me', 0.25), fresher(0.06)] },
            broken: { line: 'You pay. {rival} takes dessert. Two, actually.', effects: [regard(0.12), mood('me', -0.15)] },
            void: { line: '{rival} sat at a table for two and sent you a photo of the empty chair.', effects: [regard(-0.2)] },
          },
        },
      },
      {
        label: '"I will play where the team needs me"', hint: 'You keep your line-up a secret, and your money.',
        result: { line: '"The team," says {rival}, and makes little marks in the air.', effects: [regard(-0.06), club(0.04)] },
      },
      {
        label: 'Have dinner before the match', hint: 'It becomes hard to hate each other. For both of you.',
        result: { line: 'It gets late. You know now why {they} plays the way {they} plays.', effects: [regard(0.22), know('rival', 0.3), tired(0.1)] },
      },
    ],
  },
  {
    id: 'rival.train', title: 'An hour with the enemy', theme: 'rival', rival: 'around', needs: ['metOnce'], weight: 1.6, rest: 60,
    text: '{rival} is one player short for training and asks you. "Do not worry, I will not look at how you play." {they} is going to look at how you play.',
    choices: [
      {
        label: 'Go', hint: 'Good practice, and you get to know {them}. Your own team will hear about it.',
        result: { line: 'You learn from each other. That is exactly what both teams were afraid of.', effects: [learn('worst', 0.7), know('rival', 0.4), regard(0.15), learn('anticipation', 1.5, 'rival'), mood('everybody', -0.08), tired(0.12)] },
      },
      {
        label: 'Go, and only play with your left hand', hint: 'You see everything and show nothing. It looks as silly as it sounds.',
        result: { line: '"Is that your real forehand?" asks {rival}, with real concern.', effects: [know('rival', 0.4), learn('touch', 0.4), regard(-0.08), tired(0.1)] },
      },
      {
        label: 'Send your excuses', hint: 'Your team appreciates it. {rival} finds somebody else.',
        result: { line: '"Too bad," {they} writes. Later you see who went. It is somebody good.', effects: [mood('everybody', 0.08), regard(-0.08), fresher(0.05)] },
      },
    ],
  },
  {
    id: 'rival.talk', title: 'What {rival} says about you', theme: 'rival', rival: 'around', mate: 'partner', needs: ['metOnce', 'wonLast'], weight: 1.8, rest: 70,
    text: 'You hear that {rival} has been saying that you only win because of {mate}. {mate} heard it as well and is not in a hurry to deny it.',
    choices: [
      {
        label: '"It is true, partly"', hint: 'Good for the pair. It nags at you.',
        result: { line: '{mate} buys you a drink. "Partly?" says {mate}.', effects: [together('mate', 0.1), mood('mate', 0.15), mood('me', -0.15)] },
      },
      {
        label: 'Call {rival}', hint: 'It clears the air, or fills it.',
        result: {
          chance: 0.5, lever: 'regard',
          good: { line: '"I said that you two are good together," says {rival}. "It got shorter on the way."', effects: [regard(0.2), mood('me', 0.15)] },
          bad: { line: '"Yes," says {rival}. "I said that. Was there anything else?"', effects: [regard(-0.15), form('me', 0.2), mood('me', -0.15)] },
        },
      },
      {
        label: 'Hang it up in your locker', hint: 'Anger is fuel. It burns a bit.',
        result: { line: 'You train as if the ball said it.', effects: [form('me', 0.35), tired(0.1), regard(-0.08)] },
      },
    ],
  },
  {
    id: 'rival.partnerless', title: 'A partner to borrow', theme: 'rival', rival: 'around', mate: 'benched', needs: ['deepSquad'], weight: 1.8, rest: 80,
    text: '{rival} needs a partner for a weekend tournament and asks if {mate} is free. {mate} has already got {their} number, it turns out.',
    choices: [
      {
        label: 'Let {mate} go', hint: '{mate} finally plays. {rival} owes you one. Somebody comes back tired.',
        result: { line: 'They reach the final. {mate} tells you about every point, in order.', effects: [mood('mate', 0.35), learn('composure', 1.5, 'mate'), form('mate', -0.2), regard(0.2)] },
      },
      {
        label: 'Offer to play yourself', hint: 'You get to know {them} from the good side of the net. It costs you a weekend.',
        result: { line: 'You win two matches and lose one, and never argue about the middle. That is worrying.', effects: [regard(0.3), learn('net', 0.5), tired(0.22), mood('mate', -0.2)] },
      },
      {
        label: '"We need everybody here"', hint: 'Nobody happy, nobody tired.',
        result: { line: '{mate} looks at the bench, then at you, then at the bench.', effects: [mood('mate', -0.2), regard(-0.08), form('mate', 0.15)] },
      },
    ],
  },
  {
    id: 'rival.crutches', title: 'On crutches', theme: 'rival', rival: 'next', needs: ['metOnce'], weight: 1.4, rest: 90,
    text: '{rival} comes in on crutches, two days before your match. "Do not get your hopes up," {they} says. "It is only the stairs that I cannot do."',
    choices: [
      {
        label: 'Offer to move the match a day', hint: 'You are a good person with a very strong opponent.',
        result: { line: '{rival} is quiet. "Nobody ever does that," {they} says. And plays like new.', effects: [regard(0.35), form('rival', 0.2), mood('everybody', -0.08)] },
      },
      {
        label: 'Bring soup', hint: 'It does not heal an ankle. It heals something.',
        result: { line: 'It is leek soup. {they} hates leek. {they} eats all of it.', effects: [regard(0.22), tired(0.06), form('rival', -0.15)] },
      },
      {
        label: 'Tell your team where to aim', hint: 'It is not against any rule. It is against something.',
        result: { line: 'Drop shots, left and right. The plan is clear, and nobody looks at each other.', effects: [form('rival', -0.45), form('everybody', 0.1), regard(-0.35)] },
      },
    ],
  },
  {
    id: 'rival.join', title: 'The same side of the net', theme: 'rival', rival: 'around', needs: ['metTwice', 'likes', 'canJoin', { fact: 'joined', is: 0 }, { fact: 'joining', is: 0 }, { year: 2 }], weight: 12, rest: 130,
    text: '{rival} waits for you in the car park. "I have been playing against you for a long time now. After this season I am free. Shall we try it with the net in front of both of us?"',
    choices: [
      {
        label: '"I will keep a place for you"', hint: '{they} will be among the new players after this competition. Choose somebody else then, and it is over between you.',
        result: { line: 'You shake hands and do not quite know what to do with your face.', effects: [join, regard(0.1), mood('me', 0.15)] },
      },
      {
        label: '"I would rather beat you"', hint: 'You keep your best rival. {they} may ask again, some day.',
        result: { line: '"Good," says {rival}, after a while. "Then do."', effects: [regard(-0.1), form('me', 0.3), form('rival', 0.2), learn('composure', 0.4)] },
      },
    ],
  },
  {
    id: 'rival.grudge', title: 'No handshake', theme: 'rival', rival: 'next', needs: ['dislikes'], weight: 3, rest: 50,
    text: '{rival} walks past you without a word and plays the warm-up as if the ball owes {them} money. People are looking at you.',
    choices: [
      {
        label: 'Go over and say sorry', hint: 'You do not even have to know for what.',
        result: { line: '"Hm," says {rival}. But it is a different "hm".', effects: [regard(0.3), mood('me', -0.12)] },
      },
      {
        label: 'Let {them} be angry', hint: 'Angry people hit harder. Not always inside the lines.',
        result: {
          chance: 0.5, lever: 'composure',
          good: { line: 'The third ball goes over the fence, the fourth into the lights.', effects: [form('rival', -0.4)] },
          bad: { line: 'It turns out that {they} plays rather well when angry.', effects: [form('rival', 0.4)] },
        },
      },
      {
        label: 'Settle it on court', hint: 'You have to find each other in the same match.',
        result: {
          line: 'You point at the court. {they} nods.', effects: [],
          promise: {
            check: 'beat', reminder: 'You and {rival} are going to settle it on court.',
            kept: { line: 'You win, and {rival} waits at the net. The hand is firm. It is over.', effects: [regard(0.3), mood('me', 0.2)] },
            broken: { line: '{rival} wins and feels a lot better. "Drink?"', effects: [regard(0.25), mood('me', -0.15)] },
            void: { line: 'You did not meet on court. {rival} thinks that you arranged it.', effects: [regard(-0.15)] },
          },
        },
      },
    ],
  },
];
