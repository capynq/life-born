import { rampIndex } from '../../render/dither'
import { C } from '../../render/palette'
import { chance, type SceneBrush } from './brush'
import type { SceneSubject } from './look'

type Scene = (b: SceneBrush, s: SceneSubject) => void

const TAU = 2 * Math.PI
const SUN = 5800
const FIRE = [C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale, C.white] as const
const FLASH = [C.white, C.white, C.starPale, C.starYellow] as const
const GIANT = [C.maroon, C.rust, C.starDeepRed, C.starRed, C.ember, C.starOrange] as const
const NEUTRON = [C.starBlue, C.starWhiteBlue, C.white] as const
const DISC = [[9.2, C.rust, C.rust], [8.2, C.ember, C.ember], [7.2, C.starYellow, C.starPale]] as const

const star: Scene = (b, s) => {
  b.sky(s.seed, 12)
  b.star(10, 10, 4.6, s.tempK ?? SUN, 4.5)
}

const ignite: Scene = (b, s) => {
  b.sky(s.seed)
  b.each((x, y) => {
    const d = Math.hypot((x - 10) * 0.85, y - 11)
    const n = chance(s.seed + (x >> 1), y >> 1)
    b.dot(x, y, rampIndex([C.indigo, C.teal, C.cyan], n * 0.5 + 0.5 - d / 22, x, y), 1.25 - d / 9 + (n - 0.5) * 0.6)
  })
  b.burst(10, 10, 8, [C.white, C.starPale, C.starYellow, C.starOrange])
  b.star(10, 10, 3, s.tempK ?? 6000, 1)
}

const metal: Scene = (b, s) => {
  b.sky(s.seed, 6)
  for (let k = 0; k < 90; k++) {
    const a = chance(s.seed, k) * TAU
    const r = 6.2 + chance(s.seed, k + 100) * 3.4
    b.dot(10 + r * Math.cos(a), 10 + r * 0.8 * Math.sin(a), [C.ochre, C.starYellow, C.steel, C.rust, C.cyan][k % 5])
  }
  b.star(10, 10, 4.4, s.tempK ?? SUN, 2)
}

const giant: Scene = (b, s) => {
  b.sky(s.seed)
  b.each((x, y) => {
    const d = Math.hypot(x - 14, y - 13) / 12
    if (d < 1) {
      const n = 0.5 + 0.5 * Math.sin(x * 0.9 + s.seed) * Math.cos(y * 0.8 + x * 0.3)
      b.dot(x, y, rampIndex(GIANT, Math.sqrt(1 - d * d) * 0.95 + (n - 0.5) * 0.3 + 0.12, x, y))
    } else {
      b.dot(x, y, C.maroon, 0.9 - (d - 1) * 5)
    }
  })
  b.ball(2, 3, 2, [C.abyss, C.slate, C.mist], 0.7, 0.7)
}

const dwarf: Scene = (b, s) => {
  b.sky(s.seed)
  b.each((x, y) => {
    const d = Math.hypot(x - 10, (y - 10) * 1.12) + 0.7 * Math.cos(Math.atan2(y - 10, x - 10) * 4 + s.seed)
    if (d > 5 && d < 9.4) {
      b.dot(x, y, d < 6.4 ? C.cyan : d < 7.8 ? C.teal : C.plum, d < 7.8 ? 0.8 : 0.5)
    }
  })
  b.star(10, 10, 1.7, 9500, 2)
}

const flare: Scene = (b, s) => {
  b.sky(s.seed)
  b.star(17.5, 16.5, 6.5, 3600, 2)
  for (let k = 0; k < 40; k++) {
    const t = k / 40
    b.dot(14 - t * 7, 14 - t * 5 - Math.sin(t * 3.1) * 2, t > 0.5 ? C.starPale : C.starOrange)
  }
  b.ring(6, 7, 5.6, C.orchid, 0.8)
  b.burst(6, 7, 6, [C.white, C.white, C.ice, C.starBlue], 0.4)
  b.star(6, 7, 1.8, 9900, 0.5)
}

const nova: Scene = (b, s) => {
  b.sky(s.seed)
  b.each((x, y) => {
    const d = Math.hypot(x - 10, y - 10) + 1.2 * Math.cos(Math.atan2(y - 10, x - 10) * 5 + s.seed)
    if (d > 6 && d < 10) {
      b.dot(x, y, d < 7.4 ? C.peach : d < 8.8 ? C.orchid : C.violet, d < 8.8 ? 0.9 : 0.5)
    }
  })
  b.burst(10, 10, 7, FLASH, 0.4)
  b.star(10, 10, 2.6, 9500, 1)
}

const pulsar: Scene = (b, s) => {
  b.sky(s.seed)
  for (let q = -11; q <= 11; q++) {
    const far = Math.abs(q)
    for (let k = -2; k <= 2; k++) {
      if (Math.abs(k) <= 0.3 + far * 0.2) {
        b.dot(10 + q * 0.8 - k * 0.6, 10 - q * 0.6 - k * 0.8, far < 5 ? C.white : far < 8 ? C.ice : C.cyan, 1.15 - far / 13)
      }
    }
  }
  b.ring(10, 10, 5.5, C.teal, 0.7, 0.5)
  b.ball(10, 10, 2.7, NEUTRON, 0, 0, 0.5)
}

const kilonova: Scene = (b, s) => {
  b.sky(s.seed)
  b.each((x, y) => {
    const dx = x - 10
    const dy = y - 10
    const d = Math.hypot(dx, dy * 1.25)
    if (d > 5.5 && d < 9.6) {
      b.dot(x, y, d < 7 ? C.starYellow : d < 8.4 ? C.ember : C.violet, 0.55 + 0.45 * Math.sin(Math.atan2(dy, dx) * 2 + d * 1.3))
    }
  })
  for (let k = 0; k < 40; k++) {
    const t = k / 40
    const r = 6.5 - t * 4.5
    for (const turn of [0, Math.PI]) {
      b.dot(10 + r * Math.cos(t * 3.6 + turn), 10 + r * 0.8 * Math.sin(t * 3.6 + turn), t < 0.4 ? C.starBlue : C.ice)
    }
  }
  b.ball(7.5, 10, 2.1, NEUTRON, 0, 0, 0.6)
  b.ball(12.5, 10, 2.1, NEUTRON, 0, 0, 0.6)
}

const collide: Scene = (b, s) => {
  b.sky(s.seed)
  for (let k = 0; k < 46; k++) {
    const a = 0.9 + (k % 2) * Math.PI + (chance(s.seed, k) - 0.5) * 1.3
    const r = 3 + chance(s.seed, k + 60) * 8
    b.dot(10 + r * Math.cos(a), 10 + r * Math.sin(a), r < 5.5 ? C.starPale : r < 8 ? C.starOrange : C.rust)
  }
  b.star(6, 13, 4, s.tempK ?? 5200, 1.5)
  b.star(14, 7, 4, 8200, 1.5)
  b.burst(10, 10, 4.5, FLASH, 0.9)
}

const pair: Scene = (b, s) => {
  b.sky(s.seed)
  for (const from of [4.3, 1.15]) {
    b.ring(10, 10, 8.4, C.steel, 1, 0.72, from, 1.5)
  }
  for (const [x, y, side] of [[4, 5, -1], [16, 15, 1]] as const) {
    b.line(x - side, y - side, x - side * 4, y - side * 4, C.slate)
  }
  b.star(4, 5, 3, s.tempK ?? 5400, 2)
  b.star(16, 15, 2.4, 3500, 2)
}

const runaway: Scene = (b, s) => {
  b.sky(s.seed)
  b.galaxy(4, 17, 6, [C.indigo, C.teal, C.cyan, C.ice], [C.starYellow, C.starPale], s.seed, 0.5, -0.4)
  for (let k = 0; k < 12; k++) {
    b.dot(14 - k * 0.8, 6 + k * 0.75, k < 4 ? C.starOrange : k < 8 ? C.rust : C.maroon)
    b.dot(13 - k * 0.8, 6 + k * 0.75, C.maroon, 0.8 - k * 0.07)
  }
  b.star(15, 5, 2.8, s.tempK ?? SUN, 1.5)
}

function shadow(b: SceneBrush, cx: number, cy: number, r: number): void {
  b.each((x, y) => {
    if (Math.hypot(x - cx, y - cy) < r) {
      b.dot(x, y, C.void)
    }
  })
}

const hole: Scene = (b, s) => {
  b.sky(s.seed, 14)
  for (const [r, back] of DISC) {
    b.ring(10, 10, r, back, 1, 0.34, Math.PI, Math.PI)
  }
  shadow(b, 10, 10, 4.4)
  b.ring(10, 10, 4.9, C.starPale)
  for (const [r, , front] of DISC) {
    b.ring(10, 10.6, r, front, 1, 0.34, 0, Math.PI)
  }
}

const jet: Scene = (b, s) => {
  hole(b, s)
  for (let q = 5; q <= 10; q++) {
    for (const side of [1, -1]) {
      b.dot(10 + side * q * 0.25, 10 - side * q, q < 7 ? C.white : q < 9 ? C.ice : C.starBlue)
      b.dot(11 + side * q * 0.25, 10 - side * q, C.starBlue, q / 14)
    }
  }
}

const torn: Scene = (b, s) => {
  b.sky(s.seed)
  for (let k = 0; k < 160; k++) {
    const t = k / 160
    const a = -2.45 + t * 7.4
    const r = 9.5 * (1 - t) ** 0.8 + 3.2
    const ink = FIRE[Math.min(6, 2 + Math.floor(t * 4.6))]
    b.dot(12.5 + r * Math.cos(a), 12 + r * 0.72 * Math.sin(a), ink)
    b.dot(12.5 + (r - 1) * Math.cos(a), 12 + (r - 1) * 0.72 * Math.sin(a), ink, 0.8)
  }
  b.star(3.5, 4, 3.2, s.tempK ?? 5500, 1.5)
  shadow(b, 12.5, 12, 2.7)
}

const holesMerge: Scene = (b, s) => {
  b.sky(s.seed)
  for (const [r, ink] of [[9.6, C.indigo], [7.8, C.teal]] as const) {
    b.ring(10, 10, r, ink, 0.8, 0.9)
  }
  for (const [cx, warm] of [[6, C.starPale], [14, C.starYellow]] as const) {
    b.ring(cx, 10, 4.4, C.ember, 1, 0.4)
    shadow(b, cx, 10, 2.7)
    b.ring(cx, 10, 3, warm)
  }
  b.dot(10, 10, C.white)
}

export const STAR_SCENES = { star, ignite, metal, giant, dwarf, flare, nova, pulsar, kilonova, collide, pair, runaway, hole, jet, torn, holesMerge } as const
