/* How often each kind of hole and neutron star exists in real runs: every 0.5 game-s, what the page's frame columns would say. */
import { SimHost } from '../../fastage/tree/src/worker/simHost'
import { Kind } from './src/sim/bodies'
import { rotationNow, eddingtonRatio } from './src/systems/spin'
import { holeFeed, decayedFeed } from './src/features/stellarSpin'
import { jetDue } from './src/features/blackHoleJets'
import { wrapDelta } from './src/sim/period'
const seed = Number(process.env.SEED ?? 1), dur = Number(process.env.DUR ?? 1500)
const host: any = new SimHost({ seed, threads: 0 }); host.handle({ type: 'command', command: { type: 'bang' } })
const r = host.region, b = r.bodies
const cap: any[] = [], died: any[] = []; let jets = 0, winds = 0, meals = 0
r.events.on('blackHoleCapture', (e: any) => cap.push([r.epochTime().toFixed(1), e.holeId, +e.mass.toFixed(1), e.tidal, +b.mass[b.indexOf(e.holeId)]?.toFixed(0)]))
r.events.on('starDied', (e: any) => { if (e.end !== 'whiteDwarf') died.push([r.epochTime().toFixed(0), e.end, +e.mass.toFixed(1), e.remnantId]) })
r.events.on('blackHoleJet', () => jets++); r.events.on('quasarWind', () => winds++)
r.events.on('holesMerged', (e: any) => console.log('holesMerged', r.epochTime().toFixed(0), JSON.stringify(e))); r.events.on('compactAbsorbed', (e: any) => console.log('compactAbsorbed', r.epochTime().toFixed(0), e.keepKind, e.lostKind)); r.events.on('remnantCollapsed', () => console.log('remnantCollapsed'))
const H: Record<string, number> = {}, add = (k: string): void => { H[k] = (H[k] ?? 0) + 1 }
const ns = new Map<number, any>(); let t0 = performance.now(), next = 1
while (r.epochTime() < dur) {
  r.step(); if (r.epochTime() < next) continue; next += 0.5
  const feed = holeFeed(r), P = r.period()?.size ?? 0
  for (let i = 0; i < b.count; i++) {
    const k = b.kind[i]
    if (k === Kind.BlackHole) {
      const id = b.id[i], m = b.mass[i], l = eddingtonRatio(decayedFeed(feed, id, r.time), m), size = m < 100 ? 'stellar' : 'central'
      add(size); add(size + (l >= 0.1 ? ' hot' : l >= 0.01 ? ' thin' : l >= 1e-4 ? ' flow' : ' quiet')); if (jetDue(r, id)) add(size + ' jetdue')
      let bound = 0; for (let j = 0; j < b.count; j++) { if (b.kind[j] !== Kind.Star) continue; const dx = P ? wrapDelta(b.x[j] - b.x[i], P) : b.x[j] - b.x[i], dy = P ? wrapDelta(b.y[j] - b.y[i], P) : b.y[j] - b.y[i], d = Math.hypot(dx, dy); if (d > 1.5 * (b.radius[i] + b.radius[j])) continue; const v2 = (b.vx[j] - b.vx[i]) ** 2 + (b.vy[j] - b.vy[i]) ** 2; if (0.5 * v2 - 3.3 * (m + b.mass[j]) / Math.sqrt(d * d + 256) < 0) bound++ }
      if (bound) add(size + ' boundstar')
    } else if (k === Kind.NeutronStar) {
      const id = b.id[i], q = rotationNow(8, b.mass[i], b.age[i], 0, b.rot[i], b.rotAge[i]); add('ns'); if (q.pulsar) add('ns pulsar'); if (b.age[i] < 3) add('ns new'); if (b.age[i] < 100 && !q.pulsar) add('ns warm<100')
      let e = ns.get(id); if (!e) { e = { P0: (6.283 / Math.abs(b.rot[i])).toFixed(3), prog: b.progenitor[i].toFixed(1), v: Math.hypot(b.vx[i], b.vy[i]).toFixed(1), on: 0, life: 0, m: b.mass[i] }; ns.set(id, e) } if (q.pulsar) e.on += 0.5; e.life = b.age[i].toFixed(0); if (b.mass[i] !== e.m) add('ns gained mass')
    }
  }
}
console.log('seed', seed, 'wall s', ((performance.now() - t0) / 1000).toFixed(0), 'samples', (dur * 2)); console.log(H); console.log('jets', jets, 'winds', winds); console.log('captures', cap.length, JSON.stringify(cap.slice(-40))); console.log('died', died.length, JSON.stringify(died.slice(0, 60))); console.log('NS', JSON.stringify([...ns.values()]))
const m2: number[] = []; for (let i = 0; i < b.count; i++) if (b.kind[i] === 3) m2.push(+b.mass[i].toFixed(1)); console.log('holes at end', m2.join(' '))
