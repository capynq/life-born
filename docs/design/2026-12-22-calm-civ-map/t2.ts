import { painted } from './civ'; import { VIEWS } from './t1'; import { Sheet } from './lib'
import { mapA } from './mapA'; import { mapB } from './mapB'; import { mapC } from './mapC'
for (const v of (process.argv[2] ?? 'end').split(',')) for (const d of (process.argv[3] ?? '0ABC')) { const o = VIEWS[v], p = painted(o, d === '0' ? null : { A: mapA, B: mapB, C: mapC }[d]!), s = new Sheet(p.h, p.w); s.put(p, 0, 0); await s.save(`out/p-${v}-${d}.png`) }
