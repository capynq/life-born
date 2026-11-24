import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { haloStateOf } from './model'
import { NO_OWNER, ownersOf } from './owner'

function counted(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.Dust
}

/* Stars, remnants and gas inside each halo's r_t, each body counted once: overlapping halos split the bodies by the owner rule. */
export function runFacts(region: Region): void {
  const { records } = haloStateOf(region)
  const { bodies } = region
  const owners = ownersOf(region, records, 1, counted)
  const stellarMass = new Float64Array(records.length)
  const starCount = new Int32Array(records.length)
  const gasMass = new Float64Array(records.length)
  for (let i = 0; i < bodies.count; i++) {
    const k = owners[i]
    if (k === NO_OWNER) {
      continue
    }
    if (bodies.kind[i] === Kind.Dust) {
      gasMass[k] += bodies.mass[i]
    } else {
      stellarMass[k] += bodies.mass[i]
      starCount[k]++
    }
  }
  records.forEach((rec, k) => {
    if (bodies.indexOf(rec.anchorId) < 0) {
      return
    }
    rec.stellarMass = stellarMass[k]
    rec.starCount = starCount[k]
    rec.gasMass = gasMass[k]
  })
}

export const factsSystem: System = {
  id: 'halos.facts',
  phase: 'pre',
  order: -9,
  rateHz: 0.5,
  update(region: Region): void {
    runFacts(region)
  },
}
