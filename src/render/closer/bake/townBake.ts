import { clipTo, copyField, FORE, makeField, type Clip, type Field } from '../land/field'
import { layGround } from '../land/bareGround'
import { Landform, MID_X, MID_Y } from '../land/landform'
import { VENTS } from '../life/life.constants'
import { hangAir } from './hangAir'
import { layAlbedo } from '../light/albedo'
import { layLamps } from '../light/lamps'
import { CREASE_AT, lightPicture, MAT_AT, mixTones, stepsOf } from '../light/lut'
import { NORMALS } from '../light/normals'
import { crease, makePicture, takePicture, type Picture } from '../light/picture'
import { castShade } from '../light/shadow'
import { deepSun, sinkAlbedo } from '../light/deepSea'
import { sunAt } from '../light/sun'
import { lampOf, lightRooms, NEVER } from '../light/windows'
import { MAT_NAMES } from '../mats.constants'
import { sameFrame, type CloserFrame } from '../frame'
import { planTown, type TownPlan } from '../plan/lots'
import { LOT_REACH } from '../town/paintLots'
import { findVents } from '../town/vents'
import { setTown } from '../town/steps'
import { gainsOf, USED, type Site, type Stand } from '../town/stand'
import type { Light, TownKey } from './ask'
import type { Plate } from './plate'

/* Past this many changed lots the whole town is painted anew. */
const MANY = 40

/* Bakes one town: its land and its plan once, then what stands on them and the light over it as often as they change. A changed lot repaints only its own surroundings. It holds no clock and reads no page, so a worker, a test and a sheet all use it alike. */
export class TownBake {
  readonly land: Landform
  readonly plan: TownPlan
  site: Site | null = null
  picture: Picture | null = null
  private readonly albedo = new Uint8Array(MAT_NAMES.length * 3)
  private readonly steps = new Uint8Array(NORMALS)
  private bare: Field | null = null
  private shade = new Int16Array(0)
  private lamps = new Uint8Array(0)
  private readonly vents = new Int16Array(VENTS * 3)
  private ventCount = 0
  private order = new Float64Array(0)

  constructor(readonly key: TownKey) {
    this.land = new Landform(key.site, key.family)
    this.plan = planTown(this.land, key.seed, { x: MID_X, y: MID_Y }, key.port)
  }

  /* Paints the town as it stands in a frame; what stood before is kept wherever nothing changed, but not when all is to be painted `anew`. */
  stand(town: Stand, frame: CloserFrame, anew = false): void {
    const before = this.site
    const kept = !anew && before !== null && sameFrame(before.f.frame, frame) && sameTown(before.town, town) && gainsOf(this.plan, before.town.count) === gainsOf(this.plan, town.count) ? changedLots(before.town, town) : null
    const next: Stand = { ...town, status: town.status.slice(), eras: town.eras.slice(), rise: town.rise.slice() }
    if (before === null || kept === null || kept.length > MANY) {
      this.whole(next, frame)
      return
    }
    before.town = next
    if (kept.length > 0) {
      this.patch(before, kept)
    }
  }

  private whole(town: Stand, frame: CloserFrame): void {
    if (this.bare === null || !sameFrame(this.bare.frame, frame)) {
      this.bare = makeField(frame)
      layGround(this.bare, this.land)
      const n = frame.w * frame.h
      this.picture = makePicture(frame.w, frame.h)
      this.lamps = new Uint8Array(n)
      this.shade = new Int16Array(this.bare.top.length)
      this.site = { f: makeField(frame), land: this.land, plan: this.plan, town, used: new Uint8Array(this.bare.top.length), air: new Map() }
    }
    const site = this.site as Site
    site.town = town
    clipTo(site.f, null)
    copyField(this.bare, site.f)
    site.used.fill(USED.free)
    setTown(site)
    this.photograph(site, 0, frame.w)
  }

  /* Takes the ground round each changed lot back to the bare land and sets it anew. */
  private patch(site: Site, lots: readonly number[]): void {
    const { f, plan, used } = site
    let [from, to] = [f.w, 0]
    for (const k of lots) {
      clipTo(f, this.around(f, k))
      const { i0, i1, j0, j1 } = f.clip
      if (i0 >= i1 || j0 >= j1 || plan.lots[k] === undefined) {
        continue
      }
      copyField(this.bare as Field, f)
      for (let j = j0; j < j1; j++) {
        used.fill(USED.free, j * f.w + i0, j * f.w + i1)
      }
      setTown(site)
      from = Math.min(from, i0)
      to = Math.max(to, i1)
    }
    clipTo(f, null)
    if (from < to) {
      this.photograph(site, from, to)
    }
  }

  /* The ground a lot can change: its house, and the way it stands on as far as its door. */
  private around(f: Field, k: number): Clip {
    const lot = this.plan.lots[k]
    const way = this.plan.ways[lot.way]
    let [x0, x1, y0, y1] = [lot.x, lot.x, lot.y, lot.y]
    for (let q = 0; q <= Math.min(way.x.length - 1, lot.at + 2); q++) {
      if (way.need[q] >= k - 1) {
        x0 = Math.min(x0, way.x[q])
        x1 = Math.max(x1, way.x[q])
        y0 = Math.min(y0, way.y[q])
        y1 = Math.max(y1, way.y[q])
      }
    }
    const { ox, oy } = f.frame
    return { i0: Math.floor(x0 - LOT_REACH + ox), i1: Math.ceil(x1 + LOT_REACH + ox), j0: Math.floor((y0 - LOT_REACH) * FORE + oy), j1: Math.ceil((y1 + LOT_REACH) * FORE + oy) }
  }

  private photograph(site: Site, from: number, to: number): void {
    const picture = this.picture as Picture
    const fresh = takePicture(site.f, picture, from, to)
    crease(site.f, picture, from, to)
    hangAir(site, picture)
    layLamps(site, picture, this.lamps)
    lightRooms(site, site.f, picture, fresh)
    this.ventCount = findVents(site, this.vents)
  }

  /* Lights the town as it was last painted, into a plate of its frame. */
  light(light: Light, out: Plate): void {
    const { site, picture } = this
    if (site === null || picture === null) {
      return
    }
    const sun = this.land.deep ? deepSun(light.up) : sunAt(light.side, light.up, light.tint)
    const albedo = this.land.deep ? sinkAlbedo(light.ink, this.albedo) : layAlbedo(this.key.site, light.ink, light.season, light.turns, this.albedo, light.rock)
    castShade(site.f, sun, this.shade)
    stepsOf(sun, this.steps)
    lightPicture(site.f, picture, this.shade, this.steps, this.lamps, out.tones)
    mixTones(albedo, sun, out.lut)
    const { w } = picture
    for (let o = 0; o < out.rows.length; o++) {
      out.rows[o] = (picture.cell[o] / w) | 0
    }
    out.lamps = sun.lamps
    out.vents.set(this.vents)
    out.ventCount = this.ventCount
    this.windows(picture, out)
  }

  private windows(p: Picture, out: Plate): void {
    if (this.order.length < p.paneCount) {
      this.order = new Float64Array(p.panes.length)
    }
    let n = 0
    for (let k = 0; k < p.paneCount; k++) {
      const turn = p.rooms[k] & NEVER
      if (turn !== NEVER) {
        this.order[n++] = turn * p.panes.length + k
      }
    }
    this.order.subarray(0, n).sort()
    for (let q = 0; q < n; q++) {
      const k = this.order[q] % p.panes.length
      const o = p.panes[k]
      out.panes[q] = o
      out.turns[q] = p.rooms[k] & NEVER
      out.lit[q] = (lampOf(p.rooms[k]) << MAT_AT) | (out.tones[o] & ((1 << CREASE_AT) - 1))
    }
    out.paneCount = n
  }
}

/* Whether two moments of a town differ in nothing but single lots. */
function sameTown(a: Stand, b: Stand): boolean {
  return a.era === b.era && a.reach === b.reach && a.family === b.family && a.cause === b.cause && a.green === b.green && a.was === b.was && a.status.length === b.status.length
}

function changedLots(a: Stand, b: Stand): number[] {
  const out: number[] = []
  for (let k = 0; k < Math.max(a.count, b.count); k++) {
    if ((k < a.count) !== (k < b.count) || a.status[k] !== b.status[k] || a.eras[k] !== b.eras[k] || a.rise[k] !== b.rise[k]) {
      out.push(k)
    }
  }
  return out
}
