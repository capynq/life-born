import type { Galaxy } from '../../galaxies/trackerTypes'
import { isCentralHoleState } from '../../galaxies/haloRows'
import { COMPANION_SALT } from '../../render/pairs'
import { starMarks } from '../../render/rare/markBook'
import { areTouching } from '../../render/touchingShape'
import { cappedSpec } from '../../systems/ceiling'
import { Flag, Kind } from '../../sim/bodies'
import { ageHost, habitabilityLight, hostTimeOf, slotStateOf } from '../../systems/habitability'
import { hostClimate } from '../../systems/handRows'
import { hostCeiling, hostCut, hostForming, hostMask, hostsSystem, hostSystemId, hostTraits } from '../../systems/lost'
import { livingIsB, pairAt, type PairDisplay } from '../../systems/pairDisplay'
import { specFor } from '../../systems/specMemo'
import type { RareKind } from '../../ui/rareKinds.constants'
import type { FrameData } from '../../worker/protocol'
import { FrameSweep } from './frameSweep'
import { RARE_KINDS, type LoneEntry, type PairEntry, type RareBody, type StarEntry, type StarSeen, type WorldEntry } from './rareKinds'

export type RareLists = ReadonlyMap<RareKind, readonly RareBody[]>

const STARS = RARE_KINDS.filter((e): e is StarEntry => e.of === 'star')
const PAIRS = RARE_KINDS.filter((e): e is PairEntry => e.of === 'pair')
const WORLDS = RARE_KINDS.filter((e): e is WorldEntry => e.of === 'world')
const LOST = RARE_KINDS.filter((e): e is LoneEntry => e.of === 'lost')
const HOLES = RARE_KINDS.filter((e): e is LoneEntry => e.of === 'hole')

/* One look at every body of the universe for the rare ones, a slice a frame. */
export class RareCensus {
  readonly lists = new Map<RareKind, RareBody[]>()
  private readonly sweep = new FrameSweep<FrameData>()
  private x = 0
  private y = 0

  constructor(private readonly seed: number, private readonly galaxies: () => readonly Pick<Galaxy, 'members'>[]) {
    this.sweep.begin()
  }

  step(frame: FrameData, budgetMs: number, now: () => number): boolean {
    return this.sweep.step(frame, this.look, budgetMs, now)
  }

  private add(kind: RareKind, id: number, planet: number | null = null, sun: 0 | 1 | null = null): void {
    const body = { id, planet, sun, x: this.x, y: this.y }
    const list = this.lists.get(kind)
    if (list === undefined) {
      this.lists.set(kind, [body])
    } else {
      list.push(body)
    }
  }

  private readonly look = (f: FrameData, i: number): boolean => {
    const id = f.id[i]
    const kind = f.kind[i]
    this.x = f.x[i]
    this.y = f.y[i]
    if (kind === Kind.Planet && (f.flags[i] & Flag.Rogue) !== 0) {
      this.alone(LOST, id)
    } else if (kind === Kind.BlackHole && !isCentralHoleState(f.holeState[i])) {
      const galaxies = this.galaxies()
      if (galaxies.length > 0 && !galaxies.some(({ members }) => members.has(id))) {
        this.alone(HOLES, id)
      }
    }
    if (!hostsSystem(kind, f.sysId[i])) {
      return false
    }
    const pair = pairAt(this.seed, f, i, id)
    if (kind === Kind.Star) {
      this.stars(f, i, pair)
    }
    this.worlds(f, i, pair)
    return true
  }

  private alone(entries: readonly LoneEntry[], id: number): void {
    for (const entry of entries) {
      if (entry.is(id)) {
        this.add(entry.kind, id)
      }
    }
  }

  private stars(f: FrameData, i: number, pair: PairDisplay | null): void {
    const id = f.id[i]
    const giant = (f.flags[i] & Flag.Giant) !== 0
    if (pair === null) {
      this.star({ id, mass: f.mass[i], giant, paired: false, marks: starMarks.of(id) }, id, null)
      return
    }
    for (const entry of PAIRS) {
      if (entry.is(pair)) {
        this.add(entry.kind, id)
      }
    }
    /* Neither of two that share a skin shows anything of its own. */
    if (areTouching(pair)) {
      return
    }
    const dead = livingIsB(pair)
    if (!dead) {
      this.star({ id, mass: pair.mA, giant, paired: true, marks: starMarks.of(id) }, id, 0)
    }
    this.star({ id: id ^ COMPANION_SALT, mass: pair.mB, giant: giant && dead, paired: true, marks: starMarks.of(id ^ COMPANION_SALT) }, id, 1)
  }

  private star(seen: StarSeen, id: number, sun: 0 | 1 | null): void {
    for (const entry of STARS) {
      if (entry.is(seen)) {
        this.add(entry.kind, id, null, sun)
      }
    }
  }

  private worlds(f: FrameData, i: number, pair: PairDisplay | null): void {
    const spec = cappedSpec(specFor(this.seed, hostSystemId(f, i)), hostCeiling(f, i))
    if (spec.planets.length === 0) {
      return
    }
    const host = ageHost(f.mass[i], pair, hostTimeOf(f, i))
    const light = habitabilityLight(host.mass, host.pair)
    const [mask, cut, forming, traits, climate] = [hostMask(f, i), hostCut(f, i), hostForming(f, i), hostTraits(f, i), hostClimate(f, i)]
    const starMass = pair === null ? f.mass[i] : pair.lightMass
    const told = new Set<RareKind>()
    for (const planet of spec.planets) {
      const state = slotStateOf(planet, light, mask, cut, forming, pair, traits, climate)
      if (state === null) {
        continue
      }
      const seen = { planet, state, starMass, hostMass: f.mass[i], dead: f.kind[i] === Kind.WhiteDwarf, pair }
      for (const entry of WORLDS) {
        if (!(entry.once && told.has(entry.kind)) && entry.is(seen)) {
          told.add(entry.kind)
          this.add(entry.kind, f.id[i], planet.index)
        }
      }
    }
  }
}
