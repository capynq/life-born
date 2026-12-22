import { build } from './civ'; import { CASES } from './cases'
for (const v of ['crowd','half','far']) { const b = build(CASES[v](), true), n = [0,0,0,0], L = [0,0,0,0]; for (const c of b.layer.book.civs.values()) { if (b.layer.hues.hueOf(c.id) < 0) continue; const t = b.layer.hues.patternOf(c.id); n[t]++; L[t] += c.lights } console.log(v, 'peoples per tone', n.join(' '), 'stars', L.join(' ')) }
