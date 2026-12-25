/** What people ask for before the line-up is made, and whether they got it. */
import { Rng, hash, hashText } from '../sim/rng.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { speak } from './content/lines.ts';
import { matchOf } from './lineup.ts';
import { SQUAD_MIN, chemistryOf, memberOf } from './squad.ts';
import type { LineUp, Request, Squad } from './types.ts';

/** More than this and it stops being a team talk. */
const MOST = 2;

export function makeRequests(squad: Squad, me: string, absent: readonly string[], seed: number): Request[] {
  const here = squad.members.filter((m) => !absent.includes(m.player.id));
  const choice = here.length > SQUAD_MIN;
  const found: { request: Request; urge: number }[] = [];
  for (const m of here) {
    const id = m.player.id;
    if (id === me || m.guest) continue;
    const rng = new Rng(hash(seed, hashText(id), 81));
    const { bench, top } = PERSONALITY_SPECS[m.personality];
    const urges: [Request['kind'], number][] = [];
    if (choice && m.benchRun > 0) urges.push(['start', 0.5 * m.benchRun * bench * (0.4 + m.expects)]);
    if (choice && m.benchRun === 0 && m.form < -0.4) urges.push(['rest', 0.4 * -m.form]);
    if (m.oneSided > 0.6) urges.push(['side', 0.3 * m.oneSided]);
    if (m.sore && here.some((o) => o.player.id === m.sore)) urges.push(['apart', 0.8]);
    if (m.favourite && m.favourite !== m.sore && here.some((o) => o.player.id === m.favourite)) urges.push(['partner', 0.15 + 0.2 * chemistryOf(squad, id, m.favourite)]);
    if (top > 0 && m.form > -0.2) urges.push(['top', 4 * top]);
    if (top < 0 || m.form < -0.6) urges.push(['avoidTop', 0.3]);
    let best: { request: Request; urge: number } | null = null;
    for (const [kind, urge] of urges) {
      const chance = urge * (0.4 + 1.2 * rng.next());
      if (chance < 0.25 || (best && best.urge >= chance)) continue;
      const partner = kind === 'partner' ? m.favourite! : kind === 'apart' ? m.sore! : undefined;
      const spoken = speak(`ask.${kind}`, m.personality, hash(seed, hashText(id), 82), {
        side: m.player.side,
        partner: partner === me ? 'you' : partner ? memberOf(squad, partner).player.name : '',
      }, m.said);
      best = { request: { from: id, kind, ...(partner ? { partner } : {}), ...spoken }, urge: chance };
    }
    if (best) found.push(best);
  }
  // Two people with the same question on one day sound like a script.
  const out: Request[] = [];
  for (const { request } of found.sort((a, b) => b.urge - a.urge))
    if (out.length < MOST && !out.some((r) => r.kind === request.kind)) out.push(request);
  return out;
}

/** Does this line-up give them what they asked for? */
export function granted(r: Request, squad: Squad, lineUp: LineUp): boolean {
  const match = matchOf(lineUp, r.from);
  if (r.kind === 'apart') return match < 0 || (lineUp[match]!.left !== r.partner && lineUp[match]!.right !== r.partner);
  if (r.kind === 'rest') return match < 0;
  if (r.kind === 'avoidTop') return match !== 0;
  if (match < 0) return false;
  const plan = lineUp[match]!;
  switch (r.kind) {
    case 'start':
      return true;
    case 'side':
      return plan[memberOf(squad, r.from).player.side] === r.from;
    case 'partner':
      return plan.left === r.partner || plan.right === r.partner;
    case 'top':
      return match === 0;
  }
}
