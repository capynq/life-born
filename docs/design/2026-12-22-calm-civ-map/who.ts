import { build } from './civ'; import { CASES } from './cases'
const o = CASES.wide(), b = build(o, true), r = b.v
for (const g of b.gs) { const X = b.cam.worldToScreenX(g.cx), Y = b.cam.worldToScreenY(g.cy); if (X > -50 && Y > -50 && X < 530 && Y < 350) console.log(g.name, g.count, g.radius | 0, X | 0, Y | 0) }
const m = new Set<number>(); for (const g of b.gs) for (const i of g.members) m.add(i); let n = 0, u = 0; for (let k = 0; k < b.layer.book.count; k++) { const x = b.layer.map.rowX[k]; if (x > 60 && x < 100) { const i = b.layer.book.indexOfRow(k); n++; if (i < 0 || !m.has(r.id[i])) u++ } } console.log('left rows', n, 'no galaxy', u)
