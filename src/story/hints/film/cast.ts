import { bayer, clamp, hash, mix, TAU, type RGB } from '../../base/math'
import { FLAME } from '../../hands/things/inks.constants'
import { paintLoad, type Load } from '../../hands/things/load'
import { SHIP } from '../../land/land.constants'
import { paintLander } from '../../land/view/ship/lander'
import { paintLift, paintShade } from '../../land/view/ship/lift'
import type { Stand } from '../../land/view/ship/hull'
import { newPose, paintFlames, ShipPaint } from '../../paint/shipPaint'
import { newWear, type Wear } from '../../paint/shipWear'
import { shine } from '../../station/look/lights'
import { laySprite, spriteOf, type Drawn } from '../../station/view/sprites'
import { INK, SIGNS, type Sign } from '../hints.constants'
import { rowsAt } from '../keycap'
import { bake, lay, type Sprite } from './bake'
import { CLIFF, FLAT, HUT, LAND, LANDER, SKY, SMOKE_INK, STAR, WARM, WATER } from './film.constants'
import type { Stage } from './stage'

/* Empty space; `ran` moves the stars by. */
export function space({ s }: Stage, ran = 0): void {
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w; i++) {
      s.ink(i, j, SKY[(j / s.h) * 0.9 > bayer(i, j) ? 1 : 0])
    }
  }
  for (let k = 0; k < 16; k++) {
    const deep = 0.3 + 0.7 * hash(k, 3)
    const x = (((hash(k, 1) * s.w - ran * deep) % s.w) + s.w) % s.w
    s.ink(x, hash(k, 2) * s.h, STAR, 0.25 + 0.5 * deep)
  }
}

/* Open ground as one looks down on it. */
export function ground({ s }: Stage): void {
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w; i++) {
      const v = hash((i >> 2) + (j >> 1) * 71, 9) * 0.5 + (j / s.h) * 1.1 + bayer(i, j) * 0.6
      s.ink(i, j, LAND[clamp(Math.floor(v), 0, 2)])
    }
  }
}

const SUNS = Array.from({ length: 3 }, (_, k) => mix(1, 0.34, k / 2))

/* A world, or with `bands` a great one of gas. */
export function world({ s }: Stage, x: number, y: number, r: number, c: RGB, bands = false): void {
  s.glow(x, y, r * 1.7, c, 0.34, 5)
  for (let j = -Math.ceil(r); j <= r; j++) {
    for (let i = -Math.ceil(r); i <= r; i++) {
      if (i * i + j * j > r * r) {
        continue
      }
      const z = Math.sqrt(1 - (i * i + j * j) / (r * r))
      const dark = clamp(Math.floor((1 - (-i / r) * 0.5 - (-j / r) * 0.5 - z * 0.6) * 2.4 + bayer(i + 64, j + 64) * 0.9), 0, 2)
      const k = SUNS[dark] * (bands && Math.sin((j / r) * 7 + Math.sin(i * 0.3) * 0.4) > 0.25 ? 0.72 : 1) * (!bands && hash((i >> 1) + (j >> 1) * 31, 17) > 0.7 ? 0.8 : 1)
      s.set(x + i, y + j, c[0] * k, c[1] * k, c[2] * k)
    }
  }
}

/* A star with its rays. */
export function star({ s }: Stage, x: number, y: number, r: number, c: RGB, a = 1): void {
  s.glow(x, y, 4 + r * 3, c, 0.7 * a, 5)
  s.disc(x, y, r, c, a)
  s.ink(x, y, [255, 255, 255], a)
  for (let k = 1; k <= r + 2; k++) {
    for (const [i, j] of [[k, 0], [-k, 0], [0, k], [0, -k]]) {
      s.ink(x + i, y + j, c, a * (1 - k / (r + 4)))
    }
  }
}

const painter = new ShipPaint()
const pose = newPose()
const whole = newWear()

interface Flown {
  x: number
  y: number
  heading: number
  len: number
  /* 0 to 1. */
  fire?: number
  boost?: number
  lit?: number
  wear?: Wear
}

/* She in space, from above. */
export function ship({ s, t }: Stage, { x, y, heading, len, fire = 0, boost = 0, lit = 0, wear = whole }: Flown): void {
  Object.assign(pose, { x, y, heading, len, main: fire, boost, light: -2.4, lit })
  paintFlames(s, pose, wear, t)
  painter.paint(s, pose, wear, t)
}

type Look = 'shut' | 'open' | 'home' | 'hurt'

const standAt = (x: number, y: number, z: number, look?: Look): Stand => ({ x, y, z: z + SHIP.leg, heading: LANDER.heading, bank: 0, len: LANDER.len, tilt: 1, legs: 1, sun: LANDER.sun, door: look === 'open' || look === 'hurt' ? 1 : 0, heat: 0, tip: 0, moss: 0, home: look === 'home' ? 1 : 0 })

const landers = new Map<Look, Sprite>()

function wearOf(look: Look): Wear {
  const wear = newWear()
  if (look === 'hurt') {
    wear.gone.engine = wear.worst.engine = 0.95
  }
  return wear
}

function landerOf(look: Look): Sprite {
  const wear = wearOf(look)
  return bake(LANDER.w, LANDER.h, (p) => paintLander(p, standAt(LANDER.w / 2, LANDER.h / 2, 0, look), wear, 0))
}

/* She so small as one likes, and not kept; the smallest has no legs. */
export function landerOfSize({ s }: Stage, len: number, look: Look = 'shut'): void {
  const stand = { ...standAt(s.w / 2, s.h / 2, 0, look), len, legs: len > 4 ? 1 : 0 }
  paintShade(s, stand, 0, LANDER.sun, 1)
  paintLander(s, stand, wearOf(look), 0)
}

/* She on the ground, her feet about x, y and `up` over it; under her engines her flames. */
export function lander({ s, t }: Stage, x: number, y: number, look: Look = 'shut', up = 0, fire = 0): void {
  const stand = standAt(x, y, up)
  paintShade(s, stand, up, LANDER.sun, 1)
  paintLift(s, stand, fire, t, false)
  const sprite = landers.get(look) ?? landerOf(look)
  landers.set(look, sprite)
  lay(s, sprite, x, y - up)
}

/* A thing as it lies about, with its shadow while it is `up` over the ground. */
export function thing({ s, t }: Stage, kind: Load, x: number, y: number, up = 0): void {
  for (let i = -6; i <= 6; i++) {
    s.ink(x + i, y + 5, CLIFF[0], up > 0 ? 0.18 : 0.4)
    s.ink(x + i * 0.8, y + 6, CLIFF[0], up > 0 ? 0.14 : 0.3)
  }
  paintLoad(s, { kind, shape: 1 }, x, y - up, t)
}

/* A thing in his hands or in the air. */
export const borne = ({ s, t }: Stage, kind: Load, x: number, y: number): void => paintLoad(s, { kind, shape: 1 }, x, y, t)

/* A lump of ore out of a rock, turned, in the light of a flame. */
export function ore({ s }: Stage, is: Drawn, x: number, y: number, turn = 0): void {
  const plate = spriteOf(is, turn)
  const [X, Y] = [Math.round(x), Math.round(y)]
  laySprite(s, plate, X, Y)
  shine(s, plate, X, Y, { x: -8, y: -14, z: 22, r: 60, c: [255, 236, 214], a: 1.9 })
}

/* A small picture of what comes of it. */
export function sign({ s }: Stage, which: Sign, x: number, y: number): void {
  const { rows, c } = SIGNS[which]
  const [i, j] = [Math.round(x - rows[0].length / 2), Math.round(y - rows.length / 2)]
  rowsAt(s, rows, i + 1, j + 1, INK.dark, 0.8)
  rowsAt(s, rows, i, j, c, 1)
}

/* The warm ring round what would take a thing. */
export function ring({ s, t }: Pick<Stage, 's' | 't'>, x: number, y: number, r = 7, c: RGB = WARM): void {
  s.glow(x, y, r * 2, c, 0.4, 5)
  for (let a = 0; a < 36; a++) {
    if (a % 9 > 2) {
      const b = (a / 36) * TAU + t * 0.4
      s.add(x + Math.cos(b) * r, y + Math.sin(b) * r * 0.8, c[0], c[1], c[2], 0.9)
    }
  }
}

/* The way a world goes round its sun. */
export function round({ s }: Stage, x: number, y: number, r: number, a: number): void {
  const n = Math.ceil(r * TAU)
  for (let k = 0; k < n; k++) {
    s.ink(x + Math.cos((k / n) * TAU) * r, y + Math.sin((k / n) * TAU) * r * FLAT, STAR, a * 0.45)
  }
}

/* Water in a hollow. */
export function pool({ s, t }: Stage, x: number, y: number, rx: number, ry: number): void {
  for (let j = -ry; j <= ry; j++) {
    for (let i = -rx; i <= rx; i++) {
      const d = (i / rx) ** 2 + (j / ry) ** 2
      if (d < 1) {
        const wave = Math.sin(i * 0.5 + j * 1.7 + t * 2) > 0.86
        s.ink(x + i, y + j, WATER[d > 0.72 ? 1 : wave ? 2 : 0])
      }
    }
  }
}

/* The thin hot flame of his torch, from his hand. */
export function flame({ s }: Stage, x0: number, y0: number, x: number, y: number): void {
  s.beam(x0, y0, x, y, [150, 210, 255], 0.6)
  s.glow(x, y, 15, FLAME, 0.85, 5)
  s.disc(x, y, 1, [255, 253, 240])
}

/* Light where something was mended or taken, going out over `f`. */
export function gladness({ s }: Stage, x: number, y: number, f: number): void {
  if (f <= 0 || f >= 1) {
    return
  }
  s.glow(x, y, 9 + f * 12, WARM, 0.8 * (1 - f), 5)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU
    s.ink(x + Math.cos(a) * (6 + f * 10), y + Math.sin(a) * (5 + f * 8), WARM, 1 - f)
  }
}

/* Someone lives there: a hut, and its smoke. */
export function hut({ s, t }: Stage, x: number, y: number): void {
  for (let j = 0; j < 9; j++) {
    const half = j < 6 ? 1 + j : 5
    for (let i = -half; i <= half; i++) {
      s.ink(x + i, y - 9 + j, j < 6 ? HUT[(i + j) & 1] : i === 0 || i === 1 ? CLIFF[0] : HUT[1])
    }
  }
  for (let k = 0; k < 22; k++) {
    const f = (k / 22 + t * 0.12) % 1
    s.disc(x + 1 + Math.sin(f * 5 + t) * 2 * f + f * 4, y - 9 - f * 20, 0.8 + f * 2.2, SMOKE_INK, 0.3 * (1 - f))
  }
}

/* What it is about seen near: the stone of a great rock, its edge at height y. */
export function stone({ s }: Stage, y: number, hollow: { x: number; r: number } | null = null): void {
  for (let i = 0; i < s.w; i++) {
    const top = Math.round(y + Math.sin(i * 0.2) * 1.6 + Math.sin(i * 0.47 + 1))
    const h = hollow === null ? 0 : Math.sqrt(Math.max(0, hollow.r ** 2 - (i - hollow.x) ** 2))
    for (let j = top + Math.round(h); j < s.h; j++) {
      const v = hash((i >> 2) + (j >> 2) * 43, 12)
      s.ink(i, j, j < top + h + 2 ? [150, 128, 124] : v > 0.6 ? [104, 86, 88] : v > 0.25 ? [86, 70, 76] : [70, 57, 66])
    }
  }
}

/* A chasm from the top of the picture to its foot, or `level` from one side to the other. */
export function gap({ s }: Stage, from: number, to: number, level = false): void {
  for (let j = 0; j < (level ? s.w : s.h); j++) {
    const [a, b] = [from + Math.sin(j * 0.6) * 1.5, to + Math.sin(j * 0.5 + 2) * 1.5]
    for (let i = Math.round(a); i <= b; i++) {
      s.ink(level ? j : i, level ? i : j, i < a + 5 ? CLIFF[1] : CLIFF[0])
    }
  }
}
