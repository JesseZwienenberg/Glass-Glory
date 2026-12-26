/** The one place where something outside a match changes the career. */
import { chemistryOf, clamp, pairKey, round3 } from '../team/squad.ts';
import type { Member } from '../team/types.ts';
import { mySquad, withSquad } from './clubs.ts';
import { bagOf, vouchersOf } from './rackets.ts';
import { ME, type Career, type Effect } from './types.ts';

const round2 = (v: number): number => Math.round(v * 100) / 100;

function changed(c: Career, who: string, change: (m: Member) => Member): Career {
  const club = Object.values(c.clubs).find((x) => x.squad.members.some((m) => m.player.id === who));
  const squad = who === 'everybody' ? mySquad(c) : club?.squad;
  if (!squad) return c; // They have left in the meantime.
  const hit = (m: Member): boolean => (who === 'everybody' ? m.player.id !== ME : m.player.id === who);
  return withSquad(c, { ...squad, members: squad.members.map((m) => (hit(m) ? change(m) : m)) });
}

function apply(c: Career, e: Effect): Career {
  switch (e.kind) {
    case 'fatigue':
      return { ...c, fatigue: round3(clamp(c.fatigue + e.by, 0, 1)) };
    case 'bond':
      return { ...c, bond: round3(clamp(c.bond + e.by, 0, 1)) };
    case 'mood':
    case 'form': {
      const { kind } = e;
      return changed(c, e.who, (m) => ({ ...m, [kind]: round3(clamp(m[kind] + e.by, -1, 1)) }));
    }
    case 'expects':
      return changed(c, e.who, (m) => ({ ...m, expects: round3(clamp(m.expects + e.by, 0, 1)) }));
    case 'attribute':
      return changed(c, e.who, (m) => {
        const attributes = { ...m.player.attributes, [e.attribute]: round2(clamp(m.player.attributes[e.attribute] + e.by, 1, 99)) };
        return { ...m, player: { ...m.player, attributes } };
      });
    case 'chemistry': {
      const squad = mySquad(c);
      if (![e.a, e.b].every((id) => squad.members.some((m) => m.player.id === id))) return c;
      const next = round3(clamp(chemistryOf(squad, e.a, e.b) + e.by, 0, 1));
      return withSquad(c, { ...squad, chemistry: { ...squad.chemistry, [pairKey(e.a, e.b)]: next } });
    }
    case 'knowledge':
      return { ...c, knowledge: { ...c.knowledge, [e.who]: round3(clamp((c.knowledge[e.who] ?? 0) + e.by, 0, 1)) } };
    case 'vouchers':
      // What is not there cannot be taken away.
      return { ...c, bag: { ...bagOf(c), given: bagOf(c).given + Math.max(e.by, -vouchersOf(c)) } };
    case 'fact':
      return { ...c, story: { ...c.story, facts: { ...c.story.facts, [e.name]: e.value } } };
  }
}

/** Applies effects in order. Effects on people who are no longer around do nothing. */
export const applyEffects = (c: Career, effects: readonly Effect[]): Career => effects.reduce(apply, c);
