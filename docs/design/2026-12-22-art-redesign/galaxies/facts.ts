import { Kind } from './src/sim/bodies'
import { nearImage } from './src/render/period'
import { haloRowsOf } from './src/galaxies/haloRows'
/* Everything a look may follow, read from one frame and the tracker's galaxy: what the page has today. */
export interface Facts { uid: number; name: string; key: number; morph: string; count: number; mass: number; cx: number; cy: number; r50: number; r80: number; q: number; pa: number; young: number; ageMean: number; gas: number; spin: number; omega: number; vos: number; hot: number; feed: number; holeMass: number; bar: number; spiral: number; z: number }
export function factsOf(r: any, g: any): Facts {
  const P = r.period, mem = g.members as Set<number>
  const xs: number[] = [], ys: number[] = [], ws: number[] = [], is: number[] = []
  for (let i = 0; i < r.count; i++) if (mem.has(r.id[i])) { xs.push(nearImage(r.x[i], g.cx, P)); ys.push(nearImage(r.y[i], g.cy, P)); ws.push(r.mass[i]); is.push(i) }
  const med = (a: number[]): number => { const b = [...a].sort((p, q) => p - q); return b[b.length >> 1] ?? 0 }
  let cx = med(xs), cy = med(ys)
  for (let pass = 0; pass < 6; pass++) { const d = xs.map((x, k) => Math.hypot(x - cx, ys[k] - cy)), m = med(d) * 1.2; let sx = 0, sy = 0, n = 0; d.forEach((v, k) => { if (v <= m) { sx += xs[k]; sy += ys[k]; n++ } }); if (n) { cx = sx / n; cy = sy / n } }
  const d = xs.map((x, k) => Math.hypot(x - cx, ys[k] - cy)), so = [...d].sort((a, b) => a - b), r50 = so[so.length >> 1] || 1, r80 = so[Math.floor(so.length * 0.8)] || 1
  let vx = 0, vy = 0, n = 0; is.forEach((i, k) => { if (d[k] < r50) { vx += r.vx[i]; vy += r.vy[i]; n++ } }); vx /= n || 1; vy /= n || 1
  let L = 0, I = 0, xx = 0, yy = 0, xy = 0, m = 0, stars = 0, young = 0, age = 0, hot = 0, mass = 0, z = 0
  is.forEach((i, k) => {
    const x = xs[k] - cx, y = ys[k] - cy
    if (r.kind[i] === Kind.Star) { stars++; age += r.age[i]; if (r.age[i] < 60) young++; if (r.mass[i] >= 16) hot++; z += Math.max(0, r.z[i]) } mass += r.mass[i]
    if (d[k] < 2 * r50) { const ux = r.vx[i] - vx + r.hubble * x, uy = r.vy[i] - vy + r.hubble * y; L += x * uy - y * ux; I += x * x + y * y; xx += x * x; yy += y * y; xy += x * y; m++ }
  })
  xx /= m; yy /= m; xy /= m; const h = (xx + yy) / 2, s = Math.hypot((xx - yy) / 2, xy)
  let gas = 0; for (let i = 0; i < r.count; i++) if (r.kind[i] === Kind.Dust && Math.hypot(nearImage(r.x[i], cx, P) - cx, nearImage(r.y[i], cy, P) - cy) < 3 * r80) gas += r.mass[i]
  let feed = 0, holeMass = 0; const row = haloRowsOf(r.halos).filter((q) => q.centralHoleId >= 0).map((q) => ({ q, d: Math.hypot(nearImage(q.x, cx, P) - cx, nearImage(q.y, cy, P) - cy) })).sort((a, b) => a.d - b.d)[0]
  if (row && row.d < 3 * r80) for (let i = 0; i < r.count; i++) if (r.id[i] === row.q.centralHoleId) { feed = r.feed[i]; holeMass = r.mass[i] }
  return { uid: g.uid, name: g.name, key: g.key ?? g.anchorId, morph: g.morph, count: g.count, mass, cx, cy, r50, r80, q: Math.sqrt(Math.max(0, h - s) / (h + s)), pa: 0.5 * Math.atan2(2 * xy, xx - yy), young: young / (stars || 1), ageMean: age / (stars || 1), gas: gas / (gas + mass), spin: Math.sign(L), omega: L / (I || 1), vos: g.vOverSigma, hot: hot / (stars || 1), feed, holeMass, bar: g.bar ?? 0, spiral: g.spiral ?? 0, z: z / (stars || 1) }
}
if (import.meta.main) {
  const { load } = await import('./base'); const { readdirSync } = await import('node:fs')
  const f = (v: number, d = 2): string => v.toFixed(d)
  for (const n of process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('rec').filter((x) => x.endsWith('.v8')).map((x) => x.slice(0, -3))) {
    const r = load(n); console.log('##', n, 'P', Math.round(r.period), 'H', r.hubble)
    for (const g of r.list) if (g.established && g.count >= 8) { const a = factsOf(r, g); console.log(' ', a.name.padEnd(12), a.morph.padEnd(14), 'n', a.count, 'M', Math.round(a.mass), 'r50', f(a.r50, 0), 'r80', f(a.r80, 0), 'q', f(a.q), 'yng', f(a.young), 'age', f(a.ageMean, 0), 'gas', f(a.gas), 'Om', f(a.omega, 4), 'vos', f(a.vos), 'hot', f(a.hot), 'feed', f(a.feed, 3), 'hole', f(a.holeMass, 0), 'z', f(a.z), 'at', Math.round(a.cx), Math.round(a.cy)) }
  }
}
