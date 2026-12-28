import { hash, mix } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { Soft } from '../../../base/soft'
import { FADES } from '../../../hints/hints.constants'
import { paintHint } from '../../../hints/paintHints'
import { shine, type Beam, type Lamp } from '../../look/lights'
import { FRAME, PLATE, SEAM } from '../../look/look.constants'
import { Plate } from '../../look/plate'
import type { Spot } from '../../plans/plan'
import type { Laid } from '../../view/sheets'
import { laySprite } from '../../view/sprites'
import { CUE, DARK } from '../../view/view.constants'
import { EYE, GUARDS, INKS, NOISE } from '../keeper.constants'
import type { Keeper } from '../keeper'
import type { Task } from '../round'
import { DARKNESS } from '../ways/ways.constants'
import { HEAD_AT, LIGHT_OF, SEEN, THING } from './body.constants'
import { layHide, layHouse, layThing, stripsOf } from './house'
import { paintHidden, shadeOf } from './hidden'
import { SelfPaint } from './paintSelf'
import { paintBreaker, paintWays } from './paintWays'

/* What the picture of a station has just now: how far the wall is open, his lamp, and whether nothing but lamps lights the room. */
export interface Within { open: number; lamp: Lamp; share: Beam['share'] | null; dark: boolean }

const TURNED = 24
/* So much higher than the key of his hand stands. */
const KEYED = 42

/* A thing of a chore, laid anew only when it stands another way. */
interface Thing { task: Task; f: number; laid: number; p: Plate }

/* The old one, its house, its light, and what of his noise runs through the metal. */
export class KeeperPaint {
  private readonly house: Plate
  private readonly strips: readonly Plate[]
  private readonly fronts: Plate[]
  private readonly things: Thing[]
  private readonly self: SelfPaint
  /* The rim of the room, two numbers a cell, and which cells keep the trail of its light, those that do just now being in a list. */
  private readonly rim: Int16Array
  /* Row by row what is room, three numbers a run. */
  private readonly runs: Int16Array
  private readonly dusty: Uint8Array
  private readonly trail = new Set<number>()
  private readonly since: Float32Array
  private readonly spark = new Soft(0, FADES)
  private was = 0
  private dim = -1

  constructor(private readonly of: Keeper, private readonly sheets: Laid) {
    const { home, eye: { box: room } } = of
    const wide = room.x1 - room.x0
    this.self = new SelfPaint(of)
    this.house = layHouse(home, room, of.tasks)
    this.strips = stripsOf(this.house)
    this.fronts = home.hides.map((k) => {
      const p = new Plate({ left: k.x - 9, top: room.y0, w: 18, h: room.y1 - room.y0 })
      layHide(p, k, room, home.floor, true)
      return p
    })
    this.things = of.tasks.map((task) => ({ task, f: 1, laid: -1, p: new Plate(THING) }))
    const rim: number[] = []
    const runs: number[] = []
    this.since = new Float32Array(wide * (room.y1 - room.y0)).fill(-1e3)
    this.dusty = new Uint8Array(this.since.length)
    for (let k = 0; k < this.since.length; k++) {
      const [x, y] = [room.x0 + (k % wide), room.y0 + Math.floor(k / wide)]
      if (!room.has(x, y)) {
        continue
      }
      if (!room.has(x - 1, y)) {
        runs.push(y, x, x + 1)
      }
      runs[runs.length - 1] = x + 1
      const low = !room.has(x, y + 1)
      if (low || hash(k, GUARDS.salt) > 0.86) {
        this.dusty[k] = 1
      }
      if (low || !room.has(x, y - 1) || !room.has(x - 1, y) || !room.has(x + 1, y)) {
        rim.push(x, y)
      }
    }
    this.runs = Int16Array.from(runs)
    this.rim = Int16Array.from(rim)
  }

  /* Before he and what floats there: its house, its light, and it itself. */
  within(s: Screen, X: number, Y: number, v: Within): void {
    const { of: { awake, t } } = this
    const dt = Math.min(0.1, Math.max(0, t - this.was))
    this.was = t
    this.lights(v.dark)
    for (const p of this.strips) {
      this.lay(s, p, X, Y, v)
    }
    this.tidies(s, X, Y, dt, v)
    if (!awake) {
      return
    }
    this.dims(s, X, Y, v.open)
    paintBreaker(s, X, Y, this.of, v.open)
    this.self.step(dt)
    this.spark.step(this.of.ways?.sparks === true ? 1 : 0, dt)
    this.self.shades(s, X, Y, v.open)
    this.falls(s, X, Y, v.open)
  }

  /* Over what floats there: it itself, and what is to be heard. */
  over(s: Screen, X: number, Y: number, v: Within): void {
    if (this.of.awake) {
      if (this.of.mind.lifts === 0) {
        this.self.paint(s, X, Y, v)
      }
      this.rings(s, X, Y, v.open)
      paintWays(s, X, Y, this.of, v.open, this.self.hand)
    }
  }

  /* While it holds its lantern up to him it is painted here, before the glass that stands in the room, and not in `over`. */
  greets(s: Screen, X: number, Y: number, v: Within | null): void {
    if (v !== null && this.of.mind.lifts > 0) {
      this.self.paint(s, X, Y, v)
    }
  }

  /* The key of the spark over it, beside whatever his hand could do meanwhile: so it is in no list of hints, where only one is drawn; as large as those. `at`: where a place of the room is on the picture. */
  strikes(s: Screen, at: (x: number, y: number) => Spot, open: number): void {
    const { of: { mind, home: { floor }, t, awake }, spark } = this
    const a = awake ? spark.x * open : 0
    if (a > 0.03) {
      const { x, y } = at(mind.x, floor - HEAD_AT.y - CUE.over)
      paintHint(s, { act: 'shock', x: Math.round(x), y: Math.round(y) - KEYED }, { key: 'f', how: 'press' }, 'bolt', a, t)
    }
  }

  /* With the breaker down all of the room is dark, for both. */
  private dims({ px, w, h }: Screen, X: number, Y: number, open: number): void {
    const { of: { ways }, runs } = this
    const left = mix(1, mix(DARKNESS.room, 1, ways?.power ?? 1), open)
    if (left >= 1) {
      return
    }
    for (let k = 0; k < runs.length; k += 3) {
      const y = Y + runs[k]
      if (y < 0 || y >= h) {
        continue
      }
      const end = (y * w + Math.min(w, X + runs[k + 2])) * 4
      for (let q = (y * w + Math.max(0, X + runs[k + 1])) * 4; q < end; q += 4) {
        px[q] *= left
        px[q + 1] *= left
        px[q + 2] *= left
      }
    }
  }

  /* How the room is lit from far: not at all, or a little. */
  private lights(dark: boolean): void {
    const by = dark ? SEEN.black : DARK.loose
    if (by !== this.dim) {
      this.dim = by
      for (const p of [...this.strips, ...this.fronts]) {
        p.bake({ sunny: 0, dark: () => by })
      }
      this.things.forEach((k) => { k.laid = -1 })
    }
  }

  /* A piece in his light and in that of the old one. */
  private lay(s: Screen, p: Plate, X: number, Y: number, { open, lamp, share }: Within): void {
    if (open >= 1) {
      laySprite(s, p, X, Y)
    }
    if (share !== null) {
      shine(s, p, X, Y, { ...lamp, a: lamp.a * open }, share)
    }
  }

  /* What it has set right falls out of order again, slowly; where it does not come any more all is as it left it. */
  private tidies(s: Screen, X: number, Y: number, dt: number, v: Within): void {
    const { of: { awake, home: { floor }, mind: { does, round } } } = this
    for (const k of this.things) {
      const now = does === 'round' && round.doesS !== null && round.now.is === k.task.is
      k.f = !awake ? 1 : now ? Math.max(k.f > 0.98 ? 0 : k.f, round.share) : Math.max(0, k.f - dt / THING.undoesS)
      const at = Math.round(k.f * TURNED)
      if (at !== k.laid) {
        k.laid = at
        k.p.there.fill(0)
        k.p.lit.fill(0)
        layThing(k.p, k.task.is, k.f)
        k.p.bake({ sunny: 0, dark: () => this.dim })
      }
      const { lamp, share } = v
      const [x, y] = [k.task.x, floor]
      const mid = share === null ? 0 : share(Math.max(-200, Math.min(200, x - lamp.x)), Math.max(-200, Math.min(200, y - 10 - lamp.y)), Math.hypot(x - lamp.x, y - 10 - lamp.y))
      if (v.open >= 1) {
        laySprite(s, k.p, X + x, Y + y)
      }
      if (mid > 0) {
        shine(s, k.p, X + x, Y + y, { ...lamp, x: lamp.x - x, y: lamp.y - y, a: lamp.a * mid * v.open })
      }
    }
  }

  /* Its light, on just the cells it falls on: it takes the place of what light is there, so that two lamps on one wall do not make it white. */
  private falls(s: Screen, X: number, Y: number, open: number): void {
    const { of: { eye, t }, sheets: { rooms }, house, since, dusty, trail, self: { ink: [r, g, b] } } = this
    const { box: { x0, y0, x1 }, at, span } = eye
    for (let y = Math.max(span.y0, -Y); y < Math.min(span.y1, s.h - Y); y++) {
      for (let x = Math.max(span.x0, -X); x < Math.min(span.x1, s.w - X); x++) {
        if (!eye.lit(x, y)) {
          continue
        }
        const o = (y - y0) * (x1 - x0) + x - x0
        const q = ((Y + y) * s.w + X + x) * 4
        const over = house.there[o] === 1
        const ink = over ? house.ink : rooms.ink
        const k = (over ? o : rooms.at(x, y)) * 3
        const near = 1 - Math.sqrt((x - at.x) ** 2 + (y - at.y) ** 2) / EYE.r
        const a = (LIGHT_OF.least + LIGHT_OF.near * near) * open
        since[o] = t
        if (dusty[o] === 1) {
          trail.add(o)
        }
        s.px[q] += (r * (LIGHT_OF.wash + ink[k] / LIGHT_OF.full) - s.px[q]) * a
        s.px[q + 1] += (g * (LIGHT_OF.wash + ink[k + 1] / LIGHT_OF.full) - s.px[q + 1]) * a
        s.px[q + 2] += (b * (LIGHT_OF.wash + ink[k + 2] / LIGHT_OF.full) - s.px[q + 2]) * a
      }
    }
    this.glimmers(s, X, Y, open)
  }

  /* What it was on a while ago, and is not now, still glimmers in the dust. */
  private glimmers(s: Screen, X: number, Y: number, open: number): void {
    const { of: { t, eye: { box: { x0, x1, y0 } } }, trail, since } = this
    const [r, g, b] = INKS.trail
    for (const o of trail) {
      const left = 1 - (t - since[o]) / LIGHT_OF.trailS
      if (left <= 0) {
        trail.delete(o)
      } else if (left < 1) {
        s.add(X + x0 + (o % (x1 - x0)), Y + y0 + Math.floor(o / (x1 - x0)), r, g, b, LIGHT_OF.trail * left * open)
      }
    }
  }

  /* His noise as it runs along the rim of the room, and a thin round on the wall. So far it goes, and no farther. */
  private rings(s: Screen, X: number, Y: number, open: number): void {
    const { of: { noise, eye, eye: { box }, at: { calm } }, rim } = this
    for (const { x, y, reach, t, heard } of noise.rings) {
      const r = calm ? reach : Math.min(reach, t * NOISE.runs)
      const a = open * (1 - Math.max(0, t - reach / NOISE.runs) / NOISE.stays)
      const c = heard ? INKS.heard : INKS.ring
      for (let k = 0; k < rim.length; k += 2) {
        const d = eye.box.far(x, y, rim[k], rim[k + 1])
        if (d <= r && d > r - 5) {
          s.ink(X + rim[k], Y + rim[k + 1], c, a * (0.35 + 0.5 * (1 - (r - d) / 5)))
        }
      }
      const n = Math.max(6, Math.round(r * 2))
      for (let k = 0; k < n; k++) {
        const w = (k / n) * Math.PI * 2
        const [px, py] = [Math.floor(x + Math.cos(w) * r), Math.floor(y + Math.sin(w) * r)]
        if (box.has(px, py) && box.far(x, y, px, py) <= r + 1) {
          s.ink(X + px, Y + py, c, a * LIGHT_OF.ring)
        }
      }
    }
  }

  /* What he is behind lies over him, and his legs hang out of it. */
  before(s: Screen, X: number, Y: number, v: Within): void {
    const { of: { hiding, home, at: { walker, calm }, eye, t }, fronts } = this
    const { at, legs } = hiding
    if (at === null || v.open <= 0) {
      return
    }
    const p = fronts[home.hides.indexOf(at)]
    shadeOf(s, X, Y, at, home.floor)
    laySprite(s, p, X, Y)
    shine(s, p, X, Y, { ...v.lamp, a: 0.5 * v.open, r: 44 })
    paintHidden(s, X, Y, { hide: at, sole: walker.body.y, left: walker.left, out: legs, t: calm ? 0 : t, lit: eye.lit })
  }

  /* The slab in the door, for as long as it stays shut. */
  door(s: Screen, X: number, Y: number): void {
    const { grip: { shut, exit } } = this.of
    if (exit === null || shut <= 0) {
      return
    }
    const { door } = exit
    const y1 = door.y0 + (door.y1 - door.y0) * shut
    for (let y = door.y0; y < y1; y++) {
      for (let x = door.x0; x < door.x1; x++) {
        const edge = x === door.x0 || y >= y1 - 1
        s.ink(X + x, Y + y, edge ? FRAME[3] : (y - door.y0) % 6 === 5 ? SEAM : PLATE[1])
      }
    }
  }
}
