import type { LotWay } from '../../way/lotWay'
import type { Light, TownKey } from '../bake/ask'
import type { Delivery } from '../bake/desk'
import type { TownGuide } from '../bake/guide'
import type { BakeLine } from '../bake/line'
import { makePlate, type Plate } from '../bake/plate'
import type { CityWar } from '../life/siege'
import { TownLife } from '../life/townLife'
import { greenOf } from '../ruin/decay'
import { sameFrame, type CloserFrame } from '../frame'
import { layLots, makeLayers, type Layers } from '../layers'
import type { Stand } from '../town/stand'
import { standOf } from '../town/standOf'
import type { CloserCity } from '../types'
import { shadeClouds } from './clouds'
import { PlainTown } from './plainTown'
import { sameLight } from './sameLight'

/* A house goes up in this many steps. */
const RISE_STEPS = 12
/* The least time between two pictures that differ only in their light. */
const RELIGHT_S = 0.12
/* After a bake that failed the baker is left alone with this town for so long, and longer each time it fails again. */
const RETRY_S = 5
const RETRY_TIMES = 4
const RETRY_MOST_S = 320
/* A town over which so many bakers broke down is not sent to another. */
const BREAKS_MOST = 2

/* One city as the page holds it (LB-149): what stands on its lots now, the last picture the baker gave, and what is on order. The page says what stands, and turns the tones that come back into colours; only when the baker fails does it draw a plain map itself. */
export class TownScene {
  guide: TownGuide | null = null
  layers: Layers | null = null
  plate: Plate | null = null
  life: TownLife | null = null
  /* What the last picture took to bake, in ms. */
  bakeMs = 0
  private spare: Plate | null = null
  private waits = false
  private asked: { town: Stand; frame: CloserFrame; light: Light } | null = null
  private litAt = -Infinity
  /* The last order failed; when the next may go out, and how long the wait after another failure is. */
  private failed = false
  private again = false
  private nextAt = -Infinity
  private pause = RETRY_S
  private breaks = 0
  private given = false
  /* Something stands otherwise than in the last picture, so that one may not stay when the next fails. */
  private changed = true
  private plain: PlainTown | null = null
  private seen: { city: CloserCity; frame: CloserFrame; light: Light } | null = null

  constructor(readonly id: number, readonly key: TownKey, private readonly line: BakeLine, lost = false) {
    if (lost) {
      this.giveUp()
    } else {
      this.order()
    }
  }

  /* Whether it is never sent to a baker again, and stays a plain map: he fell silent over it, or broke down more than once, or none is left. Another try would cost the other towns theirs. */
  get lost(): boolean {
    return this.given
  }

  private giveUp(): void {
    this.given = true
    this.plain ??= new PlainTown()
  }

  private order(): void {
    this.waits = true
    this.line.send({ town: this.id, key: this.key, ask: null, plate: null })
  }

  /* What is known of the town's plan, null until the baker has made it; one he failed to make is asked for again after a while. */
  plan(now: number): TownGuide | null {
    if (this.guide === null && this.free(now)) {
      this.order()
    }
    return this.guide
  }

  /* Whether an order may go out at `now`, in seconds. */
  private free(now: number): boolean {
    if (this.failed) {
      this.failed = false
      this.nextAt = now + this.pause
      this.pause = Math.min(RETRY_MOST_S, this.pause * RETRY_TIMES)
    }
    return !this.given && !this.waits && now >= this.nextAt
  }

  take(d: Delivery): void {
    this.waits = false
    if (d.fault !== null) {
      this.failed = true
      this.again = true
      this.spare = d.plate
      this.breaks += d.fault.kind === 'broke' ? 1 : 0
      if (d.fault.kind === 'silent' || d.fault.kind === 'none' || this.breaks >= BREAKS_MOST) {
        this.giveUp()
      } else if (this.changed) {
        this.plain ??= new PlainTown()
      }
      return
    }
    if (d.guide !== null) {
      this.guide = d.guide
      this.layers = makeLayers(d.guide.count)
      this.life = new TownLife(this.key.seed, d.guide)
      return
    }
    this.spare = this.plate
    this.plate = d.plate
    this.bakeMs = d.ms
    this.changed = false
    this.plain = null
    this.pause = RETRY_S
  }

  /* The frame of the picture there is to show, the plain map's when it stands in, or null while there is none. */
  get frame(): CloserFrame | null {
    return this.plain === null ? (this.plate?.frame ?? null) : (this.seen?.frame ?? null)
  }

  /* Tells the baker what has changed since the last picture, when he is free; `now` in seconds. Gives the record as it is shown. */
  follow(city: CloserCity, way: LotWay | null, frame: CloserFrame, light: Light, now: number): CloserCity {
    const { guide, layers } = this
    this.see(city, frame, light)
    if (guide === null || layers === null) {
      return city
    }
    layLots(city, guide, guide, layers)
    const shown = way?.follow(city, layers, guide.d) ?? city
    if (!this.free(now)) {
      return shown
    }
    const stands = this.asked !== null && this.stands(this.asked.town, shown, layers)
    if (stands && !this.again && sameFrame((this.asked as { frame: CloserFrame }).frame, frame) && (now - this.litAt < RELIGHT_S || sameLight((this.asked as { light: Light }).light, light))) {
      return shown
    }
    const town = standOf(shown, guide, layers)
    this.changed ||= !stands
    this.again = false
    this.asked = { frame, light: { ...light }, town: { ...town, status: town.status.slice(), eras: town.eras.slice(), rise: town.rise.map((v) => Math.ceil(v * RISE_STEPS) / RISE_STEPS) } }
    this.litAt = now
    this.waits = true
    const plate = this.spare !== null && sameFrame(this.spare.frame, frame) ? this.spare : makePlate(frame)
    this.spare = null
    this.line.send({ town: this.id, key: this.key, ask: this.asked, plate })
    return shown
  }

  private see(city: CloserCity, frame: CloserFrame, light: Light): void {
    if (this.seen === null) {
      this.seen = { city, frame, light }
      return
    }
    this.seen.city = city
    this.seen.frame = frame
    this.seen.light = light
  }

  private stands(a: Stand, city: CloserCity, b: Layers): boolean {
    if (a.era !== city.eraNow || a.cause !== city.cause || a.green !== greenOf(city.ruinAge, a.was) || a.count !== Math.min(b.peak, a.status.length)) {
      return false
    }
    for (let k = 0; k < a.count; k++) {
      if (a.status[k] !== b.status[k] || a.eras[k] !== b.era[k] || a.rise[k] !== Math.fround(Math.ceil(b.rise[k] * RISE_STEPS) / RISE_STEPS)) {
        return false
      }
    }
    return true
  }

  /* The last picture in colours, with the shadows of `clouds` (a share of the sky, of the shape `sky`) blown along by `time`, and the windows lit up to `rooms` (0 none, 1 all that ever are). */
  paint(time: number, clouds: number, sky: Uint8Array | null, rooms: number, out: Uint32Array): boolean {
    const { plate, plain, seen } = this
    if (plain !== null && seen !== null) {
      if (out.length !== seen.frame.w * seen.frame.h) {
        return false
      }
      plain.paint(seen.city, seen.frame, seen.light, out)
      return true
    }
    if (plate === null || out.length !== plate.tones.length) {
      return false
    }
    const { lut, panes, turns, lit, paneCount } = plate
    shadeClouds(plate, time, clouds, sky, out)
    const last = rooms * 65534
    for (let k = 0; k < paneCount && turns[k] < last; k++) {
      out[panes[k]] = lut[lit[k]]
    }
    return true
  }

  /* All that moves, over the picture just painted: `dt` seconds on, at `time`; `still` for eyes that want little motion. */
  live(dt: number, time: number, city: CloserCity, light: Light, war: CityWar | null, still: boolean, out: Uint32Array): void {
    const { life, layers, plate } = this
    if (life === null || layers === null || plate === null || this.plain !== null) {
      return
    }
    if (still) {
      life.hold(city, layers, light, war !== null)
    } else {
      life.step(dt, city, layers, light, war !== null)
    }
    life.draw(plate, out, city, layers, light, time, war)
  }
}
