import type { Region } from '../src/engine/region'
import type { StarExitRecord, StarLedger } from '../src/features/starLedger'
import { Kind } from '../src/sim/bodies'

export const ESTABLISHED_AGE = 60
export const PASS_RADII: readonly number[] = [2, 5, 10]
export const PASS_RADIUS_5 = 1
const HYSTERESIS = 1.5
const TRACK_LIMIT = HYSTERESIS * PASS_RADII[PASS_RADII.length - 1]

export interface StarSample {
  id: number
  age: number
  mass: number
  x: number
  y: number
}

export interface SurvivalRecord {
  seed: number
  duration: number
  exits: StarExitRecord[]
  checks: { starStar: number; blackHole: number; absorbed: number; oldAge: number }
  passes: number[]
  exposure: number
  passedStars5: number[]
  alive: StarSample[]
  alive600: StarSample[]
}

export function survivalOf(
  seed: number,
  region: Region,
  ledger: StarLedger,
  probe: PassProbe,
  alive600: StarSample[],
): SurvivalRecord {
  return {
    seed,
    duration: region.time,
    exits: ledger.starExits,
    checks: {
      starStar: ledger.starStarRemovals,
      blackHole: ledger.blackHoleAbsorbed,
      absorbed: ledger.otherRemovals,
      oldAge: ledger.deathWhiteDwarf + ledger.deathNeutronStar + ledger.deathBlackHole,
    },
    passes: probe.passes,
    exposure: probe.exposure,
    passedStars5: [...probe.passedStars5],
    alive: starsAt(region),
    alive600,
  }
}

function isMassive(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.BlackHole
}

export function starsAt(region: Region): StarSample[] {
  const { bodies } = region
  const stars: StarSample[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Star) {
      stars.push({ id: bodies.id[i], age: bodies.age[i], mass: bodies.mass[i], x: bodies.x[i], y: bodies.y[i] })
    }
  }
  return stars
}

export class PassProbe {
  readonly passes: number[] = PASS_RADII.map(() => 0)
  readonly passedStars5 = new Set<number>()
  exposure = 0
  private inside = new Map<string, number>()

  constructor(private readonly sampleSeconds: number) {}

  sample(region: Region): void {
    const { bodies } = region
    const massive: number[] = []
    const established: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      const kind = bodies.kind[i]
      if (!isMassive(kind)) {
        continue
      }
      massive.push(i)
      if (kind === Kind.Star && bodies.age[i] >= ESTABLISHED_AGE) {
        established.push(i)
      }
    }
    this.exposure += established.length * this.sampleSeconds
    const next = new Map<string, number>()
    for (const e of established) {
      const eId = bodies.id[e]
      for (const m of massive) {
        if (m === e) {
          continue
        }
        const mId = bodies.id[m]
        const mEstablished = bodies.kind[m] === Kind.Star && bodies.age[m] >= ESTABLISHED_AGE
        if (mEstablished && mId < eId) {
          continue
        }
        const d = Math.hypot(bodies.x[m] - bodies.x[e], bodies.y[m] - bodies.y[e])
        if (d > TRACK_LIMIT) {
          continue
        }
        const key = mId < eId ? `${mId}:${eId}` : `${eId}:${mId}`
        const prev = this.inside.get(key) ?? 0
        let bits = 0
        PASS_RADII.forEach((r, k) => {
          const bit = 1 << k
          const wasInside = (prev & bit) !== 0
          if (d <= r) {
            if (!wasInside) {
              this.passes[k]++
              if (k === PASS_RADIUS_5) {
                this.passedStars5.add(eId)
                if (mEstablished) {
                  this.passedStars5.add(mId)
                }
              }
            }
            bits |= bit
          } else if (wasInside && d <= HYSTERESIS * r) {
            bits |= bit
          }
        })
        if (bits !== 0) {
          next.set(key, bits)
        }
      }
    }
    this.inside = next
  }
}
