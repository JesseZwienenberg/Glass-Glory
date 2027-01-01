import { UMPIRE } from '../../src/match/marcador.ts';
import { COMMENTATOR } from '../../src/match/commentary.ts';
import { writeFileSync } from 'node:fs';
const num = (l: string) => /^(Cero|[A-Z][a-z]+),$/.test(l) || /^[a-z]+\.$/.test(l);
const firsts = UMPIRE.filter((l) => l.endsWith(','));
const seconds = UMPIRE.filter((l) => /^[a-z]/.test(l));
const pairs = firsts.map((f, i) => `${f} ${seconds[(i * 7 + 3) % 16]}`);
writeFileSync('lines.json', JSON.stringify({ umpire: [...new Set([...UMPIRE.filter((l) => !num(l)), ...pairs])], commentator: [...new Set(COMMENTATOR)], pairs }, null, 1));
