/* Share of time each variant would be on screen, by the rules proposed, in real runs. */
import { SimHost } from '../../fastage/tree/src/worker/simHost'
import { Kind } from './src/sim/bodies'
import { rotationNow, eddingtonRatio } from './src/systems/spin'
import { holeFeed, decayedFeed } from './src/features/stellarSpin'
import { fillHoleStates } from './src/features/smbh'
import { wrapDelta } from './src/sim/period'
const seed = Number(process.env.SEED ?? 1), dur = 2000
const host: any = new SimHost({ seed, threads: 0 }); host.handle({ type: 'command', command: { type: 'bang' } })
const r = host.region, b = r.bodies, torn = new Map<number, number>(), blow = new Map<number, number>(), nj = { jet: 0, wind: 0, jetCentral: 0 }, st = new Uint8Array(20000)
r.events.on('blackHoleCapture', (e: any) => { if (e.tidal) torn.set(e.holeId, r.epochTime()) })
r.events.on('blackHoleJet', (e: any) => { nj.jet++; const i = b.indexOf(e.id); fillHoleStates(r, st); if (st[i] !== 3) nj.jetCentral++; blow.set(e.id, r.epochTime()) })
r.events.on('quasarWind', (e: any) => { nj.wind++; blow.set(e.holeId, r.epochTime()) })
const H: Record<string, number> = {}, add = (k: string): void => { H[k] = (H[k] ?? 0) + 0.5 }, meals: any[] = []
let next = 1; const seen = new Map<number, number>(); const spun = new Map<number, any>()
while (r.epochTime() < dur) {
  r.step(); const now = r.epochTime(); if (now < next) continue; next += 0.5; fillHoleStates(r, st)
  const feed = holeFeed(r), P = r.period()?.size ?? 0; let any = 0
  for (let i = 0; i < b.count; i++) {
    const k = b.kind[i], id = b.id[i]
    if (k === Kind.BlackHole) {
      any++; const m = b.mass[i], l = eddingtonRatio(decayedFeed(feed, id, r.time), m), stellar = st[i] === 3; let bound = false
      if (stellar) for (let j = 0; j < b.count && !bound; j++) { if (b.kind[j] !== Kind.Star) continue; const dx = P ? wrapDelta(b.x[j] - b.x[i], P) : b.x[j] - b.x[i], dy = P ? wrapDelta(b.y[j] - b.y[i], P) : b.y[j] - b.y[i], d = Math.hypot(dx, dy); if (d > 2 * (b.radius[i] + b.radius[j])) continue; if (0.5 * ((b.vx[j] - b.vx[i]) ** 2 + (b.vy[j] - b.vy[i]) ** 2) < 3.3 * (m + b.mass[j]) / Math.sqrt(d * d + 256)) bound = true }
      const t = now - (torn.get(id) ?? -99), w = now - (blow.get(id) ?? -99)
      const c = t < 8 ? 'torn' : !stellar && w < 8 && l >= 1e-4 ? 'jets' : l >= 1e-4 && bound ? 'companion' : l >= 0.01 ? 'feeding' : l >= 1e-4 ? 'sipping' : 'quiet'
      add('A ' + c); for (const [k2, hold, lo] of [['B', 4, 0.01], ['C', 3, 0.03], ['D', 6, 0.03]] as const) { const cc = t < 8 ? 'torn' : !stellar && w < hold && l >= lo ? 'jets' : l >= 1e-4 && bound ? 'companion' : l >= 0.01 ? 'feeding' : l >= 1e-4 ? 'sipping' : 'quiet'; add(k2 + ' ' + cc) }
    } else if (k === Kind.NeutronStar) {
      const q = rotationNow(8, b.mass[i], b.age[i], 0, b.rot[i], b.rotAge[i]); const c = b.mass[i] > 4.201 && q.pulsar ? 'spun up' : b.age[i] < 4 ? 'newborn' : b.progenitor[i] >= 50 && b.age[i] < 60 ? 'magnetar' : q.pulsar ? 'pulsar' : b.age[i] < 300 ? 'quiet warm' : 'quiet old'
      add('ns ' + c); if (c === 'spun up' && !spun.has(id)) spun.set(id, { m: +b.mass[i].toFixed(2), P: +q.periodS.toPrecision(2), age: +b.age[i].toFixed(0), at: +now.toFixed(0) })
      seen.set(id, b.progenitor[i])
    }
  }
  if (any) add('universe has hole')
}
console.log('seed', seed, JSON.stringify(nj), 'ns born', seen.size, 'heavy>=50', [...seen.values()].filter((p) => p >= 50).length, 'spun', JSON.stringify([...spun.values()])); console.log(JSON.stringify(H))
