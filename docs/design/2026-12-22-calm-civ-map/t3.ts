import { panel, painted } from './civ'; import { CASES } from './cases'; import { Sheet } from './lib'
import { mapA } from './mapA'; import { mapB } from './mapB'; import { mapC } from './mapC'
const M: any = { A: mapA, B: mapB, C: mapC }
for (const v of process.argv[2].split(',')) for (const d of (process.argv[3] ?? 'A').split(',')) { const o = CASES[v](), l = d[d.length - 1], sel = process.env.SEL ? Number(process.env.SEL) : -1, opt = { sel, plain: process.env.PLAIN === '1' }
  const p = d[0] === 'p' ? painted(o, l === '0' ? null : M[l], opt) : panel(o, l === '0' ? null : M[l](o, opt), opt.plain ? 1 : 0.6), s = new Sheet(p.h, p.w); s.put(p, 0, 0); await s.save(`out/c-${v}-${d}${process.env.TAG ?? ''}.png`); const b = (p as any).b; if (b) console.log(v, d, 'far', b.far.toFixed(2), 'system', b.system.toFixed(2)) }
