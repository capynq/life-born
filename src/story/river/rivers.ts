import type { Screen } from '../base/screen'
import { hash, TAU } from '../base/math'
import type { Blow, By } from '../force/force'
import type { GroundKey } from '../hands/finds'
import type { Puffs } from '../land/craft/puffs'
import { FORE, MIDDLE } from '../land/ground/ground.constants'
import type { Ground } from '../land/ground/ground'
import type { Cell, Here, Standing } from '../land/here'
import { FIRE } from '../land/land.constants'
import type { Patch } from '../land/view/groundView'
import { Arm, besideWay } from './answer/arm'
import { Earth } from './answer/earth'
import { Ice } from './answer/ice'
import { Steam } from './answer/steam'
import { Stone } from './answer/stone'
import { FLOODS } from './folk/shores.constants'
import type { RiverBook, Told } from './keep/book'
import { isWithin, outOf, shortOf, type Course, type Pool, type Rolled } from './keep/course'
import type { Run, World } from './keep/log'
import { seenFrom } from './keep/seenFrom'
import { stillOf } from './keep/still'
import { paintStream } from './paint/paintRiver'
import { paintStone } from './paint/paintStone'
import { Signs } from './paint/signs'
import { ARMS, FURROW, ICE, KEEP, LEADS, PLUG, RUN, SOAK, SPRAY, TARN } from './river.constants'
import { Brush } from './run/brush'
import { Drain } from './run/drain'
import { Soak } from './run/soak'
import { Stream, type Bed, type Bend } from './run/stream'
import { Tarn } from './run/tarn'

/* One that runs, and what is written of it. */
interface Live {
  s: Stream
  by: By
  pond: number
  /* The lake it came out of, as far as that has run out. */
  lake: Pool | null
  run: Run | null
}

const far = (a: Cell, b: Cell): number => Math.hypot(a.col - b.col, (a.row - b.row) / FORE)

/* All water that was set free on a ground, and what sets it free. */
export class Rivers {
  /* Those that were set free since this ground was made; and the ways of those that were made with it. */
  readonly live: Live[] = []
  private still: Bend[][] = []
  readonly ice: Ice
  private readonly steam: Steam
  private earth: Earth
  stone: Stone | null = null
  private tarn: Tarn | null = null
  /* What tells of the lake from afar, and the stones that have come to rest. */
  private signs: Signs | null = null
  private rolled: Rolled[] = []
  bed: (Bed & { soak: Soak }) | null = null
  private key: GroundKey | null = null
  /* The heat that is on the ground now, and the stream it gives to. */
  private fire: Blow | null = null
  private fed: Live | null = null
  private readonly arm = new Arm()
  /* The one that runs out of the lake. */
  private flood: Live | null = null
  private mouth = 0
  private n = 0
  private t = 0
  private due = 0
  private written = 0
  private poured = 0

  constructor(private readonly here: Here, private readonly puffs: Puffs, private readonly book: RiverBook, private readonly turned: () => void, private readonly send: (blow: Blow) => void) {
    this.steam = new Steam(here, puffs)
    this.ice = new Ice(here, this.steam)
    this.earth = new Earth(here, this.steam)
  }

  /* Those of a world that are laid with its ground: what still runs is not yet, it goes on over the ground made anew. The pictures of a sleep have `all`, as far as they have come. */
  asked(world: World, all = false): Told[] {
    const runs = new Set(all ? [] : this.live.filter((k) => this.isRunning(k)).map((k) => k.run))
    return this.book.of(world).filter((k) => !runs.has(k.run))
  }

  private isRunning({ s }: Live): boolean {
    return s.runs || (s === this.flood?.s && this.tarn !== null && !this.tarn.done)
  }

  /* `fresh`: a place she has come to; else the same ground made anew, and what was not laid with it goes on. */
  arrive(g: Ground, key: GroundKey, fresh: boolean): void {
    const laid = new Set(g.laid)
    const running = fresh ? [] : this.live.filter(({ run }) => run === null || !laid.has(run.id))
    const { stone, tarn, flood, mouth } = this
    this.leave()
    this.key = key
    const brush = new Brush(g)
    const bed = { drain: new Drain(g, MIDDLE), brush, soak: new Soak(brush) }
    this.bed = bed
    const rest = seenFrom(this.book.of(key).filter((k) => laid.has(k.id)), key.spot).map((k) => k.course)
    this.still = rest.map((k) => stillOf(g, k))
    this.rolled = rest.flatMap((k) => k.stone ?? []).filter((k) => isWithin(g, k))
    this.book.settle(key, g)
    const { lake } = g
    if (lake !== undefined) {
      const same = !fresh && stone !== null && stone.home.col === lake.mouth.col && stone.home.row === lake.mouth.row
      const o = Math.round(lake.mouth.row) * g.w + Math.round(lake.mouth.col)
      this.stone = same ? stone : new Stone(lake.mouth, lake.ice, this.puffs, g.floor[o])
      this.tarn = new Tarn(brush, bed.soak, lake, same ? tarn?.stands : undefined)
      this.signs = new Signs(this.here, lake, this.tarn, key.spot)
      this.flood = same && flood !== null && running.includes(flood) ? flood : null
      this.mouth = mouth
    }
    for (const k of running) {
      k.s.source = k === this.flood ? this.tarn : k.s.source
      k.s.renew(bed)
      this.live.push(k)
    }
    this.tarn?.settle(() => {})
    if (running.length > 0) {
      bed.soak.hurry(RUN.renews)
    }
  }

  leave(): void {
    this.write()
    this.live.length = 0
    this.still = []
    this.fed = null
    this.flood = null
    this.fire = null
    this.tarn = null
    this.stone = null
    this.signs = null
    this.rolled = []
    this.bed = null
    this.ice.clear()
    this.steam.clear()
    this.earth = new Earth(this.here, this.steam)
  }

  /* `guest`: where he is on foot. */
  step(dt: number, life: readonly Patch[], guest: Cell | null): void {
    const { bed } = this
    this.steam.step(dt)
    if (bed === null) {
      return
    }
    this.t += dt
    bed.brush.life = life
    if (!bed.drain.ready) {
      bed.drain.step()
      return
    }
    this.stone?.step(dt, guest)
    this.empty(dt)
    this.lead(this.fire)
    this.fire = null
    for (const { s } of this.live) {
      s.step(dt, this.earth.track)
      s.led = false
      this.splash(dt, s)
    }
    this.pour(dt)
    bed.soak.step(dt)
    this.note(dt)
  }

  /* The lake runs out where nothing holds it any longer. */
  private empty(dt: number): void {
    const { tarn, stone } = this
    const lake = this.here.ground?.lake
    if (tarn === null || stone === null || !stone.open || lake === undefined) {
      return
    }
    if (this.flood === null) {
      this.flood = this.free(tarn.spring, TARN.first, stone.by, 0, tarn)
      this.flood?.s.reach(stone.at)
      this.flood?.s.trail.push(...outOf(lake))
      this.mouth = this.flood?.s.way.length ?? 0
    }
    if (this.flood !== null) {
      const { s } = this.flood
      s.source = tarn
      const { done } = tarn
      s.water += tarn.drains(dt, s.pools, (high) => {
        s.cuts(high, this.mouth)
        s.wets(this.mouth)
      })
      if (!done && tarn.done) {
        s.brims()
      }
      this.flood.lake = tarn.kept
      stone.ride(s.way.slice(this.mouth))
    }
  }

  /* Heat on the ground: ice melts, earth is scored; strong heat leads the water it has made. */
  burn(blow: Blow, dt: number): void {
    const { bed } = this
    if (bed === null || !bed.drain.ready) {
      return
    }
    this.ice.heat(blow, dt, bed.brush)
    this.earth.heat(blow, bed.brush)
    this.fire = blow
  }

  /* She hovers where there is ice to melt. */
  overIce(ship: Cell): boolean {
    return this.bed !== null && this.bed.drain.ready && this.ice.lies(ship, FIRE.reach, this.bed.brush)
  }

  /* The ways of those that have come to rest. */
  private get resting(): Bend[][] {
    return [...this.still, ...this.live.filter(({ s }) => !s.runs).map(({ s }) => s.way)]
  }

  /* She hovers over a river that her fire could lead another way. */
  overBank(ship: Cell): Cell | null {
    return this.bed !== null && this.bed.drain.ready ? besideWay(this.resting, ship, LEADS.same) : null
  }

  /* Water that came down on the land, a throw of it or a rain: the land drinks. */
  drench({ at, reach, by }: Blow): void {
    const { bed } = this
    if (bed === null || by === 'world') {
      return
    }
    for (let k = 0; k < reach; k++) {
      const a = hash(this.n, 71) * TAU
      const r = hash(this.n++, 72) * reach * 0.6
      const o = this.here.at(at.col + Math.cos(a) * r, at.row + Math.sin(a) * r * FORE)
      bed.soak.seed(o, -(SOAK.thrown * (bed.brush.bears(o) ? SOAK.dry : SOAK.bare) + r * 0.2))
    }
  }

  /* While it burns the water it feeds stays behind it; when it ends the water runs as it likes. */
  private lead(fire: Blow | null): void {
    const { ice } = this
    const strong = fire !== null && fire.strength > FURROW.from
    if (strong) {
      this.fed ??= [...this.live].reverse().find(({ s }) => s.runs && s.way.some((k) => far(k, fire.at) < LEADS.same)) ?? null
    }
    const parts = this.arm.step(strong && this.fed === null && ice.pool === null ? fire : null, this.resting, (at) => this.here.wet(at.col, at.row) > 0)
    if (parts !== null) {
      this.fed = this.free(parts, ARMS.gives, fire?.by ?? 'ship', 0)
    }
    if (this.fed !== null) {
      const { s } = this.fed
      s.led = strong && far(s.head, fire.at) < LEADS.far
      s.water = Math.max(0, s.water) + ice.take()
      this.fed = strong ? this.fed : null
    } else if (ice.pool !== null && ice.made > ICE.frees && (!strong || ice.off(fire.at) > ICE.off)) {
      const { pool, core } = ice
      this.fed = this.free(pool, ice.take(), fire?.by ?? 'ship', core)
    }
  }

  private free(at: Cell, water: number, by: By, pond: number, lake: Tarn | null = null): Live | null {
    if (this.bed === null) {
      return null
    }
    const s = new Stream(this.bed, at, lake)
    s.water = water
    const live = { s, by, pond, lake: null, run: null }
    this.live.push(live)
    return live
  }

  private note(dt: number): void {
    this.due -= dt
    this.written -= dt
    const runs = this.live.some(({ s }) => s.runs)
    if (this.due <= 0 && runs) {
      this.due = 0.5
      this.turned()
    }
    if (this.written <= 0) {
      this.written = KEEP.every
      this.write()
    }
  }

  /* What has run by now is kept. */
  private write(): void {
    const { key } = this
    if (key === null) {
      return
    }
    for (const k of this.live) {
      const { s: { way, pools }, lake } = k
      const now = [way.length, lake?.level, ...pools.map(({ level }) => level)].join()
      if (way.length < KEEP.least || k.s.told === now) {
        continue
      }
      const course = this.courseOf(k)
      k.s.told = now
      if (k.run === null) {
        k.run = this.book.begin(key, course, this.here.ground)
      } else {
        k.run.course = course
      }
    }
  }

  private courseOf(live: Live): Course {
    const { s: { way, breaks, pools, flood }, pond, lake } = live
    const ends = [...breaks, way.length]
    return {
      legs: ends.map((to, k) => shortOf(way.slice(k === 0 ? 0 : ends[k - 1], to))).filter((k) => k.length > 0),
      pools: [...pools.map((k) => ({ ...k.lowest, level: k.level })), ...(lake === null ? [] : [lake])],
      pond: Math.round(pond), flood: Math.round(flood * 100) / 100, lake: lake !== null, ...(lake === null || this.stone === null || this.stone.ice ? {} : { stone: this.stone.rests }),
    }
  }

  /* Water is a blow of its own where it comes: it puts out what burns, and much of it takes along what lies loose. */
  private pour(dt: number): void {
    this.poured -= dt
    if (this.poured > 0) {
      return
    }
    this.poured = FLOODS.every
    for (const { s, by } of this.live) {
      if (!s.runs) {
        continue
      }
      const at = { ...s.head }
      const { reach, from, push } = FLOODS
      this.send({ force: 'water', at, dir: { x: s.vx, y: s.vy }, reach, strength: 1, by: 'world' })
      if (s.flood > from) {
        this.send({ force: 'push', at, dir: { x: s.vx, y: s.vy }, reach, strength: push * (0.5 + s.flood), by, flows: true })
      }
    }
  }

  private splash(dt: number, s: Stream): void {
    if (!s.runs || s.hollow !== null) {
      return
    }
    s.spray += dt * (10 + s.speed * 0.6)
    for (; s.spray >= 1; s.spray--) {
      const k = this.n++
      const a = hash(k, 66) * TAU
      this.puffs.add({ x: s.head.col, y: s.head.row, z: 1, vx: Math.cos(a) * 14 + s.vx * 22, vy: (Math.sin(a) * 14 + s.vy * 22) * FORE, vz: 12 + 22 * hash(k, 67), life: 0.6, r: 0.7, grow: 0.6, c: SPRAY, a: 0.8, fall: 70, on: this.here.height(s.head.col, s.head.row) })
    }
  }

  paint(p: Screen): void {
    if (this.stone?.open === false) {
      this.signs?.paint(p, this.t)
    }
    for (const way of this.still) {
      paintStream(p, this.here, way, null, this.t)
    }
    for (const { s } of this.live) {
      paintStream(p, this.here, s.way, s.runs ? s : null, this.t)
    }
  }

  standing(p: Screen): Standing[] {
    const { stone, here, t } = this
    const rest = this.rolled.map((k) => ({ row: k.row, paint: () => paintStone(p, here, k, { turn: k.turn, shake: 0, r: PLUG.r, ice: false }, t) }))
    const birds = stone?.open === false && this.bed !== null ? (this.signs?.birds(p, t, this.bed.brush) ?? []) : []
    return [...rest, ...birds, ...(stone === null ? [] : [{ row: stone.at.row, paint: () => stone.paint(p, here, t) }])]
  }
}
