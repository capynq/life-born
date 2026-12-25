import type { RigPrep } from '../../render/closeBodyRig'
import { clamp, mix, smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Works } from '../hands/works'
import type { Ground } from '../land/ground/ground'
import { paintDusk } from './dusk'
import { paintHolo } from './holo/paintHolo'
import { paintBeam, paintGleam } from './paintScan'
import type { Look, Sight } from './pick'
import { Ray, type Spot } from './ray'
import { AGE_INK, DUSK, GLASS, OWN_ID, SIZE, TELLS, WORDS } from './scan.constants'
import { sightsOf } from './sights'
import { stuffsOf, type Stuff } from './stuffs'

/* What the light tells on a ground. The old ship tells part by part, then all at once. */
export class Scan {
  readonly ray: Ray
  /* Seconds the old ship has stood there whole. */
  whole = 0
  private stuffs: Stuff[] = ['silicon']
  private readonly dusk = new Soft(0, DUSK.pace)

  constructor(private readonly works: Works) {
    const { bench } = works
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
  }

  /* `look`: where he looks, null while the glass is down. */
  step(dt: number, look: Look | null): void {
    this.dusk.step(this.whole > 0 ? 1 : 0, dt)
    if (this.ray.step(dt, look, (l) => sightsOf(this.works, this.stuffs, l))) {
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
      finds.known = true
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
        finds.lore.note('ground', sight.word)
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
      finds.known ||= this.whole > TELLS.first
    } else {
      this.whole = 0
    }
  }

  /* `hand`: where on the screen the light begins. */
  paint(p: Screen, hand: Spot): void {
    const { here, yard } = this.works.bench
    const { ray } = this
    if (this.dusk.x > 0.01 && yard.wreck !== null) {
      paintDusk(p, here.x(yard.wreck.col), here.y(yard.wreck.row, yard.wreck.col) - 14, this.dusk.x)
    }
    ray.shine(p, hand)
    if (ray.sight?.of !== undefined) {
      this.gleam(p, ray.sight)
    }
    if (this.whole > 0) {
      this.showWhole(p)
    } else {
      ray.show(p, hand)
    }
  }

  private gleam(p: Screen, sight: Sight): void {
    const { finds, here } = this.works.bench
    for (const k of this.ray.near) {
      if (k.of !== undefined && k.id !== sight.id && !finds.told.has(k.id)) {
        paintGleam(p, here.x(k.x), here.flat(k.y), k.c, this.ray.t)
      }
    }
  }

  /* She rises out of the wreck as she once was, and her age is written over her. */
  private showWhole(p: Screen): void {
    const { here, yard } = this.works.bench
    const { wreck } = yard
    if (wreck === null) {
      return
    }
    const { models, letters, t } = this.ray
    const f = smooth(0, TELLS.grows, this.whole)
    const x0 = here.x(wreck.col)
    const y0 = here.y(wreck.row, wreck.col) - 6
    const x = clamp(x0, SIZE.ship + 22, p.w - SIZE.ship - 22)
    const y = clamp(y0 - SIZE.over + 6, SIZE.ship + 18, p.h - 90)
    paintBeam(p, { x0, y0, x1: x, y1: y + 14, wide: 40 }, GLASS, f)
    paintHolo(p, models.of('ship', 0), GLASS, { x, y, size: mix(SIZE.from, SIZE.ship, f), turn: SIZE.turn + this.whole * 0.5, tilt: 0.46, show: f, t })
    if (this.whole > TELLS.age) {
      letters.paint(p, WORDS.age, x - letters.wide(WORDS.age) / 2, y - SIZE.ship - 6, AGE_INK, clamp((this.whole - TELLS.age) / TELLS.writes))
    }
  }
}
