import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { turnOf } from '../turnOf'
import type { MarkBrush, MarkCells } from './markLayer'
import { smooth, type MarkPlace } from './markPlace'
import { noiseAt } from './noiseSheet'
import { BOW_HOT, BOW_HOT_INKS, BOW_INKS, BOW_LOOK } from './rare.constants'

const TAU = 2 * Math.PI
const STEPS = 256
const { ahead, round } = BOW_LOOK

/* By the angle from the way it goes: where gas met by a wind that blows evenly all round comes to rest (Wilkin 1996), in radii, and how bright it is there. */
const front = new Float32Array(STEPS + 1)
const faded = new Float32Array(STEPS + 1)
const hotFaded = new Float32Array(STEPS + 1)
for (let i = 0; i <= STEPS; i++) {
  const a = Math.max(0.02, (i / STEPS) * round)
  front[i] = (ahead * Math.sqrt(3 * (1 - a / Math.tan(a)))) / Math.sin(a)
  faded[i] = Math.exp(-a * BOW_LOOK.fade) * (1 - smooth(BOW_LOOK.fadeFrom, round, a))
  hotFaded[i] = faded[i] * (1 - smooth(BOW_HOT.round[0], BOW_HOT.round[1], a))
}

function inkOf(light: number, inks: readonly number[], x: number, y: number): number {
  return Math.min(inks.length, Math.floor(light * inks.length + 1 - bayer(x, y))) - 1
}

/* The way the star goes on the screen, and whether it is hot enough to light the gas within its bow. */
export interface BowWay {
  x: number
  y: number
  hot: boolean
}

function paintBow(cells: MarkCells, from: number, to: number, at: MarkPlace, { x: wayX, y: wayY, hot }: BowWay, time: number): void {
  const { x: cx, y: cy, id } = at
  const r = at.r * at.open
  const { left, top, width, data } = cells
  const long = Math.hypot(wayX, wayY)
  if (long === 0) {
    return
  }
  const [cos, sin] = [wayX / long, wayY / long]
  const seed = hash32(id, BOW_LOOK.salt) & 255
  const gain = at.dim
  const least = (ahead * BOW_LOOK.from * r) ** 2
  for (let y = top + from; y < top + to; y++) {
    const dy = y + 0.5 - cy
    for (let x = left; x < left + width; x++) {
      const dx = x + 0.5 - cx
      const square = dx * dx + dy * dy
      if (square < least) {
        continue
      }
      const side = dy * cos - dx * sin
      const angle = turnOf(dx * cos + dy * sin, Math.abs(side)) * TAU
      if (angle >= round) {
        continue
      }
      const i = ((angle / round) * STEPS) | 0
      let out = Math.sqrt(square) / (r * front[i])
      if (out < BOW_LOOK.from || out > BOW_LOOK.to) {
        continue
      }
      const half = side < 0 ? seed : seed + 128
      const flow = time * BOW_LOOK.flow
      const apart = smooth(0, BOW_LOOK.nose, angle)
      out += apart * BOW_LOOK.waver * (noiseAt(angle * BOW_LOOK.waverPoints - flow, half) - 0.5)
      const strand = BOW_LOOK.least + BOW_LOOK.more * smooth(BOW_LOOK.tornFrom, BOW_LOOK.tornTo, noiseAt(out * BOW_LOOK.across, angle * BOW_LOOK.along - flow + half))
      const torn = 1 + apart * (strand - 1)
      const skin = Math.exp(out < 1 ? (out - 1) * BOW_LOOK.inside : (1 - out) * BOW_LOOK.outside)
      const k = inkOf((skin * faded[i] * torn * BOW_LOOK.gain - BOW_LOOK.floor) * gain, BOW_INKS, x, y)
      if (k >= 0) {
        data[(y - top) * width + x - left] = k + 1
        continue
      }
      if (hot && out < 1) {
        const j = inkOf((Math.exp(-(((out - BOW_HOT.at) * BOW_HOT.thin) ** 2)) * hotFaded[i] * torn * BOW_HOT.gain - BOW_HOT.floor) * gain, BOW_HOT_INKS, x, y)
        if (j >= 0) {
          data[(y - top) * width + x - left] = BOW_INKS.length + j + 1
        }
      }
    }
  }
}

/* The gas a runaway star piles up before it, drawn before the star. A hot star lights more of it within. */
export const BOW_BRUSH: MarkBrush<BowWay> = {
  slot: 3,
  inks: [...BOW_INKS, ...BOW_HOT_INKS],
  light: (k) => (k < BOW_INKS.length ? (BOW_LOOK.light * (k + 1)) / BOW_INKS.length : 0),
  through: () => 1,
  wide: BOW_LOOK.reach,
  tall: BOW_LOOK.reach,
  least: BOW_LOOK.far,
  pace: (BOW_LOOK.flow / BOW_LOOK.along) * BOW_LOOK.reach * 0.5,
  paint: paintBow,
}
