import { hash32 } from '../../../sim/rng'
import type { Plate } from '../bake/plate'
import type { TownGuide } from '../bake/guide'
import { FORE } from '../land/field'
import type { Layers } from '../layers'
import { M } from '../mats.constants'
import { puff } from './air'
import type { Brush } from './brush'
import { BURN, CAMP, FLAMES, FLICKER, LINE, NO_CAMP, PYRE, SHOT, WATCHES } from './siege.constants'

/* A war at the gates of a town that is shown. */
export interface CityWar {
  seed: number
  devast: number
  /* The way to the land the enemy holds (x east, y south, of length 1); null when it holds none near: then nobody camps before the town. */
  toward: readonly [number, number] | null
  /* The enemy's colour, 0 to 255 each. */
  enemy: readonly [number, number, number]
  /* 1 while the war is fought, falling to 0 as its mark fades on the globe. */
  alpha: number
}

const unit = (seed: number, k: number): number => (hash32(seed, k) >>> 8) / 16777216
const NOWHERE: readonly [number, number] = [0, 0]
const part = (v: number): number => v - Math.floor(v)

export const housesBurning = (devast: number): number => Math.min(BURN.most, BURN.least + Math.floor(devast / BURN.per))

const inked = (rgb: readonly number[], much: number): number => ((255 << 24) | (Math.round(rgb[2] * much) << 16) | (Math.round(rgb[1] * much) << 8) | Math.round(rgb[0] * much)) >>> 0

/* The war as it is seen from above one town: houses burn on the side of the enemy, his tents stand in the fields before it under his colour, his men in a line, and now and then something flies over the walls. All of it is reckoned from the time. */
export class Siege {
  private readonly burning = new Int16Array(BURN.most)
  private readonly tents = new Float32Array(CAMP.tents * 2)
  private burns = 0
  private pitched = 0
  private x = 0
  private y = 0
  private readonly planned = new Float64Array(7).fill(NaN)
  private readonly asked = new Float64Array(7)

  constructor(private readonly guide: TownGuide) {}

  draw(brush: Brush, plate: Plate, war: CityWar, layers: Layers, up: number, time: number, still: boolean): void {
    this.plan(brush, plate, war, layers)
    const day = 0.42 + 0.58 * Math.min(1, Math.max(0, up * 2.5 + 0.4))
    const [light, dark] = [inked(war.enemy, day), inked(war.enemy, day * 0.6)]
    const at = still ? 0 : time
    const tents = Math.round(this.pitched * Math.min(1, war.alpha * 1.4))
    for (let k = 0; k < tents; k++) {
      this.tent(brush, k, light, dark, at)
    }
    if (tents > 0 && war.toward !== null) {
      this.line(brush, war, war.toward, light, at)
      if (!still && war.alpha > 0.5 && this.burns > 0) {
        this.shot(brush, war.seed, at)
      }
    }
    const burns = Math.ceil(this.burns * war.alpha)
    for (let k = 0; k < burns; k++) {
      this.fire(brush, plate, k, at)
    }
  }

  /* Which houses burn and where the tents stand: found again only when the town or the picture has changed. */
  private plan(brush: Brush, plate: Plate, war: CityWar, layers: Layers): void {
    if (!this.changed(war, layers.now, plate.frame.w, plate.frame.h)) {
      return
    }
    const [dx, dy] = war.toward ?? NOWHERE
    const { net, x, y } = this.guide
    const inside = (k: number): boolean => this.shows(plate, net.doorX[k], net.doorY[k], 8)
    const order = Array.from({ length: Math.min(layers.now, net.doorX.length) }, (_, k) => k)
      .filter((k) => layers.status[k] === 1 && net.door[k] >= 0 && inside(k))
      .map((k) => ({ k, far: (net.doorX[k] - x) * dx + (net.doorY[k] - y) * dy }))
      .sort((a, b) => b.far - a.far)
    const front = order.slice(0, Math.max(BURN.most, Math.ceil(order.length * 0.35)))
    this.burns = Math.min(housesBurning(war.devast), front.length)
    for (let b = 0; b < this.burns; b++) {
      this.burning[b] = front[Math.floor(((b + unit(war.seed, b)) / this.burns) * front.length)].k
    }
    this.pitched = 0
    if (war.toward !== null) {
      this.pitch(brush, plate, war.seed, war.toward, (order[0]?.far ?? 0) + CAMP.before)
    }
  }

  /* Whether what the plan was made from is other than the last time. */
  private changed(war: CityWar, now: number, w: number, h: number): boolean {
    const { asked, planned } = this
    asked.set(war.toward ?? NOWHERE)
    asked[2] = war.seed
    asked[3] = housesBurning(war.devast)
    asked[4] = now
    asked[5] = w
    asked[6] = h
    let other = false
    for (let k = 0; k < asked.length; k++) {
      other ||= asked[k] !== planned[k]
    }
    planned.set(asked)
    return other
  }

  private pitch(brush: Brush, plate: Plate, seed: number, [dx, dy]: readonly [number, number], out: number): void {
    const { x, y } = this.guide
    let far = out
    while (far > CAMP.edge && !this.shows(plate, x + dx * far, y + dy * far, CAMP.edge)) {
      far -= 2
    }
    this.x = x + dx * far
    this.y = y + dy * far
    for (let t = 0; t < CAMP.tents * 3 && this.pitched < CAMP.tents; t++) {
      const [along, back] = [(unit(seed, 40 + t * 2) - 0.5) * CAMP.wide, (unit(seed, 41 + t * 2) - 0.5) * CAMP.deep]
      const [tx, ty] = [this.x - dy * along + dx * back, this.y + dx * along + dy * back]
      if (this.free(brush, plate, tx, ty) && this.apart(tx, ty)) {
        this.tents[this.pitched * 2] = tx
        this.tents[this.pitched * 2 + 1] = ty
        this.pitched++
      }
    }
  }

  private shows(plate: Plate, x: number, y: number, edge: number): boolean {
    const { w, h, ox, oy } = plate.frame
    const [i, j] = [x + ox, y * FORE + oy]
    return i >= edge && i < w - edge && j >= edge && j < h - edge
  }

  /* Open ground: dry, and nothing that stands on it or before it. */
  private free(brush: Brush, plate: Plate, x: number, y: number): boolean {
    if (!this.shows(plate, x, y, 6) || NO_CAMP.has(brush.matAt(x, y))) {
      return false
    }
    const { w, ox, oy } = plate.frame
    const foot = Math.round(y * FORE) + oy
    for (let i = -3; i <= 3; i++) {
      if (plate.rows[foot * w + Math.round(x) + ox + i] > foot + 5) {
        return false
      }
    }
    return true
  }

  private apart(x: number, y: number): boolean {
    for (let k = 0; k < this.pitched; k++) {
      if (Math.abs(this.tents[k * 2] - x) < 8 && Math.abs(this.tents[k * 2 + 1] - y) < 7) {
        return false
      }
    }
    return true
  }

  private tent(brush: Brush, k: number, light: number, dark: number, time: number): void {
    const [x, y] = [this.tents[k * 2], this.tents[k * 2 + 1]]
    for (let z = 0; z < 4; z++) {
      for (let i = z - 3; i <= 3 - z; i++) {
        brush.ink(x, y, z, i <= 0 ? light : dark, i)
      }
      brush.dot(x, y, z, M.dark, 4 - z)
    }
    brush.dot(x, y, 0, M.dark, -1)
    if (k >= WATCHES) {
      return
    }
    for (let z = 4; z < 10; z++) {
      brush.dot(x, y, z, M.timberDark)
    }
    const wave = part(time * 0.7 + k * 0.4) < 0.5 ? 1 : 0
    for (let i = 1; i <= 4; i++) {
      brush.ink(x, y, 9 - (i > 2 ? wave : 0), light, i)
      brush.ink(x, y, 8 - (i > 2 ? wave : 0), dark, i)
    }
    this.flame(brush, x - 6, y + 3, 0, 2, k, time)
  }

  /* His men before the camp, two deep, never quite still. */
  private line(brush: Brush, war: CityWar, [dx, dy]: readonly [number, number], light: number, time: number): void {
    const men = Math.round(LINE.men * war.alpha)
    for (let m = 0; m < men; m++) {
      const along = ((m >> 1) - LINE.men / 4) * LINE.step + (unit(war.seed, 200 + m) - 0.5) * 1.6
      const before = LINE.before + (m & 1) * 4 + Math.sin(time * 0.5 + unit(war.seed, 300 + m) * 6) * LINE.sway
      const [x, y] = [this.x - dy * along - dx * before, this.y + dx * along - dy * before]
      if (NO_CAMP.has(brush.matAt(x, y))) {
        continue
      }
      brush.ink(x, y, 0, light)
      brush.dot(x, y, 1, M.dark)
    }
  }

  /* A burning thing thrown from the camp to one of the houses on fire. */
  private shot(brush: Brush, seed: number, time: number): void {
    const n = Math.floor(time / SHOT.every)
    const t = (time - n * SHOT.every) / SHOT.flies
    if (t >= 1) {
      return
    }
    const lot = this.burning[Math.floor(unit(seed, 500 + n) * this.burns)]
    const from = Math.floor(unit(seed, 900 + n) * this.pitched) * 2
    const { net } = this.guide
    for (let k = 0; k < 4; k++) {
      const s = t - k * 0.02
      if (s >= 0) {
        const [x, y] = [this.tents[from] + (net.doorX[lot] - this.tents[from]) * s, this.tents[from + 1] + (net.doorY[lot] - this.tents[from + 1]) * s]
        brush.dot(x, y, 4 + 4 * SHOT.high * s * (1 - s), k === 0 ? M.lamp : k === 1 ? M.fire : M.ember)
      }
    }
  }

  private fire(brush: Brush, plate: Plate, k: number, time: number): void {
    const { net } = this.guide
    const lot = this.burning[k]
    const [x, y] = [net.doorX[lot], net.doorY[lot]]
    const { ox, oy } = plate.frame
    const foot = Math.round(y * FORE) + oy
    for (let n = 0; n < PYRE.puffs; n++) {
      const t = part(time / PYRE.life + n / PYRE.puffs + unit(k, 7))
      const i = Math.round(x) + ox + Math.round(PYRE.drift * t * (0.3 + 0.7 * t) + Math.sin(t * 5 + k) * 1.2)
      puff(brush, i, foot - 8 - Math.round(PYRE.up * t * (1.4 - 0.4 * t)), Math.round(1 + t * PYRE.wide), t < 0.6 ? M.char : M.ash, t > 0.62)
    }
    this.flame(brush, x, y, 2, FLAMES, k + 9, time)
  }

  private flame(brush: Brush, x: number, y: number, z: number, many: number, seed: number, time: number): void {
    const step = Math.floor(time * FLICKER + seed * 0.37)
    for (let n = 0; n < many; n++) {
      const wide = many > 4 ? 9 : 2
      const high = Math.floor(unit(seed * 31 + step, n) * (many > 4 ? 9 : 2))
      const i = Math.round((unit(seed, n) - 0.5) * wide)
      brush.dot(x, y, z + high, high > 5 ? M.ember : high > 1 ? M.fire : M.lamp, i)
      brush.dot(x, y, z + high + 1, M.ember, i)
    }
  }
}
