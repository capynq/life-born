import type { RigPrep } from '../../render/closeBodyRig'
import { clamp, mix, smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { Growing } from '../grow/growing'
import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import type { Ground } from '../land/ground/ground'
import { paintDusk } from './dusk'
import { paintHolo } from './holo/paintHolo'
import { paintBeam, paintGleam } from './paintScan'
import type { Look, Sight } from './pick'
import { Ray, type Onto, type Spot } from './ray'
import { AGE_INK, DUSK, GLASS, OWN_ID, SIZE, TELLS, WORDS } from './scan.constants'
import { sightsOf } from './sights'
import { stuffsOf, type Stuff } from './stuffs'

/* What the light tells on a ground. The old ship tells part by part, then all at once. */
export class Scan {
  readonly ray: Ray
  readonly growing: Growing
  /* Seconds the old ship has stood there whole. */
  whole = 0
  private stuffs: Stuff[] = ['silicon']
  private readonly dusk = new Soft(0, DUSK.pace)

  constructor(private readonly works: Works) {
    const { bench, hands } = works
    this.growing = new Growing(bench, hands)
    this.ray = new Ray({ x: (v) => bench.here.x(v), y: (v) => bench.here.flat(v) })
  }

  get up(): Soft {
    return this.ray.up
  }

  get sight(): Sight | null {
    return this.ray.sight
  }

  get ink(): RGB {
    return this.ray.ink
  }

  arrive(g: Ground, prep: RigPrep): void {
    this.stuffs = stuffsOf(prep, g)
    this.ray.sight = null
    this.whole = 0
    this.dusk.put(0)
    this.growing.sparks.clear()
  }

  /* `look`: where he looks, null while the glass is down. */
  step(dt: number, look: Look | null): void {
    this.dusk.step(this.whole > 0 ? 1 : 0, dt)
    if (this.ray.step(dt, look, (l) => sightsOf(this.works, this.growing, this.stuffs, l))) {
      this.tell(dt)
    } else {
      this.linger(dt)
    }
  }

  /* The first time she stands there whole it lasts, though the glass goes down. */
  private linger(dt: number): void {
    const { finds } = this.works.bench
    this.whole = this.whole > 0 && !finds.known ? this.whole + dt : 0
    if (this.whole > TELLS.first) {
      this.know()
    }
  }

  /* Read whole, she counts as one find. */
  private know(): void {
    const { finds, yard, here } = this.works.bench
    finds.known = true
    if (yard.wreck !== null) {
      this.growing.found({ x: yard.wreck.col, y: seenAt(here, yard.wreck) }, WORDS.ship)
    }
  }

  private tell(dt: number): void {
    const { finds, needs } = this.works.bench
    const { sight, age } = this.ray
    if (sight?.use !== undefined && age > TELLS.uses) {
      needs.lit[sight.use] = Math.max(needs.lit[sight.use], 0.4)
    }
    if (sight?.of === undefined) {
      if (sight !== null && age > TELLS.part && !sight.id.startsWith(OWN_ID)) {
        this.growing.found(sight, sight.word)
      }
      this.linger(dt)
      return
    }
    if (age > TELLS.part) {
      finds.tell(sight.id)
    }
    const all = finds.told.size >= TELLS.parts && age > TELLS.whole
    if (all || (this.whole > 0 && !finds.known)) {
      this.whole += dt
      if (this.whole > TELLS.first) {
        this.know()
      }
    } else {
      this.whole = 0
    }
  }

  /* Whether the glass itself shows what she needs. */
  private get shows(): boolean {
    return this.whole > 0 || (this.ray.up.x > 0.5 && this.sight?.sockets !== undefined)
  }

  /* `hand`: where on the screen the light begins. */
  paint(p: Screen, hand: Spot): void {
    const { here, yard } = this.works.bench
    const { ray } = this
    if (this.dusk.x > 0.01 && yard.wreck !== null) {
      paintDusk(p, here.x(yard.wreck.col), here.y(yard.wreck.row, yard.wreck.col) - 14, this.dusk.x)
    }
    this.growing.paint(p, this.shows)
    ray.shine(p, hand)
    this.gleam(p, ray.sight)
  }

  /* What it tells of them, in a drawing and a word, that are no larger from near. */
  show(p: Screen, hand: Spot, onto: Onto): void {
    if (this.whole > 0) {
      this.showWhole(p, onto)
    } else {
      this.ray.show(p, hand, onto)
    }
  }

  /* What the glass could still tell him answers its light: the other parts of the old ship, and one of each kind he has not read. */
  private gleam(p: Screen, sight: Sight | null): void {
    const { finds, here } = this.works.bench
    const kinds = new Set(sight === null ? [] : [sight.word])
    for (const k of this.ray.near) {
      const fresh = k.of === undefined ? !k.id.startsWith(OWN_ID) && !finds.lore.read(k.word) && !kinds.has(k.word) : sight?.of !== undefined && !finds.told.has(k.id)
      if (fresh && k.id !== sight?.id) {
        kinds.add(k.word)
        paintGleam(p, here.x(k.x), here.flat(k.y), k.c, this.ray.t)
      }
    }
  }

  /* She rises out of the wreck as she once was, and her age is written over her. */
  private showWhole(p: Screen, onto: Onto): void {
    const { here, yard } = this.works.bench
    const { wreck } = yard
    if (wreck === null) {
      return
    }
    const { models, letters, t } = this.ray
    const f = smooth(0, TELLS.grows, this.whole)
    const x0 = onto.x(wreck.col)
    const y0 = onto.y(wreck.row - here.height(wreck.col, wreck.row) - 6)
    const x = clamp(x0, SIZE.ship + 22, p.w - SIZE.ship - 22)
    const y = clamp(y0 - SIZE.over + 6, SIZE.ship + 18, p.h - 90)
    paintBeam(p, { x0, y0, x1: x, y1: y + 14, wide: 40 }, GLASS, f)
    paintHolo(p, models.of('ship', 0), GLASS, { x, y, size: mix(SIZE.from, SIZE.ship, f), turn: SIZE.turn + this.whole * 0.5, tilt: 0.46, show: f, t })
    if (this.whole > TELLS.age) {
      letters.paint(p, WORDS.age, x - letters.wide(WORDS.age) / 2, y - SIZE.ship - 6, AGE_INK, clamp((this.whole - TELLS.age) / TELLS.writes))
    }
  }
}
