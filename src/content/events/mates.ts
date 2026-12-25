/**
 * Events about team-mates. {mate} and {other} are filled in. Nobody's gender is known, so write
 * around "he" and "she".
 */
import type { EventSpec } from '../../story/types.ts';
import { club, expects, form, fresher, know, learn, mood, tired, together } from '../effects.ts';

export const MATE_EVENTS: readonly EventSpec[] = [
  {
    id: 'benchedFriend', title: 'Still in the changing room', theme: 'mates', mate: 'benched', needs: ['matchDay'], weight: 2.5, rest: 40,
    text: 'Everybody has gone home, except {mate}, who sits next to a packed bag. "Just tell me whether I am still part of this."',
    choices: [
      {
        label: 'Promise a start this week', hint: 'Keep it and you have a friend. Break it and silence would have been kinder.',
        result: {
          line: '{mate} stands up and forgets the bag. That is a good sign.', effects: [mood('mate', 0.1)],
          promise: {
            check: 'starts', reminder: 'You promised {mate} a start.',
            kept: { line: 'You said {mate} would play, and {mate} played. People noticed.', effects: [mood('mate', 0.3), club(0.03)] },
            broken: { line: '{mate} watched the match with a coat on. Zipped up. Nobody sat close.', effects: [mood('mate', -0.45), mood('everybody', -0.08), club(-0.04)] },
          },
        },
      },
      {
        label: 'Say that others are better now', hint: 'It hurts today, and it stops the question.',
        result: { line: '{mate} nods for a long time. "At least somebody says it."', effects: [mood('mate', -0.25), expects('mate', -0.3)] },
      },
      {
        label: 'Go back on court together', hint: 'An extra hour in your legs, and an hour that counts.',
        result: { line: 'You played until the lights went off. Then you played a bit more.', effects: [tired(0.12), mood('mate', 0.15), together('mate', 0.1)] },
      },
    ],
  },
  {
    id: 'blame', title: 'Your name in the bar', theme: 'mates', mate: 'lostWith', needs: ['lostLast'], weight: 2, rest: 50,
    text: '{mate} is explaining last week’s defeat to three people and a barman. Your name comes up. Often.',
    choices: [
      {
        label: 'Take the blame', hint: 'Good for the pair, less good for your evening.',
        result: { line: '"Well," says {mate}, "I also missed one." It is a start.', effects: [mood('me', -0.2), mood('mate', 0.2), together('mate', 0.06)] },
      },
      {
        label: 'Go through it point by point', hint: 'You need to stay very calm for this.',
        result: {
          chance: 0.5, lever: 'composure',
          good: { line: 'By the second set the barman agrees with you. By the third, so does {mate}.', effects: [together('mate', 0.1), learn('anticipation', 0.4)] },
          bad: { line: 'It went wrong at 4-4. In the conversation, that is.', effects: [mood('mate', -0.25), together('mate', -0.08)] },
        },
      },
      {
        label: 'Buy a round and change the subject', hint: 'Everybody happy, and nobody in bed before one.',
        result: { line: 'Nobody remembers who missed what. Nobody remembers much.', effects: [tired(0.12), mood('everybody', 0.08), mood('mate', 0.1)] },
      },
    ],
  },
  {
    id: 'middleBall', title: 'Yours. No, yours', theme: 'mates', mate: 'partner', rest: 70,
    text: 'You and {mate} both leave the first ball through the middle. Then you both hit the second one. {mate} is holding an elbow.',
    choices: [
      {
        label: '"The middle is mine"', hint: 'Clear, and more running for you.',
        result: { line: '{mate} points at the line. "From there on, it is your problem."', effects: [together('mate', 0.12), tired(0.08), mood('mate', -0.08)] },
      },
      {
        label: '"The middle is yours"', hint: 'Clear, and you stand and watch more than you like.',
        result: { line: '{mate} looks two centimetres taller.', effects: [together('mate', 0.12), mood('mate', 0.12), form('me', -0.15)] },
      },
      {
        label: 'Say nothing and feel it', hint: 'Keeps your rhythm. The elbow will come back.',
        result: { line: 'You feel it. Mostly {mate} feels it.', effects: [form('me', 0.2), together('mate', -0.05)] },
      },
    ],
  },
  {
    id: 'lateAgain', title: 'Coffee for one', theme: 'mates', mate: 'regular', persona: ['joker', 'fiery', 'proud', 'calm'],
    text: '{mate} is late for the third week in a row and walks in with a coffee. One coffee.',
    choices: [
      {
        label: 'Say it with everybody there', hint: 'The team has been waiting for this. {mate} has not.',
        result: { line: 'It is quiet for a moment. Then somebody claps, once.', effects: [mood('mate', -0.25), mood('everybody', 0.12)] },
      },
      {
        label: 'Say it in the car park', hint: 'Works better on somebody who is happy here.',
        result: {
          chance: 0.6, lever: 'mood',
          good: { line: 'Next week {mate} is there first, with a tray of coffee.', effects: [mood('everybody', 0.12), together('mate', 0.05)] },
          bad: { line: '"Noted," says {mate}, and is late again. With tea.', effects: [mood('everybody', -0.06), mood('mate', -0.1)] },
        },
      },
      {
        label: 'Start without {mate} from now on', hint: 'Nobody waits, and somebody will draw conclusions.',
        result: { line: 'You play three against two. It is good for your legs.', effects: [expects('mate', -0.15), mood('mate', -0.1), learn('speed', 0.4), tired(0.06)] },
      },
    ],
  },
  {
    id: 'wedding', title: 'A wedding, apparently', theme: 'mates', mate: 'regular', needs: ['matchDay', 'deepSquad'],
    text: '{mate}’s sister gets married on match day. It was a cousin last week. Either way, there will be dancing.',
    choices: [
      {
        label: '"Go. Dance."', hint: 'You have to do without {mate} this week, and mean it.',
        result: {
          line: '{mate} hugs you. You are now also invited.', effects: [mood('mate', 0.12)],
          promise: {
            check: 'rests', reminder: 'You gave {mate} the day off.',
            kept: { line: 'You get a photo of {mate} on a table, with a racket. The wedding was real.', effects: [mood('mate', 0.2), club(0.03)] },
            broken: { line: '{mate} played in dress shoes and has not said a word since.', effects: [mood('mate', -0.45), mood('everybody', -0.08)] },
          },
        },
      },
      {
        label: '"We need you here"', hint: 'You keep your player. The player remembers.',
        result: { line: '{mate} stays. The family has a name for you now.', effects: [mood('mate', -0.25), expects('mate', 0.2), club(-0.02)] },
      },
      {
        label: '"Play first, dance later"', hint: 'Depends on how much {mate} likes it here.',
        result: {
          chance: 0.5, lever: 'mood',
          good: { line: 'Off court at five, on the dance floor at six. {mate} calls it the best day of the year.', effects: [mood('mate', 0.2), form('mate', 0.2)] },
          bad: { line: '{mate} plays with one eye on the clock and misses the cake.', effects: [mood('mate', -0.2), form('mate', -0.4)] },
        },
      },
    ],
  },
  {
    id: 'lineCall', title: 'The borrowed pump', theme: 'mates', mate: 'anyone', other: 'buddy', rest: 75,
    text: '{mate} and {other} no longer speak. It began with a line call and got worse over a borrowed ball pump.',
    choices: [
      {
        label: '{mate} is right', hint: 'One of them will like you for it.',
        result: { line: '{mate} gets the pump. {other} gets a look on the face.', effects: [mood('mate', 0.25), mood('other', -0.3), together('mate', 0.06)] },
      },
      {
        label: '{other} is right', hint: 'The other one will like you for it.',
        result: { line: '{other} nods as if a court has spoken. {mate} is going to appeal.', effects: [mood('other', 0.25), mood('mate', -0.3), together('other', 0.06)] },
      },
      {
        label: 'Put them on court together, door shut', hint: 'It helps if the club trusts you.',
        result: {
          chance: 0.55, lever: 'bond',
          good: { line: 'After an hour they come out laughing. About you, but still.', effects: [together('mate', 0.18, 'other'), mood('mate', 0.1), mood('other', 0.1)] },
          bad: { line: 'After an hour they come out through different doors.', effects: [together('mate', -0.15, 'other'), mood('mate', -0.15), mood('other', -0.15)] },
        },
      },
    ],
  },
  {
    id: 'sevenOClock', title: 'Seven in the morning', theme: 'mates', mate: 'young', weight: 1.5,
    text: '{mate} wants to train with you every morning before work. "Seven o’clock. Or is that late for you?"',
    choices: [
      {
        label: 'Set the alarm', hint: 'You both get better. You also get tired.',
        result: {
          line: 'On day one {mate} is already warm when you arrive. On day two as well.', effects: [tired(0.1), together('mate', 0.08)],
          lasting: { weeks: 3, effects: [tired(0.07), learn('stamina', 0.3), learn('best', 0.8, 'mate')], end: 'The early sessions with {mate} are over. You have seen many sunrises, and you want no more of them.' },
        },
      },
      {
        label: 'One morning, to be polite', hint: 'A little of everything.',
        result: { line: 'One morning is enough to see how good {mate} is going to be.', effects: [tired(0.05), learn('anticipation', 0.3), mood('mate', 0.05)] },
      },
      {
        label: '"Ask the trainer"', hint: 'You sleep. {mate} finds somebody else to look up to.',
        result: { line: 'The trainer says yes. {mate} says very little.', effects: [fresher(0.08), mood('mate', -0.15), learn('coach', 1.2, 'mate')] },
      },
    ],
  },
  {
    id: 'oldTrick', title: 'A shot from 1994', theme: 'mates', mate: 'old',
    text: '{mate} wants to teach you a shot that nobody plays any more. "Because nobody can," says {mate}. Others say there are more reasons.',
    choices: [
      {
        label: 'Learn it', hint: 'New touch, and a few weeks of strange misses.',
        result: { line: 'The ball floats, drops, and dies. So does your timing, for now.', effects: [learn('touch', 1.2), form('me', -0.3), mood('mate', 0.15)] },
      },
      {
        label: 'Ask where to stand instead', hint: 'Less spectacular. It works from tomorrow.',
        result: { line: '"Closer," says {mate}. "No, further back." It takes an hour and it is worth it.', effects: [learn('anticipation', 0.7), tired(0.05)] },
      },
      {
        label: '"Another time"', hint: 'You keep your own game, and {mate} keeps the shot.',
        result: { line: '{mate} shows it to a passer-by, who is very impressed.', effects: [mood('mate', -0.2), form('me', 0.2)] },
      },
    ],
  },
  {
    id: 'slumpMate', title: 'Everything in the net', theme: 'mates', mate: 'slump', needs: ['matchDay'], weight: 2, rest: 45,
    text: '{mate} has hit the net so often that it needs a new cord. "Say something," says {mate}. "Anything."',
    choices: [
      {
        label: '"Your grip has changed"', hint: 'If you see it well, it helps at once. If not, there are two problems.',
        result: {
          chance: 0.5, lever: 'anticipation',
          good: { line: 'It was the grip. {mate} hits eleven in a row and counts them aloud.', effects: [form('mate', 0.6), mood('mate', 0.15)] },
          bad: { line: 'It was not the grip. Now it is also the grip.', effects: [form('mate', -0.25), mood('mate', -0.1)] },
        },
      },
      {
        label: 'Go for chips', hint: 'Costs you an evening, never misses.',
        result: { line: 'You do not talk about padel for two hours. {mate} orders seconds.', effects: [mood('mate', 0.25), form('mate', 0.25), tired(0.08)] },
      },
      {
        label: '"Take a week off"', hint: 'Then {mate} should not be in the line-up either.',
        result: {
          line: '{mate} puts the racket in the cupboard and shuts the door on it.', effects: [form('mate', 0.2)],
          promise: {
            check: 'rests', reminder: 'You told {mate} to take a week off.',
            kept: { line: '{mate} comes back from a week off and hits the first ball over the net. Applause.', effects: [form('mate', 0.4), mood('mate', 0.1)] },
            broken: { line: '"A week off," says {mate}, sweating. "This is my week off."', effects: [mood('mate', -0.3), form('mate', -0.2)] },
            void: { line: '{mate} took the week off so seriously that nobody could reach the phone.', effects: [form('mate', 0.3)] },
          },
        },
      },
    ],
  },
  {
    id: 'groupChat', title: '147 messages', theme: 'mates', mate: 'anyone',
    text: 'The team needs new shirts. The group chat has 147 messages and one of them is about padel. {mate} wants pink.',
    choices: [
      {
        label: 'Organise a vote', hint: 'Fair, slow, and it eats your week.',
        result: { line: 'After three rounds it is dark blue. It was dark blue already.', effects: [tired(0.1), mood('everybody', 0.12)] },
      },
      {
        label: 'Order them yourself', hint: 'Done in a minute. Everybody will have an opinion.',
        result: { line: 'They look fine. "Fine," writes the group chat, 31 times.', effects: [fresher(0.05), mood('everybody', -0.08), club(0.04)] },
      },
      {
        label: 'Pink it is', hint: '{mate} will run through glass for you. The others may not.',
        result: { line: 'You can see your team from the motorway.', effects: [mood('everybody', -0.06), mood('mate', 0.35), together('mate', 0.06)] },
      },
    ],
  },
  {
    id: 'carpool', title: 'Ninety minutes with {mate}', theme: 'mates', mate: 'anyone', needs: ['away'],
    text: 'Away match, and {mate} drives. {mate} drives the way {mate} plays, and has already missed the first exit.',
    choices: [
      {
        label: 'Get in and enjoy it', hint: 'You get to know each other. How well depends on the road.',
        result: {
          chance: 0.6, lever: 'chemistry',
          good: { line: 'You sang. All of it. You will never be strangers again.', effects: [together('mate', 0.14), mood('me', 0.1)] },
          bad: { line: 'You know each other better now. You also know a field near Zwolle.', effects: [together('mate', 0.06), form('me', -0.3), tired(0.08)] },
        },
      },
      {
        label: 'Drive the whole team yourself', hint: 'You are in control, and you are the taxi.',
        result: { line: 'Five people sleep. You do not, which is good, because you are driving.', effects: [tired(0.14), mood('everybody', 0.1), club(0.03)] },
      },
      {
        label: 'Take the train alone', hint: 'You arrive fresh. People notice an empty seat.',
        result: { line: 'A quiet carriage and a sandwich. You see their car from the train. It is standing still.', effects: [fresher(0.12), mood('everybody', -0.08)] },
      },
    ],
  },
  {
    id: 'spreadsheet', title: 'Cell F14', theme: 'mates', mate: 'regular', persona: ['ambitious', 'worrier', 'proud', 'grafter'],
    text: '{mate} keeps a spreadsheet of everybody’s matches. You are in cell F14. F14 is red.',
    choices: [
      {
        label: 'Ask to see the numbers', hint: 'You learn something, and it is not flattering.',
        result: { line: 'You lose four in ten points when you stand still. It has a graph.', effects: [learn('anticipation', 0.8), mood('me', -0.2)] },
      },
      {
        label: 'Ask {mate} to delete it', hint: 'The others will thank you. {mate} worked on it for months.',
        result: { line: 'It is deleted. There is a copy. There is always a copy.', effects: [mood('mate', -0.25), mood('everybody', 0.12)] },
      },
      {
        label: 'Add a column for effort', hint: 'An evening at a laptop with {mate}.',
        result: { line: 'By midnight you are both in green, and it is probably even true.', effects: [together('mate', 0.1), tired(0.08), mood('mate', 0.1)] },
      },
    ],
  },
  {
    id: 'keepUs', title: 'Do not split us up', theme: 'mates', mate: 'friend', needs: ['matchDay'], weight: 1.5, rest: 60,
    text: '"We play together this week, right?" says {mate}. It is a question the way a serve is a question.',
    choices: [
      {
        label: '"You and me"', hint: 'You decide half of the line-up now, before you have seen the other side.',
        result: {
          line: '{mate} is already telling people.', effects: [mood('mate', 0.08)],
          promise: {
            check: 'withMe', reminder: 'You told {mate} that you two play together.',
            kept: { line: 'You and {mate}, as agreed. It is starting to look like something.', effects: [together('mate', 0.08), mood('mate', 0.12)] },
            broken: { line: '{mate} read the line-up, then read it again, then looked for you.', effects: [mood('mate', -0.35), together('mate', -0.08)] },
          },
        },
      },
      {
        label: '"The team comes first"', hint: 'You stay free to choose, at a small price.',
        result: { line: '"Of course," says {mate}, in the voice people use for parking fines.', effects: [mood('mate', -0.18), club(0.05)] },
      },
      {
        label: '"You should lead a pair of your own"', hint: 'A compliment. {mate} will want to see it in the line-up.',
        result: { line: '{mate} thinks about it for a week and starts to walk differently.', effects: [mood('mate', 0.15), expects('mate', 0.2), learn('composure', 1.5, 'mate')] },
      },
    ],
  },
  {
    id: 'cake', title: 'Cake, and then more', theme: 'mates', mate: 'anyone', needs: ['matchDay'],
    text: '{mate} turns forty, for the second time. The party is the night before the match, because "that is when everybody is free".',
    choices: [
      {
        label: 'One drink, one dance, home', hint: 'A little of both.',
        result: { line: 'You were seen, you danced, you left. A professional.', effects: [mood('mate', 0.08), tired(0.05)] },
      },
      {
        label: 'Stay until the lights go on', hint: 'They will talk about it for years. Your legs will talk about it tomorrow.',
        result: { line: 'You sang a duet with the DJ. There is no DJ in the club. That was the groundsman.', effects: [mood('everybody', 0.2), mood('mate', 0.15), tired(0.28)] },
      },
      {
        label: 'Stay at home with the video', hint: 'Sharp tomorrow. Missed tonight.',
        result: { line: 'You know everything about their backhand and nothing about the party.', effects: [form('me', 0.3), mood('mate', -0.2), mood('everybody', -0.06)] },
      },
    ],
  },
  {
    id: 'ankle', title: '"It is fine"', theme: 'mates', mate: 'regular', needs: ['matchDay', 'deepSquad'],
    text: '{mate}’s ankle has the size and the colour of an aubergine. "It is fine," says {mate}, standing on the other leg.',
    choices: [
      {
        label: 'No play this week', hint: 'You leave out somebody who wants to play.',
        result: {
          line: '{mate} protests, on one leg, and sits down.', effects: [mood('mate', -0.05)],
          promise: {
            check: 'rests', reminder: '{mate}’s ankle needs a week off.',
            kept: { line: 'The aubergine is a plum now. {mate} says thank you, without being asked.', effects: [mood('mate', 0.2), form('mate', 0.2)] },
            broken: { line: '{mate} played on it. The ankle has a shape that has no name.', effects: [learn('speed', -2.5, 'mate'), form('mate', -0.5), mood('mate', -0.15)] },
          },
        },
      },
      {
        label: '"You know your own body"', hint: '{mate} feels taken seriously. The ankle does not.',
        result: {
          chance: 0.5,
          good: { line: 'It really was fine. Nobody understands how.', effects: [mood('mate', 0.2), form('mate', 0.15)] },
          bad: { line: 'It was not fine.', effects: [mood('mate', 0.05), learn('speed', -1.5, 'mate'), form('mate', -0.5)] },
        },
      },
    ],
  },
  {
    id: 'lockerEmpty', title: 'Just tidying up', theme: 'mates', mate: 'unhappy', weight: 2.5, rest: 40,
    text: '{mate} has emptied the locker. "Just tidying up." There is nothing left in it, not even the smell.',
    choices: [
      {
        label: 'Ask what is wrong, and listen', hint: 'It takes all evening, and {mate} will expect something to change.',
        result: { line: 'It was about the bench, and about a birthday. The shoes go back into the locker.', effects: [mood('mate', 0.4), tired(0.08), expects('mate', 0.12)] },
      },
      {
        label: 'Ask a friend to talk to {mate}', hint: 'Depends on how the club feels about you.',
        result: {
          chance: 0.5, lever: 'bond',
          good: { line: 'You do not know what was said. The locker is full again.', effects: [mood('mate', 0.3)] },
          bad: { line: '"So you send somebody," says {mate}.', effects: [mood('mate', -0.15)] },
        },
      },
      {
        label: 'Let it go', hint: 'You save your energy, and maybe not your team-mate.',
        result: { line: 'You train instead. The locker stands open and swings a little.', effects: [mood('mate', -0.1), learn('coach', 0.5), form('me', 0.1)] },
      },
    ],
  },
  {
    id: 'filmed', title: 'All of it, in high definition', theme: 'game', mate: 'partner',
    text: '{mate} has filmed your last match. The whole match. There is a zoom function.',
    choices: [
      {
        label: 'Watch it alone, with a notebook', hint: 'You will learn from it, and see your own backside.',
        result: { line: 'You run like somebody who is looking for a set of keys. But now you know.', effects: [learn('anticipation', 0.7), mood('me', -0.2)] },
      },
      {
        label: 'Watch the winners only', hint: 'Four minutes of pure confidence.',
        result: { line: 'You were magnificent, for four minutes, with music under it.', effects: [form('me', 0.3), learn('anticipation', -0.3)] },
      },
      {
        label: 'Watch it together, with crisps', hint: 'Slow, late, and good for the pair.',
        result: { line: '"There! You see?" says {mate}, eleven times. By the end you do.', effects: [together('mate', 0.13), tired(0.08)] },
      },
    ],
  },
  {
    id: 'newFace', title: 'Where is everything?', theme: 'mates', mate: 'stranger', rest: 60,
    text: 'You realise that you have never said more than "nice ball" to {mate}. {mate} is reading the notice board. Again.',
    choices: [
      {
        label: 'Play an hour together', hint: 'The quickest way to get to know somebody.',
        result: { line: '{mate} has a kick serve and a brother in Canada. You knew neither.', effects: [together('mate', 0.18), tired(0.1)] },
      },
      {
        label: 'Introduce {mate} at the bar', hint: 'Good for the mood, and the bar has no closing time.',
        result: { line: '{mate} knows everybody now, including two people you do not.', effects: [mood('mate', 0.25), tired(0.07), club(0.03)] },
      },
      {
        label: 'Say "nice ball"', hint: 'You have a week of your own to think about.',
        result: { line: '"Thanks," says {mate}. That went well.', effects: [mood('mate', -0.1), fresher(0.06)] },
      },
    ],
  },
  {
    id: 'whistle', title: 'The best one of all', theme: 'mates', mate: 'best', needs: ['matchDay'],
    text: '{mate} is the best player you have, and says that you only win when {mate} plays. The worst part is that somebody nodded.',
    choices: [
      {
        label: '"Then show us"', hint: '{mate} will play for the statue. And expect one.',
        result: { line: '{mate} trains like somebody is filming. Somebody is: {mate}.', effects: [form('mate', 0.4), expects('mate', 0.15), mood('everybody', -0.05)] },
      },
      {
        label: 'Bet that the team wins this week', hint: 'If the team wins the day, {mate} brings breakfast. If not, you do.',
        result: {
          line: 'Hands are shaken. Orders for croissants are taken.', effects: [form('me', 0.05)],
          promise: {
            check: 'day', reminder: 'You bet breakfast with {mate} that the team wins the day.',
            kept: { line: '{mate} serves breakfast for the whole team, in an apron.', effects: [mood('everybody', 0.18), together('mate', 0.05)] },
            broken: { line: 'You stand at the baker’s at seven. {mate} wants jam as well.', effects: [tired(0.08), mood('me', -0.12), mood('mate', 0.1)] },
          },
        },
      },
      {
        label: 'Say that nobody wins alone', hint: 'The team likes it. {mate} wrote the other speech.',
        result: { line: 'It gets a round of applause. {mate} claps last, and slowest.', effects: [mood('everybody', 0.12), mood('mate', -0.35)] },
      },
    ],
  },
  {
    id: 'crate', title: 'A crate of beer', theme: 'mates', mate: 'regular', persona: ['joker', 'proud', 'fiery', 'ambitious'], needs: ['matchDay'],
    text: '{mate} bets a crate of beer that you will lose your match this week. "I hope I am wrong. But I am thirsty."',
    choices: [
      {
        label: 'Take the bet', hint: 'Winning gives you a lift. Losing gives {mate} a crate.',
        result: {
          line: 'You shake hands. The barman writes it down.', effects: [mood('mate', 0.05)],
          promise: {
            check: 'win', reminder: '{mate} has bet a crate of beer that you lose your match.',
            kept: { line: '{mate} carries the crate in, slowly, past everybody. You share it. Mostly.', effects: [form('me', 0.3), mood('me', 0.2), mood('everybody', 0.08)] },
            broken: { line: '{mate} drinks one to your health, and one to your backhand.', effects: [mood('me', -0.3), mood('mate', 0.1)] },
          },
        },
      },
      {
        label: 'Double it, on the team', hint: 'It depends on all three matches now.',
        result: {
          line: 'Two crates. {mate} starts looking up the opponents.', effects: [know('foe', 0.2)],
          promise: {
            check: 'day', reminder: 'Two crates of beer say that the team wins the day.',
            kept: { line: 'Two crates. The third half lasts longer than the first two.', effects: [mood('everybody', 0.25), tired(0.06)] },
            broken: { line: 'You pay for two crates and are allowed to hold one.', effects: [mood('me', -0.2), mood('everybody', 0.05), club(0.02)] },
          },
        },
      },
      {
        label: '"I do not bet on padel"', hint: 'Calm, and a bit boring.',
        result: { line: '{mate} finds somebody else, and the bet still goes on. About you.', effects: [learn('composure', 0.5), mood('mate', -0.12)] },
      },
    ],
    foe: 'anyone',
  },
  {
    id: 'tooGood', title: 'The weakest link', theme: 'mates', mate: 'weakest', needs: ['deepSquad'],
    text: 'Two people ask you, separately, whether {mate} is still good enough for this team. {mate} is standing behind the second one.',
    choices: [
      {
        label: 'Defend {mate}, out loud', hint: 'You will have made one friend and a small enemy or two.',
        result: { line: '{mate} says nothing, but takes your bag to the car.', effects: [mood('mate', 0.4), together('mate', 0.08), mood('everybody', -0.08)] },
      },
      {
        label: 'Train {mate} yourself', hint: 'Better for the team, heavier for you.',
        result: { line: 'Two evenings of bandejas. {mate} is not the weakest any more, or not by much.', effects: [learn('overhead', 3, 'mate'), learn('net', 2, 'mate'), tired(0.18), mood('mate', 0.15)] },
      },
      {
        label: '"We all have to fight for our place"', hint: 'True, and it lands hard.',
        result: { line: 'Everybody trains harder that evening. {mate} goes home early.', effects: [mood('mate', -0.35), expects('mate', -0.25), form('everybody', 0.15)] },
      },
    ],
  },
  {
    id: 'hotHand', title: 'Do not touch anything', theme: 'mates', mate: 'hot', weight: 1.5, rest: 60,
    text: '{mate} cannot miss at the moment and refuses to change socks, seats or sandwiches.',
    choices: [
      {
        label: 'Feed the superstition', hint: 'It may last another week. The rest of the team eats what {mate} eats.',
        result: { line: 'Cheese, no butter, left seat. {mate} hits the line three times before lunch.', effects: [form('mate', 0.3), mood('everybody', -0.06)] },
      },
      {
        label: 'Train with {mate} while it lasts', hint: 'Good players are good practice. And they do not stop.',
        result: { line: 'You did not win a game. You have not learned this much in months.', effects: [learn('worst', 0.7), tired(0.14), together('mate', 0.06)] },
      },
      {
        label: 'Swap the sandwich, as a joke', hint: 'It could be very funny.',
        result: {
          chance: 0.5, lever: 'mood',
          good: { line: '{mate} eats it, notices nothing and wins. The whole team knows.', effects: [mood('everybody', 0.2)] },
          bad: { line: '{mate} bites, stops, and puts down the racket.', effects: [form('mate', -0.6), mood('mate', -0.25)] },
        },
      },
    ],
  },
];
