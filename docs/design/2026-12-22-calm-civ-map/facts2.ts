/* How mixed the peoples are, how a people's stars link, what shares are like. */
import { get } from './civ'
import { CivBook } from './src/app/civBook'
import { CivShapes } from './src/app/civShapes'
import { CivTrunk } from './src/app/civTrunk'
import { nearImage } from './src/render/period'
for (const [n, name] of [['end', 'Casaelran'], ['late', 'Queneith'], ['late', 'Oraiel'], ['res', 'Naheomran'], ['on1', 'Feneika'], ['res', 'Mireion'], ['late', 'Ashoarran']]) {
  const r = get(n), g = r.list.find((q: any) => q.name === name), b = new CivBook(); b.read(r)
  const sh = new CivShapes(); sh.sync(b); const tk = new CivTrunk(); tk.sync(b, sh)
  const rows: number[] = []; const seen = new Map<number, number>()
  for (let k = 0; k < b.count; k++) if (!b.isMark(k) && b.indexOfRow(k) >= 0 && g.members.has(b.host[k])) { rows.push(k); seen.set(b.sys[k], (seen.get(b.sys[k]) ?? 0) + 1) }
  const X = rows.map((k) => nearImage(r.x[b.indexOfRow(k)], g.cx, r.period)), Y = rows.map((k) => nearImage(r.y[b.indexOfRow(k)], g.cy, r.period))
  let same = 0; const nn: number[] = []
  rows.forEach((k, i) => { let bd = 1e9, bj = -1; rows.forEach((q, j) => { if (j !== i) { const d = Math.hypot(X[i] - X[j], Y[i] - Y[j]); if (d < bd) { bd = d; bj = j } } }); nn.push(bd); if (bj >= 0 && b.civ[rows[bj]] === b.civ[k]) same++ })
  nn.sort((a, c) => a - c)
  const len: number[] = []; const set = new Set(rows); for (let k = 0; k < sh.routeCount; k++) { const p = sh.routes[2 * k], q = sh.routes[2 * k + 1]; if (set.has(p) && set.has(q)) len.push(Math.hypot(X[rows.indexOf(p)] - X[rows.indexOf(q)], Y[rows.indexOf(p)] - Y[rows.indexOf(q)])) }
  len.sort((a, c) => a - c)
  let fac = 0, link = 0; const deg = rows.map((k) => { let d = 0; for (let l = 0; l < 4; l++) if (b.linkOf(k, l) >= 0) d++; if (b.flags[k] & 2) fac++; link += d; return d })
  console.log(name, 'R', g.radius | 0, 'members', g.count, 'held', rows.length, 'on same star', [...seen.values()].filter((v) => v > 1).length, 'nearest is own', (same / rows.length).toFixed(2), 'nn med', nn[nn.length >> 1]?.toFixed(1), 'links/light', (link / rows.length).toFixed(1), 'own routes', len.length, 'len med', len[len.length >> 1]?.toFixed(1), 'p90', len[Math.floor(len.length * .9)]?.toFixed(1), 'faction', fac, 'pieces', tk.pieces)
}
