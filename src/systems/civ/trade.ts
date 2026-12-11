import { CIV, LIGHT_FLAG, SALT, SWARM } from './config'
import { unit } from './draws'
import { flipLight } from './hooks'
import { visitSwarm } from './swarm'
import { STOCK_CAP, STOCK_SHORT } from './vars'
import type { CivWorld } from './types'
import { curveOf, emit } from './world'

const K = CIV.links
const STEP_YEARS = 2_500_000 / 27
const STEP_MYR = STEP_YEARS / 1e6
const MAX_FLOW = 0.5
const FLOW_AVG = 0.25
const FLOW_FLOOR = 1e-14

/* A running average that has faded to nothing is zero, so quiet links hold no denormals. */
function settled(flow: number): number {
  return flow < FLOW_FLOOR && flow > -FLOW_FLOOR ? 0 : flow
}

/* The step tier (design 2.5 and 2.6, LB-29 section 8): light p updates on steps where (step + seqKey) mod p is 0, rates scaled by p; link e = seqKey x K + k updates where e mod c equals step mod c. Share grows logistically, the light's swarm is brought up to date (swarm.ts), stock gains rich x (1 + bonus x swarm) and pays use, links move flow x gap (each visit also folds its transfer, per year of the visit interval, into the link's running average, a quarter weight a visit, in `flow`), and a border link with exactly one short side may flip the other light (A17). Per-civ sums feed the civ tier. */
export function stepLights(w: CivWorld, step: number, year: number): void {
  const t = w.lights
  const n = t.count
  if (n === 0) {
    return
  }
  const { p, c } = curveOf(w).get(n, t.linkCount)
  const dMyr = p * STEP_MYR
  const grow = Math.exp(-dMyr / CIV.shareFold)
  const civs = w.civs
  for (let s = 0; s < n; s++) {
    if (p > 1 && (step + t.seqKey[s]) % p !== 0) {
      continue
    }
    const civ = civs[t.civ[s]]
    const sh = t.share[s]
    t.share[s] = sh / (sh + (1 - sh) * grow)
    const light = t.light[s]
    const was = t.swarm[light]
    const swarm = visitSwarm(civ, t, s, light, year)
    if (was < SWARM.half && swarm >= SWARM.half) {
      emit(w, 'swarmHalf', civ.id, year, light)
    }
    let stock = t.stock[s] + (t.rich[s] * (1 + SWARM.bonus * swarm) - CIV.use * civ.useMul) * dMyr
    stock = stock < 0 ? 0 : stock > STOCK_CAP ? STOCK_CAP : stock
    t.stock[s] = stock
    const short = stock < STOCK_SHORT
    t.flags[s] = short ? t.flags[s] | LIGHT_FLAG.short : t.flags[s] & ~LIGHT_FLAG.short
    civ.accN++
    civ.accStock += stock
    if (short) {
      civ.accShort++
    }
    const o = s * K
    civ.accLinks += (t.links[o] >= 0 ? 1 : 0) + (t.links[o + 1] >= 0 ? 1 : 0) + (t.links[o + 2] >= 0 ? 1 : 0) + (t.links[o + 3] >= 0 ? 1 : 0)
  }
  const r = step % c
  const visitYears = c * STEP_YEARS
  let flips: number[] | null = null
  for (let s = 0; s < n; s++) {
    const base = t.seqKey[s] * K
    for (let k = 0; k < K; k++) {
      const j = t.links[s * K + k]
      if (j < 0 || (base + k) % c !== r) {
        continue
      }
      const at = s * K + k
      const sj = t.slotOf[j]
      if (sj < 0) {
        t.flow[at] = 0
        continue
      }
      const ci = t.civ[s]
      const cj = t.civ[sj]
      let f: number
      if (ci === cj) {
        const civ = civs[ci]
        if (civ.tradeCut === 1) {
          t.flow[at] = settled(t.flow[at] * (1 - FLOW_AVG))
          continue
        }
        f = Math.min(MAX_FLOW, CIV.flow * civ.flowMul) * (t.stock[s] - t.stock[sj])
      } else {
        f = CIV.flow * (t.stock[s] - t.stock[sj])
        const shortI = t.stock[s] < STOCK_SHORT
        if (shortI !== t.stock[sj] < STOCK_SHORT) {
          const taker = shortI ? ci : cj
          const chance = CIV.conflict * (civs[taker].take === 1 ? CIV.takeMul : 1)
          if (unit(w.seed, w.graph.sys[t.light[s]], year, SALT.conflict + k) < chance) {
            flips ??= []
            flips.push(shortI ? j : t.light[s], taker)
          }
        }
      }
      t.flow[at] = settled(t.flow[at] + (f / visitYears - t.flow[at]) * FLOW_AVG)
      t.stock[s] -= f
      t.stock[sj] += f
    }
  }
  if (flips !== null) {
    for (let i = 0; i < flips.length; i += 2) {
      flipLight(w, flips[i], flips[i + 1], year)
    }
  }
}
