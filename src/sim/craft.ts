/**
 * What a level does to arms, legs and eyes. An attribute says how good somebody is at one thing; this says
 * how far the whole player has come, because nobody learns to smash a ball back over the net while everything
 * else is still level 8. It is what makes a 7 look like a 7: the same shots, with less behind them.
 */
import { ATTRIBUTES, type Attributes, type Shot } from './types.ts';

/** How points are played. Saved points say which rules they were played by, and have to end the way they did. */
export const Rules = {
  /** Until the wire of the fence could hold a ball. */
  Before: 0,
  /** The wire can hold a ball, and a smash with everything in it costs what it should. */
  Fence: 1,
  /** What somebody can do with a ball grows with their level. */
  Craft: 2,
  /** A 7 or 8 does not get to every ball, their smash is their hardest ball and a wild one, and hard balls tell blockers apart. */
  Reach: 3,
  /** Pairs change ends after the odd games of every set, and no longer after those of the match, so after some sets the wind blows from the other side. */
  Ends: 4,
  /** The very best put the ball where they want it. */
  Master: 5,
  /** A hard ball at the feet or into the body comes back loose. */
  Jam: 6,
  /** A hard ball leaves its speed in the glass and a kick climbs it, so a smash leaves over the side more easily than it comes back over the net. */
  Climb: 7,
  /** A ball that goes out over the side is in play until it is down, and whoever gets there in time brings it back. */
  Outside: 8,
  /** A really hard ball is hard to control for everybody, a rulo can be stopped before it gets to the fence, and a smash that leaves over the side comes down close to the court. */
  Press: 9,
  /** Whoever runs out of the court waits longer to see whether the ball really leaves, and a rulo that is hit hard springs off the wire. */
  Spring: 10,
  /** Whoever runs out of the court goes along with the ball to the glass first and sets off when it comes up from there; whoever is steered sets off when they like. */
  Chase: 11,
  /** Whoever has been passed and can still get a racket on the ball plays it off their own back glass, up and back over the net. */
  Rescue: 12,
  /** A por tres comes further along the court, often past the net, and from there it can be hit into the net from the side of the opponents. */
  IntoNet: 13,
  /** What a hard ball costs whoever volleys it depends on what they try with it, a bajada is only for a ball off the back glass, and a drive with hardly any power is a drop shot. */
  Tempo: 14,
  /** Somebody with flair who runs back after a ball that has passed them can hit it between their legs. */
  Legs: 15,
  /**
   * The harder a kick goes into the back glass, the further along the court it comes down, so a por tres is not always at the gate, and from past
   * the gate only the lob is left. Only towards the corner, so a smash comes back over the net as seldom as it did before `IntoNet`.
   */
  Strewn: 16,
  /** An overhead is hit with a stretched arm, and higher only by a jump. */
  Arm: 17,
  /** Whoever has the ball close to their own side glass can boast it off there. There is no 18: that number was kept for a change that came later. */
  Angle: 19,
  /** Good players catch a smash that goes back over the net: they jump and tap it out, or reach over the net and put it into that from the other side. */
  Tap: 20,
  /** A ball between the legs is for a ball that somebody ran after, not for a hard one at the feet, and with room for the swing in front of the glass. And a boast pays for a hard ball as well. */
  Passed: 21,
  /** Catching a smash that goes back over the net takes practice: whoever is not among the best needs more time for it, and from level 4 on hardly anybody does it. */
  Practice: 22,
  /** Every ball that gets to the wire of the fence comes off it in its own direction, whoever waits for it has to react to that, and hardly any ball drops straight down. */
  Rattle: 23,
  /** While somebody runs out of the court for the ball, one of the others waits for it close to the net, and gets it back over it before it bounces twice. */
  Guard: 24,
  /** And whoever runs there stops in front of the net, also when the ball is hit before they are there. */
  Brake: 25,
  /** A ball that comes from outside the court around the net doesn't go through the post of it, and whoever plays one aims wide of that post. */
  Post: 26,
  /**
   * A ball that comes hard, with a lot of spin, at the feet or beside the racket can come up higher over the net than it was meant to, most of all
   * for whoever is still walking to the net when they hit it, and overheads and high balls are judged by what they do to a pair that walks up.
   */
  Rise: 27,
  /** A hard ball comes off the glass slower, but the way it was going: with a lot of slice it stays low and keeps coming, and it never drops dead there or slides off to the side. */
  Skim: 28,
  /** Whoever gets a lob close to the net while the two who hit it have walked up behind it also thinks of a calm ball between them, at their feet. */
  Between: 29,
  /** What one of a pair calls is a wish: they jog there ball by ball, as far as they get before the others hit, and nobody runs to their place any faster than they have to. */
  Wish: 30,
  /** Whoever is already running when that starts keeps the speed they have, instead of starting again from nothing. */
  Stride: 31,
  /**
   * What somebody can do with a ball depends on how long ago it was hit. With hardly any time it is a reflex: they get the racket in front of it, and that is
   * all. An overhead takes time to get ready for and a ball that comes down. And a hard ball goes back best the way it came.
   */
  Reflex: 32,
  /** Whoever goes to a place of their own after a hit also goes around the partner they change sides with, and nobody jogs to a ball that is theirs. */
  Aside: 33,
  /** Half a second after the hit there is time for an ordinary volley again: only what comes sooner is a reflex. */
  Ready: 34,
  /** Whoever just misses a ball throws themselves at it: with a last long step and everything stretched they still get a racket on it, but it comes back loose, slow and high. */
  Stretch: 35,
  /** A flat smash that gets more and more topspin turns into a kick by itself: at the end of its dial it is what a kick is at the start of its own. */
  Rolled: 36,
  /** At the net a pair stays together: closer to each other, the one who is far from the ball a step inside and behind, and when one is pulled aside the other one goes along. */
  Together: 37,
  /**
   * A smash is as hard to volley as it looks, a volley with everything in it is a hard ball, and a pair whose ball comes high off the glass of the
   * others, back to the net, doesn't stay there to be hit from close by.
   */
  Force: 38,
  /** What comes back after a last long step is answered like a lob: with both others at the net, a calm ball between them beats a kick that has to leave the court. */
  Punish: 39,
  /** Halfway from flat to a kick a smash is slower, so it comes back over the net less often. */
  Halfway: 40,
  /** A bandeja, a víbora or a rulo is for a ball that drops from high up, and that they had about a second for. A fast lob is smashed, volleyed or left for the glass. */
  Dropping: 41,
  /**
   * A bandeja is there to keep the net and not to win the point: with all its slice it is a slower ball, everybody sees it coming, and whoever has to dig it
   * out right in front of the back glass sends it back slow and high.
   */
  Pinned: 42,
  /** A ball out of the air halfway up the court is hard to keep low and to place, and a pair only walks up behind a ball that the others have to lift. */
  Earned: 43,
  /** A víbora is the sharper one of the two, from close enough. With everything in it, it is no longer the best shot from the back as well. */
  Viper: 44,
  /** A volley is hit above the net when there is time for that, and a stretched arm has no full swing. */
  Early: 45,
  /** A ball that the fence threw off can be played by whoever it comes to, from where they stand by the time that they see it. */
  Astray: 46,
  /**
   * A boast off the own back glass is for a ball that somebody ran after. A smash or a hard volley at whoever is at the back is blocked before it gets
   * to the glass, or left for after it.
   */
  Braced: 47,
  /** After a moment of "yours or mine?" the partner takes the ball when whoever goes for it is too late. */
  Shared: 48,
  /** Whoever only gets a racket in front of a smash at the back blocks it, and does not lob it. */
  Blunt: 49,
  /**
   * A hard smash with topspin is back over the net a second after the glass, so nobody who is still at the back when it is hit gets to it any more. And a pair that sees one coming doesn't wait
   * for it: one of them is on the way to the net before it is hit, and the other one stays back.
   */
  Home: 50,
  /** Whoever runs in for that smash is well on the way when it is hit, or they both stay. And nobody who is at the back by then gets to it outside the court either. */
  Prompt: 51,
  /**
   * A volley or an overhead that comes fast and stays low is hard to lob or to play softly at the feet of the two at the net: the lob falls short and the soft ball comes up. So whoever is at the back
   * waits for an easier one before they go to the net.
   */
  Patient: 52,
  /** The best get more behind a smash that they have the time for, from as far as halfway up the court, and computer players hit it: a lob that comes down in front of them there is one to smash, not one for a bandeja. */
  Hammer: 53,
  /** Whoever has run in for a smash goes along with it as soon as they see to which side it goes, and doesn't wait in the middle until it has been to the glass. */
  Follow: 54,
  /** A ball belongs to whoever's side it is on, unless the other one is clearly better placed, and when they do take it their partner covers the side that they leave open: see `COVER`. */
  Cover: 55,
  /** Good players put themselves right with small quick steps instead of a run, so they can go any way when the others hit. */
  Steps: 56,
  /** A pair that has changed sides to cover for each other only goes back when both can be in their own places by the time that the others can hit the ball, and not just past each other. */
  Settled: 57,
  /** A pair at the back goes up when the two at the net have to let the ball through and play it from behind, instead of only when their own stroke was one to walk up behind: see `OPENED`. */
  Opened: 58,
  /** A smash that is brought back comes down in the front half of the court and not in the smasher's own back glass, and from halfway up the court the best have the arm for it, when there is time: see `KICK` and `LOADED`. */
  Returns: 59,
  /** The best players think of nearly every shot there is, hardly misjudge any and see an option as a whole instead of by a rule of thumb: see `insight.ts` and `SHARP`. */
  Sharp: 60,
  /** A weak ball that hangs above the net is one to step in for: whoever stands at the net meets it right behind it, before it drops, and taps it down and out over the side. See `HANGS`. */
  Tapped: 61,
  /** A pair that waits sees when the others let a chance go by, above all the smash that one of them ran in for, and goes on to where it should be for what is left. See `ONWARD`. */
  Onward: 62,
  /** A ball that somebody has to run for is harder to play well than one that comes to them, so the open side of the court is worth aiming at: see `MOVED`. */
  Moved: 63,
  /** Whoever stands at the back runs for a smash as soon as it is hit, and not after it has been to the glass. And one of the pair runs in before it more often, above all behind a really short lob. See `EAGER`. */
  Eager: 64,
  /** A ball that is very low over the net clips the tape: it hops on another way than it was hit, or it drops down on either side, and nobody knows that before it does. See `TAPE`. */
  Tape: 65,
  /**
   * A ball that has lost its pace gives nothing back, so a hard drive or bajada is only as hard as the arm makes it: a lot less on the backhand, and least of all on a backhand at the height of the chest.
   * See `UNAIDED`.
   */
  Unaided: 66,
  /** A fast ball that clips the tape goes on nearly as fast and hardly hops up, and whoever has to hit any ball that went another way soon after that is not set for it yet. See `TAPE.fast` and `Contact.shaken`. */
  Skips: 67,
  /** Whoever is about to smash hardly ever overlooks it when both of the others run to the net, and then plays the ball behind them more often: see `EYES` and `FAKE`. */
  Fakes: 68,
  /** One of the pair always runs in for a smash that they see coming, also for one from further back, and as soon as they see it. Hardly ever both. See `RUSH`. */
  Rushes: 69,
  /** An overhead that is no real chance to score is one to keep the net with, and most of all a víbora across the court: see `CROSS`. */
  Crossed: 70,
  /** A ball that they would have missed more often comes back after all, but weakly: high over the net, or as a short lob. See `KEPT` in `weak.ts`. */
  Kept: 71,
  /** When one of a pair at the net is lobbed, the other one stays there as long as the lob isn't very deep, and goes along only when it is or when the ball is left for the glass: see `STAYS`. */
  Stays: 72,
  /** A pair that is at the net only leaves it for a reason: a short lob or a high ball of their own, a smash from close by, or a ball that gets behind them. Not behind a good lob any more: see `HOLDS`. */
  Holds: 73,
  /** A ball that comes off somebody's own back glass already turns the way that a kick smash turns it, so a kick after a boast has a lot more topspin: see `LENT`. */
  Lent: 74,
  /** The turf takes some of the slice off a flat ball, so it is a little longer in play after the glass and somebody who has been passed can just get to it: see `WEARS`. And a harder swing gives a backhand less on a slow ball at the height of the hip: see `UNAIDED`. */
  Wears: 75,
  /** A smash without topspin is a lot faster, and a hard one from close to the net also flies back off the glass. The best choose it there. See `BULLET` and `RICOCHET`. */
  Bullet: 76,
  /** One of the pair also runs in for a smash from further back when good players below the very top hit it, as they did at level 0. See `RUSH`. */
  Everywhere: 77,
  /** Whoever is known for standing still sees a ball coming sooner and gets further without a step, because that is how somebody who hardly runs is as good as the others. See `PLANTED`. */
  Planted: 80,
  /** A víbora across the court goes to another spot every time: see `VARIED`. */
  Varied: 81,
  /** Whoever runs out of the court after a ball runs harder than anywhere on it: see `OUT_THERE` in `movement.ts`. */
  Sprints: 82,
  /**
   * Somebody who sees that a ball is just too far for a last long step throws themselves at it now and then, and whoever has flair hits a low one between their legs with their face to the net:
   * see `DIVES` and `FRONT` in `contact.ts`.
   */
  Thrown: 83,
  /** Computer players know what their boast and their flat smash are worth. A boast gives the others topspin for a kick, so somebody who has the ball in front of them plays fewer: see `SPOILS`. And a flat smash that is only nearly hard enough to fly home sits up for the others, so whoever can't hit it that hard plays a kick: see `SHARP.flat`. */
  Knows: 84,
  /** The others see a front tweener coming a bit sooner, so it is no longer the best answer there is to a ball at the feet: see `FRONT_WAS` in `shots.ts`. */
  Seen: 85,
  /** They run out of the court a lot faster still, see `OUT_THERE` in `movement.ts`. */
  Bolts: 86,
  /** A hard ball without topspin comes off the back glass faster the harder it goes in, as on a real court: see `LIVELY` in `physics.ts`. */
  Lively: 88,
  /** And more of the balls that they would have missed come back, above all at level 0 and after a hard swing: see `KEPT` in `weak.ts`. */
  Surer: 89,
  /** When a smash is clearly going to be caught at the net, one of the two who hit it walks out through the gate already, for the tap out that is coming. See `VENTURE` in `formation.ts`. */
  Ventures: 90,
  /** Nobody who is up the court gives ground behind a ball that the others can't punish, most of all behind a lob that has gone over them, also when they are not at the net yet: see `GAINS`. */
  Gains: 91,
  /** In a long rally everybody gets into it: a little more accurate, and a little sooner in for something special. See `FLOW` in `rally.ts`. */
  Flow: 92,
  /** As professionals do on television: a pair at the net stands half a metre further from it, and good players play a bandeja or a víbora from 6 metres and further. See `FURTHER` in `formation.ts` and `PATIENT` in `policy.ts`. */
  Measured: 93,
  /** And a pair at the net stays there when their own smash comes back off the glass, unless the others can hit it down: see `COMES_UP` in `rally.ts`. */
  Braves: 94,
  /** Nobody waits for the glass any more with a smash that nobody can be at the net for: whoever is at the back tries to block it before that, see `LAST_BLOCK` in `contact.ts`. */
  Blocks: 96,
  /** And good players at the back send the ball up when both of the others are at the net, unless it is one that is hard to lob: see `LOFTS` in `policy.ts`. */
  Lofts: 97,
  /** Between the legs with the face to the net is only for a ball that comes straight at their legs: nobody runs or steps aside to get over one any more. See `FRONT.astride` in `contact.ts`. */
  Astride: 98,
  /** And a block that they could already make comes back as often as it did: only the ones of `LAST_BLOCK` need the time of `KEPT.calmly` in `weak.ts`. */
  Sturdy: 99,
  /** The first pane of the side glass is glass to the top, as on the courts of today: see `sideGlassHeight` in `court.ts`. */
  Clear: 101,
  /** And out of the court nobody runs faster than people can: see `OUT_THERE.most` in `movement.ts`. */
  Human: 102,
  /** A ball outside the court that is still above their head close to the gate is smashed down through it, out of a jump, by whoever gets there in time. See `SLAM` in `contact.ts`. */
  Slams: 103,
  /** The best step in for an easy ball above the net sooner and tap it out, as they do on television: see `HANGS` in `contact.ts`. */
  Televised: 104,
  /** Whoever comes fast at a ball that they dive for rolls on over a shoulder now and then, and gets up on the other side of it: see `ROLLS` in `contact.ts`. */
  Rolls: 105,
  /** And nobody hits that smash from outside (`Slams`) softer than an ordinary one: see `gentlest` in `policy.ts`. */
  Meant: 106,
  /** And the best step in for an easy ball above the net half as eagerly as since `Televised`, or one point in six ends that way: see `HANGS.choosy` in `contact.ts`. */
  Choosy: 107,
} as const;
export type Rules = (typeof Rules)[keyof typeof Rules];
export const NOW: Rules = Rules.Choosy;

/** The average attribute of a level 8 and of the very best, a level 0. */
const NOVICE = 41;
const MASTER = 72.6;

interface Knee {
  from: number;
  rest: number;
  wild: number;
}

export const CRAFT = {
  /** Share of the pace of a master that somebody of level 8 lacks. */
  muscle: {
    serve: 0.26, return: 0.26, ground: 0.36, chiquita: 0.14, lob: 0, bajada: 0.45, boast: 0, volley: 0.26, block: 0.13,
    bandeja: 0.3, vibora: 0.39, smash: 0.36, kick: 0.44, drop: 0, rulo: 0.2, tweener: 0.2, sidewall: 0.14, tapout: 0.3, touch: 0, hook: 0, front: 0.2,
  } as Record<Shot, number>,
  /** Share of the pace in `DATA` that a master gets on a smash or a víbora. */
  heavy: { smash: 0.9, kick: 1.15, vibora: 0.9, rulo: 0.75 } as Partial<Record<Shot, number>>,
  /**
   * What goes off the pace of a ball out of the air for every metre further from the net than `from`, up to `to`: a share of all that is faster
   * than `above`, in m/s. It is what makes a deep lob worth playing: from back there nobody hits a winner past two people who come to the net.
   */
  far: { from: 2.5, to: 6.5, above: 12, less: { smash: 0.14, kick: 0.105, volley: 0.2, vibora: 0.165, bandeja: 0.11 } as Partial<Record<Shot, number>> },
  /**
   * From this green on a smash gets wilder, and a flat one also softer more quickly: whoever is new to it hits their flat smash harder than their
   * kick. `rest` is the share of `muscle` that counts from there on, `wild` the extra spread at level 8.
   */
  knee: { smash: { from: 0.75, rest: 1.55, wild: 2 }, kick: { from: 0.63, rest: 1, wild: 1 } } as Partial<Record<Shot, Knee>>,
  /**
   * The share of a master's smash that hardly anybody of level 7 or weaker gets past, whatever the racket or the training: with
   * more a ball can come back over the net. `left` is what still counts of the rest, `more` what every bit less green than
   * `from` adds to the share. And for the pace of a smash nobody counts as less green than `strong`: the strongest arm at level 0 would get it back over
   * the net from anywhere.
   */
  roof: { share: { smash: 0.67, kick: 0.51 } as Partial<Record<Shot, number>>, from: 0.83, more: 3.5, left: 0.25, strong: 0.03 },
  /** Extra spread at level 8 for a shot that takes years to learn. It goes away quickly at first and slowly at the end. */
  tricky: {
    serve: 0, return: 0, ground: 0, chiquita: 0.15, lob: 0.1, bajada: 0.4, boast: 0.3, volley: 0, block: 0,
    bandeja: 0.25, vibora: 0.9, smash: 0.35, kick: 1, drop: 0.5, rulo: 0.8, tweener: 0.8, sidewall: 0.5, tapout: 1, touch: 0.5, hook: 1, front: 0.8,
  } as Record<Shot, number>,
  /** Share of the spin that a master puts on the ball, and what somebody of level 8 lacks of that. */
  spin: { most: 1.1, lacks: 0.95 },
  /** Share of `SLOPES` in shots.ts that counts for the level itself. For what somebody is better or worse at than their level all of it does. */
  steady: 0.25,
  /** Shots that hardly get better by the attribute they lean on: this much wider at level 8, and as much narrower at level 0. */
  hands: { volley: 0.1, block: 0.1 } as Partial<Record<Shot, number>>,
  /**
   * How precise everybody is, as powers of e. `plain` is for all alike: a miss should come from a hard ball or a hard swing,
   * not from a plain one. `fine` is for the very best, and somebody halfway gets a quarter of it. `master` is for them alone:
   * a level 1 gets a bit more than half of it, a level 2 a third, a level 4 next to nothing.
   */
  precise: { plain: 0.3, fine: 0.25, master: 0.55 },
  /** How quickly the price of risk goes down per point. */
  nerve: { slope: 0.11, one: 50, most: 3, least: 0.12 },
  /** Share of the way from the usual swing to full power, and of what a level 0 gains there, that somebody of level 8 lacks. */
  stretch: 0.6,
  /** How much of a strong point counts on top of the level in the arm of a master. At level 8 nothing does. */
  own: 0.3,
  ownNerve: 0.5,
  /** Seconds more to read a ball at level 8, and the share of speed and acceleration that is missing. */
  legs: { read: 0.1, speed: 0.09, start: 0.12, all: { read: 0.01, speed: 0.01, start: 0.02 } },
  /** What one point of a quality does: to the spread, and to what a ball costs. `hard` is for blocking a ball at full speed, however soft the hands. */
  quality: { shot: 0.013, forehand: 0.01, backhand: 0.02, beforeGlass: 0.013, offGlass: 0.016, blocking: 0.045, hard: 0.016 },
  /** What the AI likes a shot more for every point that it is better at it: people play what they are known for. */
  taste: 0.0008,
  /** Metres per second for every point that somebody is quicker than the rest of their game, from training and by nature. */
  quick: { speed: 0.03, legs: 0.028, start: 0.045 },
  /** For every point of positional sense: less chance to get stuck halfway, metres off the right spot, and seconds before they follow their partner. */
  sense: { lost: 0.004, off: 0.02, late: 0.004 },
  /** How much more a ball costs at level 8: one that hurries them, one that comes hard, and one off the glass. */
  ball: { rush: 1.8, fast: 3, glass: 1.1 },
  /**
   * A hard ball that is taken at the feet or against the body (see `jamOf`). It starts to count `from` this many metres per second
   * and counts in full at `to`. `least` is the share that is left of it at a comfortable height beside the body, when there is no time at all. At its worst the
   * spread gets `wide` times wider on top (at level 8 `weak` of that is gone, because everything is wide there already). `loose` is how far
   * the ball then goes from what was meant towards the highest and slowest one, at most `most` of the way: power keeps counting for
   * something. `block` is what a point of the quality takes away.
   */
  jam: { from: 10, to: 18, least: 0.4, wide: 4, weak: 0.8, loose: 1.3, most: 0.9, block: 0.03 },
  /**
   * A hard ball that is not left for the glass (see `hardOf`), wherever it comes: it counts `from` this many metres per second and in full at
   * `to`, for everybody. In full the spread gets `wide` times wider on top (at level 8 `weak` of that is gone, because there a hard ball costs
   * so much already), and a lob `lob` times on top of that: nobody lifts a ball over two people without the time to get under it. What
   * it does not cost is pace. A volley at full power is not jammed either: it goes `flat` lower over the net, a share of the room it has there,
   * and gets `wild` times wider for it. `block` is what a point of the quality takes away.
   */
  hard: { from: 9, to: 17, wide: 1.1, weak: 0.7, lob: 0.7, wild: 0.1, flat: 0.3, block: 0.03 },
  /**
   * A smash that somebody volleys. `hard` stops counting at 17 metres per second, and a full smash gets there at 25 to 30. From `from` on, and in full at `to`,
   * the spread gets `wide` times wider on top, and what there is no time for `loose` times. At level 8, where nobody hits that hard, both speeds are `slower` metres per second less.
   * `block` is what a point of the quality takes away: this is where a good blocker shows.
   */
  beat: { from: 18, to: 30, wide: 1.2, loose: 1.4, slower: 8, block: 0.03 },
  /**
   * A hard ball from the back of the court is not a smash: it has been on its way for so long that whoever stands at the net has the racket where it has to be. With `none` seconds or less after they
   * have read it that helps nothing, with `all` of it in full, and then only a ball that comes `faster` metres per second harder counts as a smash in `tempo` and `beat`. `eases` is the share that goes off what
   * a hard ball costs them otherwise: how wide it goes, how high it comes up when it comes straight at them, and what it takes to send it another way.
   */
  seen: { none: 0.12, all: 0.22, faster: 4.5, eases: 0.6 },
  /**
   * A drive with everything in it from behind, at two people who are at the net: it has to go over the net and come down again at their feet, and nobody does that from every ball. At full power the spread gets `wide` times wider
   * on top, and `low` times more for a ball that is as low as it gets in `low` below. The usual drive is as accurate as it was.
   */
  drive: { wide: 0.5, low: 1 },
  /** Slice asks for a racket that comes down behind the ball, and a hard ball is past by then. All the slice there is makes the spread of a volley `wide` times wider on top for one that comes at `to` metres per second, and nothing up to `from`. */
  slice: { from: 12, to: 20, wide: 1.4, slower: 4 },
  /**
   * What somebody tries with a volley decides how much of `jam` and `hard` counts. At the usual power it is `keep` of it, because meeting a hard
   * ball and guiding it deep is what a volley is, and it goes up to all of it at full power, along `bend`. Only a ball that comes as hard as a smash
   * leaves no such choice: `from` this speed there is less and less of it, and at `to` nothing. At level 8, where every ball is slower, both are
   * `slower` metres per second less. A lob always pays for all of it.
   */
  tempo: { keep: 0.35, bend: 2, from: 17.5, to: 21, slower: [4, 5.5] as readonly [number, number] },
  /** A ball that is still low, `from` this height down to `to`: a lob from there gets `lob` times wider on top. Hitting through it is not harder than it was. */
  low: { from: 0.7, to: 0.3, lob: 1.2 },
  /**
   * How much higher over the net than it was meant a ball may come up (see `awkwardOf`), in metres: `most` for the worst ball, and half of the time it does
   * not come up at all. A ball counts as hard `from` this many metres per second and in full at `to`, and of a hard ball that comes straight at the
   * racket `plain` counts. `feet`, `spin` and `walk` are what a ball at the feet, one with a lot of spin and still walking up are worth without any
   * speed. `block` is what a point of the quality takes away, twice for a ball straight at the racket: that is what good blockers do well and others
   * don't. `green` is how much more of such a ball counts at level 8, `more` how much higher everything comes up there, and `through` the share that a swing at full power takes away.
   */
  rise: { most: 0.75, from: 11, to: 20, plain: 0.4, green: 1, more: 0.6, feet: 0.45, spin: 1.2, walk: 0.5, block: 0.03, through: 0.6 },
  /**
   * Halfway up the court is the worst place to take a ball out of the air (see `midwayOf`): it has to get up over a net that is far away, and down again in front of whoever stands there. That counts `from` so many metres
   * from their own net and in full at `to`, below `high` metres and in full at `low`, for a ball of `slow` metres per second not at all and in full at `fast`. `wide` is how much wider the spread gets, and `rise` how much
   * higher over the net it may come up, as a share of the worst there is in `rise` above.
   */
  midway: { from: 4.2, to: 5.2, high: 1.5, low: 0.8, slow: 4, fast: 10, wide: 1, rise: 2 },
  /**
   * A ball that comes back at them so soon that there is no time to do anything (see `REFLEX`). `wide` is the spread that comes on top of what it already is, the same for everybody, because nobody has
   * the time to use their hands: with less of a reflex less, along `bend`. A lob takes `lob` times that. There is no swing either: the ball leaves the racket at `pace` metres per second, and
   * `back` of every metre per second above `from` that it came with. `rise` is how much higher over the net it may come up, as a share of the worst there is in `rise` above. `block` is what a point of the quality takes away.
   */
  reflex: { wide: 5, bend: 2.5, lob: 1.6, pace: 9.5, back: 0.15, from: 10, rise: 1, block: 0.02 },
  /** What an overhead costs without the time to get ready for it (see `PREPARED`): the spread gets this much wider. */
  scant: 1.3,
  /**
   * A hard ball, or one that leaves no time, goes back best the way it came: the racket only has to stand still. To send it another way the racket has to turn, and a little too early or too late is another corner. In full
   * that makes the spread `dear` times wider on top. It begins at `from` degrees and counts in full at `to`, and `even` is the share that a usual ball pays, so straight back is cheaper than it was.
   */
  turn: { dear: 1.2, from: 10, to: 60, even: 0.15, most: 1.4 },
  /**
   * A ball that somebody only gets to with everything stretched (`Contact.lunge`, see `LUNGE`). There is no swing in it: they get the racket under it and up it goes. `wide` is the spread that comes on
   * top of what it already is, `lob` times that for a lob and `boast` times for a boast, and `up` how many metres higher over the net every one of them goes, with up to `rise` times more by luck. The ball leaves the
   * racket at `pace` metres per second at the most, and it takes them `down` seconds longer to get back on their feet and set off again. All of that counts in full at the end of their reach, and `least` of it for a ball that they only just miss without it.
   */
  lunge: { wide: 6.5, lob: 1.3, boast: 0.6, up: 0.8, rise: 0.7, pace: 11, down: 1.6, least: 0.85 },
  /**
   * What a dive costs on top of all that (`Contact.dive`, see `DIVES`): the spread gets `wide` times wider, the ball goes `up` metres higher over the net and leaves the racket at `pace` metres per second at the most,
   * and somebody who lies on the floor needs `down` seconds more to get up.
   */
  dive: { wide: 0.15, up: 0.3, pace: 10, down: 0.7 },
  /**
   * A ball that stays low right in front of the back glass (see `pinnedOf`): there is no room behind it for a swing and hardly any under it, so all they can do is dig it out. It counts from `high` metres up, in full
   * at `low`, and `from` this many metres behind the net, in full at `to`. Then every one of them that is no lob goes `up` metres higher over the net, and by luck up to `rise` more. `glass` is what a point of the quality takes away.
   */
  pinned: { high: 0.62, low: 0.25, from: 7, to: 8.6, up: 0.6, rise: 1.2, lob: 1, glass: 0.02 },
  /**
   * A ball that has bounced and still keeps coming, low (see `pressedOf`). It counts below `high` metres and in full at `low`, `from` this many metres behind the net and in full at `to`, and from `slow` metres per second at the racket and in full at `fast`; without more slice than usual only `plain`
   * of it does, and `spin` is how heavy the ball has to be for all of it. Of a serve, for which they stand ready, `served` counts. Half of the time a lob or a soft ball from it does what it was meant to, and otherwise, for one in six of them:
   * a lob falls `short` metres short or more, a soft ball lands `long` metres further and goes `up` metres higher over the net, and a `drive` goes up by this share of that. `glass` is what a point of the quality takes away.
   */
  pressed: { high: 0.8, low: 0.35, from: 4, to: 6, slow: 4, fast: 7, plain: 0.7, spin: 0.25, served: 0.6, short: 4, long: 3, up: 1.8, drive: 0.6, glass: 0.02 },
};

/** What counted before `Rules.Viper`. */
const THIRTEENTH: typeof CRAFT = { ...CRAFT, far: { ...CRAFT.far, less: { ...CRAFT.far.less, vibora: 0.13 } } };
/** What counted before `Rules.Earned`. */
const TWELFTH: typeof CRAFT = { ...THIRTEENTH, midway: { ...CRAFT.midway, wide: 0, rise: 0 } };
/** What counted before `Rules.Pinned`. */
const ELEVENTH: typeof CRAFT = { ...TWELFTH, pinned: { ...CRAFT.pinned, up: 0, rise: 0 } };
/** What counted before `Rules.Force`. */
const TENTH: typeof CRAFT = { ...ELEVENTH, beat: { ...CRAFT.beat, wide: 0, loose: 0 }, seen: { ...CRAFT.seen, faster: 0, eases: 0 }, slice: { ...CRAFT.slice, wide: 0 }, drive: { wide: 0, low: 0 } };
/** What counted before `Rules.Ready`. */
const NINTH: typeof CRAFT = { ...TENTH, reflex: { ...CRAFT.reflex, bend: 2 } };
/** What counted before `Rules.Rise`. */
const EIGHTH: typeof CRAFT = { ...NINTH, rise: { ...CRAFT.rise, most: 0 } };

/** What counted before `Rules.Tempo`. */
const SEVENTH: typeof CRAFT = { ...EIGHTH, tempo: { ...CRAFT.tempo, keep: 1 } };
/** What counted before `Rules.Press`. */
const SIXTH: typeof CRAFT = { ...SEVENTH, heavy: { smash: 0.9, kick: 1.15, vibora: 0.9 }, hard: { ...CRAFT.hard, wide: 0, lob: 0, wild: 0, flat: 0 }, low: { ...CRAFT.low, lob: 0 } };

/** What counted before `Rules.Outside`. */
const FIFTH: typeof CRAFT = {
  ...SIXTH,
  muscle: { ...CRAFT.muscle, vibora: 0.45, smash: 0.27, kick: 0.2 },
  heavy: { smash: 0.74, kick: 0.8 },
  far: { ...CRAFT.far, less: { smash: 0.14, kick: 0.14 } },
  knee: { smash: { from: 0.75, rest: 2, wild: 2 }, kick: { from: 0.75, rest: 3.4, wild: 1 } },
  roof: { ...CRAFT.roof, share: { smash: 0.71, kick: 0.81 }, strong: -1 },
  jam: { ...CRAFT.jam, from: 12, to: 25, wide: 3, weak: 0.6 },
};
/** What counted before `Rules.Climb`. */
const FOURTH: typeof CRAFT = {
  ...FIFTH,
  muscle: { ...FIFTH.muscle, smash: 0.58, kick: 0.58 },
  heavy: {},
  far: { from: 0, to: 0, above: 0, less: {} },
  knee: { smash: { from: 0.75, rest: 0.6, wild: 2 }, kick: { from: 0.75, rest: 0.5, wild: 1 } },
  roof: { ...FIFTH.roof, share: { smash: 0.525, kick: 0.65 } },
};
/** What counted before `Rules.Jam`. */
const THIRD: typeof CRAFT = { ...FOURTH, jam: { ...FIFTH.jam, wide: 0 } };
/** What counted in the first hours of `Rules.Craft`, for points that were saved then. */
const FIRST: typeof CRAFT = {
  ...THIRD,
  muscle: {
    serve: 0.12, return: 0.15, ground: 0.15, chiquita: 0.05, lob: 0, bajada: 0.4, boast: 0, volley: 0.12, block: 0.08,
    bandeja: 0.22, vibora: 0.4, smash: 0.58, kick: 0.58, drop: 0, rulo: 0.2, tweener: 0.2, sidewall: 0.2, tapout: 0.3, touch: 0, hook: 0, front: 0.2,
  },
  knee: {},
  roof: { ...FIFTH.roof, share: {} },
  steady: 0.5,
  precise: { plain: 0.3, fine: 0.1, master: 0 },
  nerve: { slope: 0.09, one: 50, most: 2.4, least: 0.12 },
  legs: { read: 0, speed: 0, start: 0, all: { read: 0, speed: 0, start: 0 } },
  quality: { ...CRAFT.quality, hard: 0 },
};
/** What counted from then until `Rules.Master`. */
const SECOND: typeof CRAFT = { ...THIRD, precise: { plain: 0.3, fine: 0.25, master: 0 } };
export const dialsOf = (rules: Rules): typeof CRAFT => (rules === Rules.Craft ? FIRST : rules < Rules.Master ? SECOND : rules < Rules.Jam ? THIRD : rules < Rules.Climb ? FOURTH : rules < Rules.Outside ? FIFTH : rules < Rules.Press ? SIXTH : rules < Rules.Tempo ? SEVENTH : rules < Rules.Rise ? EIGHTH : rules < Rules.Ready ? NINTH : rules < Rules.Force ? TENTH : rules < Rules.Pinned ? ELEVENTH : rules < Rules.Earned ? TWELFTH : rules < Rules.Viper ? THIRTEENTH : CRAFT);

export const averageOf = (a: Attributes): number => {
  let sum = 0;
  for (const k of ATTRIBUTES) sum += a[k];
  return sum / ATTRIBUTES.length;
};

/**
 * Lungs and nerves are about who you are and not about how far you have come: a beginner is as fit for a match among
 * beginners as a master is among masters. So they count compared with the rest of somebody's game.
 */
export const besides = (a: Attributes, k: 'stamina' | 'composure'): number => a[k] - averageOf(a) + USUAL;
const USUAL = 55;

/** How green somebody is: 1 at level 8, 0 at level 0, and a little below that for the very best. */
const greenAt = (points: number): number => Math.max(-0.15, Math.min(1.15, (MASTER - points) / (MASTER - NOVICE)));
export const greenOf = (a: Attributes): number => greenAt(averageOf(a));
/** The same for one skill: mostly the level, with a share of what they are good at. */
export function greenIn(a: Attributes, skill: number): number {
  const mean = averageOf(a);
  return greenAt(mean + CRAFT.own * (1 - Math.max(0, greenAt(mean))) * (skill - mean));
}
