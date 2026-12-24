import { STAR_GROWTH } from '../config'
import type { Galaxy } from '../galaxies/trackerTypes'
import { NO_MARKS, starMarks, type StarMarks } from '../render/rare/markBook'
import { restMarkLayer } from '../render/rare/markLayer'
import { stepNoiseSheet } from '../render/rare/noiseSheet'
import { motionStill, starTime } from '../render/starTime'
import type { SunFacts } from '../render/sunFacts'
import { Flag, Kind } from '../sim/bodies'
import { bowOf, breakupShare, impactDustOf, oblateAt, rankIn, sootOf, spinDiscOf } from '../systems/rareStars'
import { SPIN_DISC } from '../systems/rareStars.constants'
import { rotationNow } from '../systems/spin'
import type { FrameData } from '../worker/protocol'
import { FrameSweep } from './rare/frameSweep'
import { GasFlow, type Way } from './rare/gasFlow'
import { PEERS_LEAST, READ_EVERY_S, READ_SLICE_MS } from './rareReader.constants'
import { pairFactsAt } from './selfFocus'

export interface RareReaderDeps {
  seed: number
  /* Whether a star was let go when its partner blew up, as the names know it (names/bookTypes.ts, runawayFrom). */
  flung: (id: number) => boolean
  galaxies: () => readonly Pick<Galaxy, 'members'>[]
}

type Members = Galaxy['members']
type Facts = Pick<SunFacts, 'mass' | 'giant' | 'life' | 'omega'>

function ownMarks(star: Facts, metals: number): StarMarks {
  const disc = spinDiscOf(star.mass, star.omega, star.giant)
  return { ...NO_MARKS, disc, soot: sootOf(star.mass, star.giant, star.life, metals), oblate: disc > 0 ? oblateAt(breakupShare(star.mass, star.omega)) : 0 }
}

/* One look at every star of the universe: first at the gas and at the stars that were flung out, then at what each star wears and at how fast the others of their galaxies go. Both walks may take many frames. */
class Reading {
  readonly marks = new Map<number, StarMarks>()
  private readonly sweep = new FrameSweep<FrameData>()
  private readonly gas: GasFlow
  private readonly homes = new Map<Members, number[]>()
  private readonly flungOut = new Map<number, { home: Members; way: Way }>()
  private gathered = false

  constructor(private readonly deps: RareReaderDeps, period: number, private readonly bowed: ReadonlySet<number>) {
    this.gas = new GasFlow(period)
    this.sweep.begin()
  }

  step(frame: FrameData, budgetMs: number, now: () => number): boolean {
    if (!this.gathered) {
      if (!this.sweep.step(frame, this.gather, budgetMs, now)) {
        return false
      }
      this.gathered = true
      this.sweep.begin()
      if (budgetMs < Infinity) {
        return false
      }
    }
    if (!this.sweep.step(frame, this.read, budgetMs, now)) {
      return false
    }
    this.pickRunaways()
    return true
  }

  private readonly gather = (f: FrameData, i: number): boolean => {
    if (f.kind[i] === Kind.Dust) {
      this.gas.note({ x: f.x[i], y: f.y[i], vx: f.vx[i], vy: f.vy[i], mass: f.mass[i] })
    } else if (f.kind[i] === Kind.Star && f.pairStage[i] === 0 && this.deps.flung(f.id[i])) {
      const home = this.homeOf(f.id[i])
      if (home !== undefined) {
        this.homes.set(home, [])
      }
    }
    return false
  }

  private homeOf(id: number): Members | undefined {
    return this.deps.galaxies().find(({ members }) => members.has(id))?.members
  }

  private put(id: number, m: StarMarks): void {
    if (m.disc > 0 || m.soot > 0 || m.dust > 0) {
      this.marks.set(id, m)
    }
  }

  /* Most stars are nothing rare and are passed over by their mass alone. */
  private readonly read = (f: FrameData, i: number): boolean => {
    if (f.kind[i] !== Kind.Star || f.age[i] <= STAR_GROWTH.protostarAge) {
      return false
    }
    const id = f.id[i]
    this.time(f, i, id)
    const giant = (f.flags[i] & Flag.Giant) !== 0
    const dust = impactDustOf(f.sysHit[i], f.time)
    if (!giant && f.mass[i] < SPIN_DISC.least && dust === 0) {
      return false
    }
    const facts = pairFactsAt(this.deps.seed, f, i, undefined, false)
    if (facts !== null) {
      const [a, b] = facts.suns
      this.put(a.id, a.dwarf ? { ...NO_MARKS } : { ...ownMarks(a, f.z[i]), dust })
      this.put(b.id, b.dwarf ? { ...NO_MARKS } : ownMarks(b, f.z[i]))
      return true
    }
    const { omega } = rotationNow(Kind.Star, f.mass[i], f.age[i], f.life[i], f.rot[i], f.rotAge[i])
    this.put(id, { ...ownMarks({ mass: f.mass[i], giant, life: f.life[i], omega }, f.z[i]), dust })
    return true
  }

  /* How fast a star goes, where a runaway of its galaxy is to be held against it. */
  private time(f: FrameData, i: number, id: number): void {
    for (const [home, speeds] of this.homes) {
      if (!home.has(id)) {
        continue
      }
      const way = this.gas.through(f.x[i], f.y[i], f.vx[i], f.vy[i])
      if (way !== null) {
        speeds.push(way.speed)
        if (f.pairStage[i] === 0 && this.deps.flung(id)) {
          this.flungOut.set(id, { home, way })
        }
      }
      return
    }
  }

  private pickRunaways(): void {
    for (const speeds of this.homes.values()) {
      speeds.sort((a, b) => a - b)
    }
    for (const [id, { home, way }] of this.flungOut) {
      const speeds = this.homes.get(home) ?? []
      const bow = speeds.length < PEERS_LEAST ? 0 : bowOf(way.speed, rankIn(speeds, way.speed), this.bowed.has(id))
      if (bow > 0) {
        this.marks.set(id, { ...(this.marks.get(id) ?? NO_MARKS), bow, speed: way.speed, bowX: way.x, bowY: way.y })
      }
    }
  }
}

/* What every star of a frame wears, by the id its surface is made from, read in one go. */
export function readMarks(deps: RareReaderDeps, frame: FrameData, bowed: ReadonlySet<number> = new Set()): Map<number, StarMarks> {
  const reading = new Reading(deps, frame.period, bowed)
  reading.step(frame, Infinity, () => 0)
  return reading.marks
}

/* Tells the book of marks what each star is now (LB-144), about once a second and a slice a frame, and moves what shows there by the stars' own clock. Nothing is read before the noise they are drawn with is made. */
export class RareReader {
  private readAt = Number.NEGATIVE_INFINITY
  private lastTime = Number.NEGATIVE_INFINITY
  private reading: Reading | null = null
  private bowed = new Set<number>()

  constructor(private readonly deps: RareReaderDeps, private readonly now: () => number = () => performance.now()) {}

  step(frame: FrameData, realTime: number): void {
    restMarkLayer()
    if (!stepNoiseSheet()) {
      return
    }
    if (frame.time < this.lastTime) {
      starMarks.clear()
      this.bowed.clear()
      this.reading = null
      this.readAt = Number.NEGATIVE_INFINITY
    }
    this.lastTime = frame.time
    if (this.reading === null && realTime - this.readAt >= READ_EVERY_S) {
      this.readAt = realTime
      this.reading = new Reading(this.deps, frame.period, this.bowed)
    }
    if (this.reading?.step(frame, READ_SLICE_MS, this.now) === true) {
      const { marks } = this.reading
      this.reading = null
      this.bowed = new Set([...marks].filter(([, m]) => m.bow > 0).map(([id]) => id))
      starMarks.aim(marks)
    }
    starMarks.step(starTime(realTime), motionStill())
  }
}
