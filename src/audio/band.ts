/** Plays what `score.ts` has written for one take, much faster than it sounds: the result is a recording, so nobody has to be in time while the clip runs. */
import type { Note, Voice } from './score.ts';

/** Enough for everything that a phone can play of this. */
const RATE = 32000;
/** In seconds. */
const AHEAD = 0.5;
const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** How loud they are next to each other. */
const LEVELS: Record<Voice, number> = {
  sub: 0.42, stab: 0.24, crack: 0.62, block: 0.34, brass: 0.14, choir: 0.075, pad: 0.07, tone: 0.11, drum: 0.36, kick: 0.32, clap: 0.95, hat: 0.62, crash: 0.26, impact: 0.34, riser: 0.32,
  guitar: 0.34, keys: 0.13, round: 0.2, shaker: 0.22, snap: 0.42, whistle: 0.1,
};
/** How much of it comes back from the hall. */
const ROOM: Record<Voice, number> = {
  sub: 0.02, stab: 0.12, crack: 0.1, block: 0.25, brass: 0.4, choir: 0.6, pad: 0.4, tone: 0.5, drum: 0.3, kick: 0.05, clap: 0.3, hat: 0.08, crash: 0.4, impact: 0.45, riser: 0.4,
  guitar: 0.18, keys: 0.2, round: 0.03, shaker: 0.08, snap: 0.3, whistle: 0.4,
};
/** These make room for a large drum. */
const YIELDS: ReadonlySet<Voice> = new Set(['choir', 'pad', 'brass', 'crash']);

/** So long it still rings after the take, at a cut and at the end. */
const RINGS = { cut: 1.3, end: 2.2 };

/** Flattens a wave, so that it gets edges. */
const TEARS = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(3 * (i / 512 - 1)) * 0.95);

let hissing: AudioBuffer | null = null;
function hiss(): AudioBuffer {
  if (hissing) return hissing;
  hissing = new AudioBuffer({ length: 2 * RATE, sampleRate: RATE });
  const d = hissing.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hissing;
}

/** What a large hall answers, and a small one. */
const halls = new Map<boolean, AudioBuffer>();
function hallOf(large: boolean): AudioBuffer {
  const known = halls.get(large);
  if (known) return known;
  const long = large ? 2.1 : 0.9;
  const answer = new AudioBuffer({ numberOfChannels: 2, length: Math.round(long * RATE), sampleRate: RATE });
  for (const side of [0, 1]) {
    const d = answer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE;
      // It loses its top while it dies away.
      const open = 0.75 * Math.exp(-t * 2.2) + 0.08;
      dull += open * (Math.random() * 2 - 1 - dull);
      d[i] = dull * Math.exp((-6.5 * t) / long) * Math.min(1, t / 0.012);
    }
  }
  halls.set(large, answer);
  return answer;
}

/** `long` is that of the take, and `last` whether it is the last one. */
export function perform(notes: readonly Note[], long: number, tour: boolean, last: boolean): Promise<AudioBuffer> {
  const seconds = long + (last ? RINGS.end : RINGS.cut);
  const c = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const noise = hiss();

  const glue = c.createDynamicsCompressor();
  glue.threshold.value = -15;
  glue.ratio.value = 3;
  glue.attack.value = 0.006;
  glue.release.value = 0.16;
  // The very lowest does nothing but use up what the loudspeaker can take.
  const floor = c.createBiquadFilter();
  floor.type = 'highpass';
  floor.frequency.value = 32;
  const out = c.createGain();
  out.gain.setValueAtTime(1, seconds - 0.4);
  out.gain.linearRampToValueAtTime(0, seconds);
  glue.connect(floor).connect(out).connect(c.destination);
  const room = c.createConvolver();
  room.buffer = hallOf(tour);
  room.connect(glue);
  const soft = c.createGain();
  soft.connect(glue);
  for (const n of notes) {
    if (n.voice !== 'kick' && n.voice !== 'impact') continue;
    soft.gain.setTargetAtTime(1 - 0.7 * n.loud, n.at, 0.006);
    soft.gain.setTargetAtTime(1, n.at + 0.08, 0.11);
  }

  /** One way in for every voice and place, as the whole section sits together. */
  const desks = new Map<string, GainNode>();
  const desk = ({ voice, pan }: Note): AudioNode => {
    const key = `${voice}${Math.round(pan * 4)}`;
    let g = desks.get(key);
    if (!g) {
      g = c.createGain();
      g.gain.value = LEVELS[voice];
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, Math.round(pan * 4) / 4)) * 0.8;
      const send = c.createGain();
      send.gain.value = ROOM[voice];
      g.connect(p).connect(YIELDS.has(voice) ? soft : glue);
      p.connect(send).connect(room);
      desks.set(key, g);
    }
    return g;
  };

  /** Up in `rise`, down to `stays` with `falls`, and gone in `leaves` after `long`: all in seconds. */
  const shape = (to: AudioNode, n: Note, rise: number, falls: number, stays: number, leaves: number): { g: GainNode; until: number } => {
    const g = c.createGain();
    const out = n.at + Math.max(rise, n.long);
    g.gain.setValueAtTime(0, n.at);
    g.gain.linearRampToValueAtTime(n.loud, n.at + rise);
    if (stays < 1) g.gain.setTargetAtTime(n.loud * stays, n.at + rise, falls);
    g.gain.setTargetAtTime(0, out, leaves);
    g.connect(to);
    return { g, until: out + leaves * 6 };
  };
  const wave = (n: Note, until: number, type: OscillatorType, hz: number, to: AudioNode, off = 0): OscillatorNode => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, n.at);
    o.detune.value = off;
    o.connect(to);
    o.start(n.at);
    o.stop(until);
    return o;
  };
  const sift = (type: BiquadFilterType, hz: number, q: number, to: AudioNode): BiquadFilterNode => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const air = (from: number, until: number, to: AudioNode): void => {
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.connect(to);
    s.start(from, Math.random());
    s.stop(until);
  };
  const scale = (by: number, to: AudioNode): GainNode => {
    const g = c.createGain();
    g.gain.value = by;
    g.connect(to);
    return g;
  };

  const voices: Record<Voice, (n: Note, to: AudioNode) => void> = {
    // So deep that a phone only plays what is torn off it: the overtones.
    sub(n, to) {
      const { g, until } = shape(to, n, 0.002, 0.55, 0.2, 0.05);
      const tears = c.createWaveShaper();
      tears.curve = TEARS;
      const f = sift('lowpass', 900, 0.5, g);
      f.frequency.setValueAtTime(3200, n.at);
      f.frequency.setTargetAtTime(520, n.at, 0.12);
      tears.connect(f);
      const o = wave(n, until, 'sine', hertz(n.pitch) * 5, tears);
      o.frequency.exponentialRampToValueAtTime(hertz(n.pitch), n.at + 0.07);
    },
    // A whole orchestra that is cut off at once.
    stab(n, to) {
      const { g, until } = shape(to, n, 0.002, 0.08, 0.6, 0.006);
      const f = sift('lowpass', 2600, 0.9, g);
      f.frequency.setValueAtTime(2500 + 4500 * n.loud, n.at);
      f.frequency.setTargetAtTime(1500, n.at, 0.07);
      for (const off of [-13, 11]) wave(n, until, 'sawtooth', hertz(n.pitch), f, off);
      wave(n, until, 'sawtooth', hertz(n.pitch - 12), f);
    },
    crack(n, to) {
      const { g, until } = shape(to, n, 0.001, 0.035, 0.28, 0.008);
      air(n.at, until, sift('highpass', 700, 0.5, g));
      const o = wave(n, until, 'triangle', 330, shape(to, { ...n, long: 0 }, 0.001, 1, 1, 0.03).g);
      o.frequency.exponentialRampToValueAtTime(180, n.at + 0.04);
    },
    block(n, to) {
      const { g, until } = shape(to, { ...n, long: 0.008 }, 0.001, 1, 1, 0.028);
      wave(n, until, 'triangle', hertz(n.pitch), g);
      wave(n, until, 'sine', hertz(n.pitch) * 2.63, scale(0.35, g));
    },
    // One tone that climbs a fourth, and beats faster and faster.
    tone(n, to) {
      const g = c.createGain();
      const ends = n.at + n.long;
      g.gain.setValueAtTime(0.25 * n.loud, n.at);
      g.gain.linearRampToValueAtTime(n.loud, ends - 0.02);
      g.gain.linearRampToValueAtTime(0, ends);
      g.connect(to);
      const f = sift('lowpass', 1500, 2, g);
      f.frequency.setValueAtTime(900, n.at);
      f.frequency.exponentialRampToValueAtTime(6000, ends);
      for (const off of [-10, 9]) wave(n, ends, 'sawtooth', hertz(n.pitch), f, off).frequency.exponentialRampToValueAtTime(hertz(n.pitch + 5), ends);
    },
    crash(n, to) {
      const { g, until } = shape(to, { ...n, long: 0 }, 0.002, 1, 1, 0.3 * n.long);
      air(n.at, until, sift('highpass', 3000, 0.5, g));
      air(n.at, until, sift('bandpass', 1100, 0.6, scale(0.5, g)));
    },
    // It opens up while it swells, as brass does.
    brass(n, to) {
      const { g, until } = shape(to, n, 0.045, 0.25, 0.75, 0.09);
      const f = sift('lowpass', 400, 0.9, g);
      f.frequency.setValueAtTime(350, n.at);
      f.frequency.linearRampToValueAtTime(1400 + 3400 * n.loud, n.at + 0.09);
      f.frequency.setTargetAtTime(2000, n.at + 0.1, 0.3);
      for (const off of [-11, 0, 10]) wave(n, until, 'sawtooth', hertz(n.pitch), f, off);
    },
    choir(n, to) {
      const { g, until } = shape(to, n, 0.16, 1, 1, 0.16);
      for (const [hz, q, by] of [[720, 5, 1], [1150, 7, 0.7], [2800, 8, 0.3]] as const) {
        const f = sift('bandpass', hz, q, scale(by * 2.4, g));
        for (const off of [-14, 12]) wave(n, until, 'sawtooth', hertz(n.pitch), f, off);
      }
    },
    pad(n, to) {
      const { g, until } = shape(to, n, 0.3, 1, 1, 0.25);
      const f = sift('lowpass', 950, 0.5, g);
      for (const off of [-12, 11]) wave(n, until, 'sawtooth', hertz(n.pitch), f, off);
    },
    // A skin as wide as a table: the larger, the lower and the longer.
    drum(n, to) {
      const big = n.pitch;
      const { g, until } = shape(to, { ...n, long: 0 }, 0.002, 1, 1, 0.07 + 0.13 * big);
      const o = wave(n, until, 'sine', 250 - 110 * big, g);
      o.frequency.exponentialRampToValueAtTime(112 - 48 * big, n.at + 0.09);
      const thud = shape(to, { ...n, loud: n.loud * 0.9, long: 0 }, 0.001, 1, 1, 0.028);
      air(n.at, thud.until, sift('lowpass', 1700 - 700 * big, 0.7, thud.g));
    },
    kick(n, to) {
      const { g, until } = shape(to, { ...n, long: 0.05 }, 0.001, 1, 1, 0.07);
      const o = wave(n, until, 'sine', 190, g);
      o.frequency.exponentialRampToValueAtTime(52, n.at + 0.07);
      const tick = shape(to, { ...n, loud: n.loud * 0.5, long: 0 }, 0.001, 1, 1, 0.006);
      air(n.at, tick.until, sift('bandpass', 2600, 0.7, tick.g));
    },
    // Many hands: never all at the same moment.
    clap(n, to) {
      for (const [after, by] of [[0, 0.6], [0.011, 0.7], [0.023, 1]] as const) {
        const { g, until } = shape(to, { ...n, at: n.at + after, loud: n.loud * by, long: 0 }, 0.001, 1, 1, by === 1 ? 0.045 + 0.04 * n.pitch : 0.006);
        air(n.at + after, until, sift('bandpass', 1700, 0.55, g));
      }
    },
    hat(n, to) {
      const { g, until } = shape(to, { ...n, long: 0 }, 0.001, 1, 1, 0.014 + 0.02 * n.pitch);
      air(n.at, until, sift('highpass', 7200, 0.7, g));
    },
    // The cut itself: something very large comes down. It is gone soon, or it would rub against the deep bass.
    impact(n, to) {
      const { g, until } = shape(to, { ...n, long: 0.06 }, 0.003, 1, 1, 0.07 + 0.06 * n.pitch);
      const o = wave(n, until, 'sine', 120, g);
      o.frequency.exponentialRampToValueAtTime(40, n.at + 0.35);
      const dust = shape(to, { ...n, loud: n.loud * 0.5, long: 0 }, 0.002, 1, 1, 0.11 + 0.1 * n.pitch);
      const f = sift('lowpass', 4200, 0.6, dust.g);
      f.frequency.setValueAtTime(4800, n.at);
      f.frequency.exponentialRampToValueAtTime(220, n.at + 0.5);
      air(n.at, dust.until, f);
    },
    // Ends where the next one begins.
    riser(n, to) {
      const g = c.createGain();
      const ends = n.at + n.long;
      g.gain.setValueAtTime(0.0001, n.at);
      g.gain.exponentialRampToValueAtTime(n.loud, ends - 0.03);
      g.gain.linearRampToValueAtTime(0, ends);
      g.connect(to);
      const f = sift('bandpass', 500, 1.4, g);
      f.frequency.setValueAtTime(380, n.at);
      f.frequency.exponentialRampToValueAtTime(5200, ends);
      air(n.at, ends, f);
    },

    // Nylon: a round start, and the top is gone first.
    guitar(n, to) {
      const { g, until } = shape(to, { ...n, long: 0.02 }, 0.003, 1, 1, 0.16 + 0.2 * n.long);
      const f = sift('lowpass', 900, 0.8, g);
      f.frequency.setValueAtTime(Math.min(9000, hertz(n.pitch) * 16), n.at);
      f.frequency.setTargetAtTime(hertz(n.pitch) * 2.5, n.at, 0.11);
      wave(n, until, 'triangle', hertz(n.pitch), f);
      wave(n, until, 'sawtooth', hertz(n.pitch), scale(0.3, f), 3);
      const nail = shape(to, { ...n, loud: n.loud * 0.3, long: 0 }, 0.001, 1, 1, 0.005);
      air(n.at, nail.until, sift('bandpass', 2600, 1, nail.g));
    },
    keys(n, to) {
      const { g, until } = shape(to, n, 0.004, 0.7, 0.25, 0.12);
      const o = wave(n, until, 'sine', hertz(n.pitch), g);
      // A little bell in the stroke, as an electric piano has.
      const deep = c.createGain();
      deep.gain.setValueAtTime(hertz(n.pitch) * 1.1 * n.loud, n.at);
      deep.gain.setTargetAtTime(hertz(n.pitch) * 0.15, n.at, 0.16);
      wave(n, until, 'sine', hertz(n.pitch), deep);
      deep.connect(o.frequency);
    },
    round(n, to) {
      const { g, until } = shape(to, n, 0.008, 0.3, 0.6, 0.06);
      wave(n, until, 'sine', hertz(n.pitch), g);
      wave(n, until, 'triangle', hertz(n.pitch), scale(0.5, sift('lowpass', 700, 0.7, g)));
    },
    shaker(n, to) {
      const { g, until } = shape(to, { ...n, long: 0 }, 0.018, 1, 1, 0.022);
      air(n.at, until, sift('bandpass', 6800, 0.9, g));
    },
    snap(n, to) {
      const { g, until } = shape(to, { ...n, long: 0 }, 0.001, 1, 1, 0.022);
      air(n.at, until, sift('bandpass', 2300, 3.5, scale(2, g)));
    },
    whistle(n, to) {
      const { g, until } = shape(to, n, 0.05, 1, 1, 0.05);
      const o = wave(n, until, 'sine', hertz(n.pitch), g);
      o.frequency.setValueAtTime(hertz(n.pitch - 0.7), n.at);
      o.frequency.exponentialRampToValueAtTime(hertz(n.pitch), n.at + 0.06);
      const sways = c.createGain();
      sways.gain.setValueAtTime(0, n.at);
      sways.gain.linearRampToValueAtTime(hertz(n.pitch) * 0.007, n.at + 0.3);
      wave(n, until, 'sine', 5.4, sways);
      sways.connect(o.frequency);
      air(n.at, until, sift('bandpass', hertz(n.pitch), 12, scale(0.25, g)));
    },
  };
  // Whatever is there already costs time, also while it is silent, so everybody comes in just before they play.
  let i = 0;
  const enter = (until: number): void => {
    for (; i < notes.length && notes[i]!.at < until; i++) voices[notes[i]!.voice](notes[i]!, desk(notes[i]!));
  };
  // Not every browser can wait halfway.
  const waits = typeof c.suspend === 'function';
  enter(waits ? 2 * AHEAD : Infinity);
  if (waits) for (let t = AHEAD; t < seconds; t += AHEAD) void c.suspend(t).then(() => {
    enter(t + 2 * AHEAD);
    return c.resume();
  });
  return c.startRendering();
}
