import { rampIndex } from '../../render/dither'
import { C } from '../../render/palette'
import { chance, type SceneBrush } from './brush'
import type { SceneSubject } from './look'

type Scene = (b: SceneBrush, s: SceneSubject) => void

const TAU = 2 * Math.PI
export const COOL_ARMS = [C.deep, C.indigo, C.teal, C.cyan, C.ice, C.white] as const
export const WARM_HEART = [C.starOrange, C.starYellow, C.starPale, C.white] as const
const WARM_ARMS = [C.maroon, C.rust, C.ember, C.peach, C.starPale] as const
const BANG = [C.void, C.plum, C.violet, C.ember, C.starYellow, C.white] as const

const bang: Scene = (b) => {
  b.ground(BANG, (x, y) => {
    const d = Math.hypot(x - 10, y - 10)
    return 1.25 - d / 9.5 + 0.22 * Math.cos(Math.atan2(y - 10, x - 10) * 6 + d)
  })
}

const forms: Scene = (b, s) => {
  b.sky(s.seed, 7)
  b.galaxy(10, 10, 10, COOL_ARMS, WARM_HEART, s.seed)
}

const disc: Scene = (b, s) => {
  b.sky(s.seed, 7)
  b.galaxy(10, 10, 9.8, COOL_ARMS, WARM_HEART, s.seed, 0.94, 0)
}

const merge: Scene = (b, s) => {
  b.sky(s.seed, 5)
  for (let k = 0; k < 16; k++) {
    const t = k / 16
    b.dot(4 - t * 3, 5 + t * 13, C.cyan, 0.9 - t * 0.7)
    b.dot(16 + t * 4, 15 - t * 12, C.peach, 0.9 - t * 0.7)
  }
  b.galaxy(6.3, 7.5, 6.2, COOL_ARMS, WARM_HEART, s.seed, 0.7, 0.5)
  b.galaxy(13.5, 12.5, 5.8, WARM_ARMS, WARM_HEART, s.seed + 1, 0.6, -0.4)
}

const quasar: Scene = (b, s) => {
  b.sky(s.seed, 6)
  b.galaxy(10, 10.5, 10, COOL_ARMS, WARM_HEART, s.seed, 0.34, 0.3)
  for (let q = 1; q < 11; q++) {
    for (const side of [1, -1]) {
      b.dot(10 + side * q * 0.3, 10.5 - side * q, q < 4 ? C.white : q < 7 ? C.ice : C.starBlue)
      if (q > 5) {
        b.dot(10 + side * (q * 0.3 + 1), 10.5 - side * q, C.starBlue, 0.6)
      }
    }
  }
  b.star(10, 10.5, 2.2, 9900, 1.5)
}

/* An age of starlight: how many stars shine, how hot, and how much gas is left between them. */
function age(b: SceneBrush, seed: number, count: number, heats: readonly number[], gas: number): void {
  b.sky(seed, 8)
  b.each((x, y) => {
    const n = 0.5 + 0.25 * Math.sin(x * 0.55 + seed) + 0.25 * Math.cos(y * 0.6 + x * 0.25)
    b.dot(x, y, rampIndex([C.navy, C.plum, C.violet, C.orchid], n * gas, x, y), n * gas)
  })
  for (let k = 0; k < count; k++) {
    const x = 2 + ((k * 7 + chance(seed, k) * 4) % 17)
    const y = 2 + ((k * 5 + chance(seed, k + 40) * 5) % 17)
    const r = 1.1 + chance(seed, k + 80) * 1.1
    b.star(Math.round(x), Math.round(y), r, heats[k % heats.length], 1.6)
  }
}

const peak: Scene = (b, s) => age(b, s.seed, 9, [9500, 7000, 9500, 5600], 0.95)
const waning: Scene = (b, s) => age(b, s.seed, 5, [5600, 4300, 6800], 0.5)
const dim: Scene = (b, s) => age(b, s.seed, 3, [3200, 3400], 0)

const last: Scene = (b, s) => {
  b.sky(s.seed, 4)
  b.star(10, 10, 2.4, 3100, 7)
}

const crunch: Scene = (b, s) => {
  b.sky(s.seed, 3)
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * TAU + chance(s.seed, k) * 0.2
    const from = 7 + chance(s.seed, k + 30) * 6
    for (let r = from; r > 3; r -= 0.8) {
      b.dot(10 + r * Math.cos(a), 10 + r * Math.sin(a), r > 9 ? C.maroon : r > 6.5 ? C.rust : r > 4.5 ? C.starOrange : C.starYellow, r > from - 1.6 ? 1 : 0.8)
    }
  }
  b.star(10, 10, 3.6, 7000, 1.5)
}

const rip: Scene = (b, s) => {
  b.sky(s.seed, 5)
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * TAU + chance(s.seed, k) * 0.25
    const from = 3.5 + chance(s.seed, k + 30) * 4
    const long = 1.5 + from * 0.45
    b.line(10 + from * Math.cos(a), 10 + from * Math.sin(a), 10 + (from + long) * Math.cos(a), 10 + (from + long) * Math.sin(a), [C.violet, C.orchid, C.cyan, C.teal, C.ice][k % 5], from < 5 ? 1 : 0.8)
  }
}

const freeze: Scene = (b, s) => {
  b.sky(s.seed, 14)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + TAU / 12
    b.line(10, 10, 10 + 9 * Math.cos(a), 10 + 9 * Math.sin(a), C.cyan)
    for (const turn of [-TAU / 6, TAU / 6]) {
      const [x, y] = [10 + 5.5 * Math.cos(a), 10 + 5.5 * Math.sin(a)]
      b.line(x, y, x + 2.6 * Math.cos(a + turn), y + 2.6 * Math.sin(a + turn), C.teal)
    }
  }
  b.ball(10, 10, 3.6, [C.teal, C.cyan, C.ice, C.white], -0.5, -0.6, 0.3)
}

export const SKY_SCENES = { bang, forms, disc, merge, quasar, peak, waning, dim, last, crunch, rip, freeze } as const
