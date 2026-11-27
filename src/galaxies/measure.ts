import { Kind } from '../sim/bodies'
import { effectiveSpec, hostCut, hostForming, hostMask, hostSystemId, hostsSystem, hostTraits, presentPlanets, systemOfStar, type SystemSpec } from '../systems'
import { pairAt } from '../systems/pairDisplay'
import { hostClimate } from '../systems/handRows'
import { specFor } from '../systems/specMemo'
import { isStellar, massWeight, type GalaxySource } from './cluster'
import { nearImage } from '../render/period'
import { LIGHT_STARS, centralHoleSuns, massSuns, pairSuns } from '../ui/massScale'
import { isCentralHoleState } from './haloRows'
import { ageHost, hostTimeOf, summarizeSystem } from '../systems/habitability'

export interface LiveGalaxy {
  present: number
  x: number
  y: number
  vx: number
  vy: number
  stellarMass: number
  galaxySuns: number
  nonHoleMass: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  blackHoles: number
  age: number
  planets: number
  habitable: number
}

interface SystemMemo {
  sysId: number
  spec: SystemSpec
  mass: number
  mask: number
  cut: number
  forming: number
  traits: number
  climate: number
  planets: number
  lum: number
  habitable: number
  worlds: readonly number[]
}

const MEMO_LIMIT = 4096
const NO_WORLDS: readonly number[] = []

type FlaggedSource = GalaxySource & { flags?: ArrayLike<number> }

export function emptyLive(): LiveGalaxy {
  return {
    present: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    stellarMass: 0,
    galaxySuns: 0,
    nonHoleMass: 0,
    stars: 0,
    whiteDwarfs: 0,
    neutronStars: 0,
    blackHoles: 0,
    age: 0,
    planets: 0,
    habitable: 0,
  }
}

export class LiveMeasure {
  private readonly memo = new Map<number, SystemMemo>()

  constructor(private readonly worldSeed: number) {}

  /* The habitable slots of a star as the last measure counted them into the galaxy's HABITABLE WORLDS: the same host set and the same predicate and instant, so a reading kept against these slots can never exceed that count. */
  habitableSlotsOf(starId: number): readonly number[] {
    return this.memo.get(starId)?.worlds ?? NO_WORLDS
  }

  measure(source: GalaxySource, members: ReadonlySet<number>, out: LiveGalaxy): LiveGalaxy | null {
    out.present = 0
    out.stellarMass = 0
    out.galaxySuns = 0
    out.nonHoleMass = 0
    out.stars = 0
    out.whiteDwarfs = 0
    out.neutronStars = 0
    out.blackHoles = 0
    out.age = 0
    out.planets = 0
    out.habitable = 0
    let weight = 0
    let sx = 0
    let sy = 0
    let svx = 0
    let svy = 0
    const period = source.period ?? 0
    let refX = 0
    let refY = 0
    for (let i = 0; i < source.count; i++) {
      const id = source.id[i]
      const kind = source.kind[i]
      if (!members.has(id) || !isStellar(kind)) {
        continue
      }
      const mass = source.mass[i]
      const w = massWeight(mass)
      if (out.present === 0) {
        refX = source.x[i]
        refY = source.y[i]
      }
      out.present++
      weight += w
      sx += w * nearImage(source.x[i], refX, period)
      sy += w * nearImage(source.y[i], refY, period)
      svx += w * source.vx[i]
      svy += w * source.vy[i]
      out.stellarMass += mass
      if (kind !== Kind.BlackHole) {
        out.nonHoleMass += mass
      }
      if (kind === Kind.Star) {
        const pair = pairAt(this.worldSeed, source, i, id)
        out.galaxySuns += LIGHT_STARS * (pair === null ? massSuns(kind, mass) : pairSuns(pair).a + pairSuns(pair).b)
        out.stars++
        out.age = Math.max(out.age, source.age[i])
        const memo = this.systemOf(source, i, id, mass)
        out.planets += memo.planets
        out.habitable += memo.habitable
      } else if (kind === Kind.WhiteDwarf) {
        out.galaxySuns += LIGHT_STARS * massSuns(kind, mass)
        out.whiteDwarfs++
        if (hostsSystem(kind, source.sysId === undefined ? -1 : source.sysId[i])) {
          out.planets += presentPlanets(specFor(this.worldSeed, hostSystemId(source, i)).planets, hostMask(source, i), hostCut(source, i), hostForming(source, i)).length
        }
      } else if (kind === Kind.NeutronStar) {
        out.galaxySuns += LIGHT_STARS * massSuns(kind, mass)
        out.neutronStars++
      } else if (kind === Kind.BlackHole) {
        out.galaxySuns += isCentralHoleState(source.holeState?.[i]) ? centralHoleSuns(mass) : LIGHT_STARS * massSuns(kind, mass)
        out.blackHoles++
      }
    }
    if (out.present === 0) {
      return null
    }
    out.x = sx / weight
    out.y = sy / weight
    out.vx = svx / weight
    out.vy = svy / weight
    return out
  }

  private systemOf(source: FlaggedSource, index: number, starId: number, mass: number): SystemMemo {
    const sysId = hostSystemId(source, index)
    const mask = hostMask(source, index)
    const cut = hostCut(source, index)
    const forming = hostForming(source, index)
    const traits = hostTraits(source, index)
    const climate = hostClimate(source, index)
    const host = ageHost(mass, pairAt(this.worldSeed, source, index, starId), hostTimeOf(source, index))
    const pair = host.pair
    const lum = pair === null ? 0 : pair.lum
    const cached = this.memo.get(starId)
    if (cached !== undefined && cached.sysId === sysId && cached.mass === host.mass && cached.mask === mask && cached.cut === cut && cached.forming === forming && cached.traits === traits && cached.climate === climate && cached.lum === lum) {
      return cached
    }
    if (this.memo.size >= MEMO_LIMIT) {
      this.memo.clear()
    }
    const spec = cached !== undefined && cached.sysId === sysId ? cached.spec : systemOfStar(this.worldSeed, sysId)
    const summary = summarizeSystem(effectiveSpec(spec, traits, climate), host.mass, mask, cut, pair, forming)
    const entry: SystemMemo = { sysId, spec, mass: host.mass, mask, cut, forming, traits, climate, planets: presentPlanets(spec.planets, mask, cut, forming).length, lum, habitable: summary.habitable, worlds: summary.worlds ?? NO_WORLDS }
    this.memo.set(starId, entry)
    return entry
  }
}
