/* How still the look's inputs are, frame to frame: raw, and eased the way the page would. */
import { load } from './base'; import { looksOf } from './look'; import { readdirSync } from 'node:fs'
const all = readdirSync('rec').filter((x) => x.endsWith('.v8')).map((x) => x.slice(0, -3)), t = (n: string) => Number(n.split('-').pop())
for (const [lab, groups] of [['saves, 2 s apart', ['settled-war', 'late', 'resettled']], ['fresh runs, 60 to 112 s apart, t > 1000', ['s1', 's2', 's3']]] as const) {
  const d: Record<string, number[]> = { R: [], disc: [], gas: [], gold: [], hot: [], bigdisc: [] }; let flips = 0, tot = 0, eflips = 0
  for (const g of groups) { const S = new Map<number, any[]>(); for (const n of all.filter((x) => x.startsWith(g + '-') && t(x) > (g[0] === 's' && g.length === 2 ? 1000 : 0)).sort((a, b) => t(a) - t(b))) for (const l of looksOf(load(n))) if (l.mass > 400) { const a = S.get(l.seed) ?? []; a.push({ ...l, t: t(n) }); S.set(l.seed, a) }
    for (const a of S.values()) { let e = a[0].disc, was = e > 0.35, ewas = was; for (let i = 1; i < a.length; i++) { for (const k of ['gas', 'gold', 'hot', 'disc']) d[k].push(Math.abs(a[i][k] - a[i - 1][k])); d.R.push(Math.abs(Math.log(a[i].R / a[i - 1].R))); const now = a[i].disc > 0.35; if (now !== was) flips++; was = now; tot++; e += (a[i].disc - e) * (1 - Math.exp(-(a[i].t - a[i - 1].t) / 90)); const en: boolean = ewas ? e > 0.25 : e > 0.5; if (en !== ewas) eflips++; ewas = en } } }
  console.log('==', lab, 'steps', tot, 'disc/ball flips raw', flips, 'eased 90 s + hysteresis', eflips)
  for (const k in d) { const v = d[k].sort((x, y) => x - y); if (v.length) console.log('  ', k.padEnd(6), 'median', v[v.length >> 1].toFixed(3), 'p90', v[Math.floor(v.length * 0.9)].toFixed(3), 'max', v[v.length - 1].toFixed(3)) }
}
/* how many galaxies are discs, by age of the universe */
const B = new Map<number, number[]>(); for (const n of all.filter((x) => /^s\d-/.test(x))) for (const l of looksOf(load(n))) if (l.mass > 400) { const k = Math.floor(t(n) / 600) * 600, a = B.get(k) ?? [0, 0, 0, 0]; a[0]++; if (l.disc > 0.35) a[1]++; else if (l.clump > 0.3) a[2]++; if (l.tail) a[3]++; B.set(k, a) }
for (const [k, a] of [...B].sort((x, y) => x[0] - y[0])) console.log('t', k, 'galaxies read', a[0], 'discs', (100 * a[1] / a[0]).toFixed(0) + '%', 'young clumpy', (100 * a[2] / a[0]).toFixed(0) + '%', 'balls', (100 * (a[0] - a[1] - a[2]) / a[0]).toFixed(0) + '%', 'with a partner near', (100 * a[3] / a[0]).toFixed(0) + '%')
/* the tracker's class over the same frames */
const M = new Map<string, number>(); let m = 0; for (const n of all.filter((x) => /^s\d-/.test(x))) for (const g of load(n).list) if (g.established && g.count >= 40) { M.set(g.morph, (M.get(g.morph) ?? 0) + 1); m++ } console.log('today class, 40+ stars', m, [...M].map(([k, v]) => k + ' ' + (100 * v / m).toFixed(1) + '%').join(', '))
