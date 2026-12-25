import { CIV, STAGE } from './config'
import { effectOf } from './patterns'
import type { Civ, CivWorld } from './types'
import { STOCK_CAP, STOCK_START, VARS_HOME_P } from './vars'

export interface Trend {
  dK: number
  dP: number
}

const FLAT: Trend = { dK: 0, dP: 0 }

const bounded = (value: number, rate: number): number => ((value <= 0 && rate < 0) || (value >= 1 && rate > 0) ? 0 : rate)

/* Mean stock of each civ's lights, indexed by civ id (STOCK_START for one with none): one pass over the light table. Typed arrays, since the frame asks at every rebuild. */
export function meanStocks(w: CivWorld): Float64Array {
  const mean = new Float64Array(w.civs.length)
  const count = new Int32Array(w.civs.length)
  const t = w.lights
  for (let s = 0; s < t.count; s++) {
    mean[t.civ[s]] += t.stock[s]
    count[t.civ[s]]++
  }
  for (let id = 0; id < mean.length; id++) {
    mean[id] = count[id] === 0 ? STOCK_START : mean[id] / count[id]
  }
  return mean
}

/* Where driftStar is taking K and P now, per Myr: its rates, read without moving anything. Before the stars both sit at their home levels, so the trend is flat. */
export function trendOf(civ: Civ, meanStock: number): Trend {
  if (civ.stage !== STAGE.starfaring && civ.stage !== STAGE.inward) {
    return FLAT
  }
  const e = effectOf(civ.pattern, civ.phase)
  const size = civ.lights > 8 ? CIV.kSize * Math.log2(civ.lights / 8) : 0
  const gap = CIV.kTarget - size - civ.K
  const toward = Math.max(-CIV.kRate, Math.min(CIV.kRate, gap))
  const target = civ.stage === STAGE.inward ? VARS_HOME_P : Math.max(0, Math.min(1, meanStock / STOCK_CAP))
  return { dK: bounded(civ.K, toward + (e?.dK ?? 0)), dP: bounded(civ.P, (target - civ.P) / CIV.pRelaxMyr + (e?.dP ?? 0)) }
}
