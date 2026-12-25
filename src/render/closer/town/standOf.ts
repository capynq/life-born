import type { Layers } from '../layers'
import type { CloserCity } from '../types'
import { greenOf } from '../ruin/decay'
import { reachOf, type Stand } from './stand'

/* Fields and woods draw back from a growing town in steps of so many units, so one new house does not move them. */
const REACH_STEP = 6

/* What the layers of a city say stands on the lots of its plan, lived in or left. */
export function standOf(city: CloserCity, plan: { count: number; d: Float32Array }, layers: Layers, count = layers.peak): Stand {
  const n = Math.min(count, plan.count)
  const was = Math.max(city.eraNow, city.fallEra)
  return { family: city.family, era: city.eraNow, was, cause: city.cause, green: greenOf(city.ruinAge, was), peopled: Math.min(n, layers.now), gravity: city.gravity, count: n, reach: Math.ceil(reachOf(plan, n) / REACH_STEP) * REACH_STEP, status: layers.status, eras: layers.era, rise: layers.rise }
}
