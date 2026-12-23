import { rampIndex } from '../render/dither'
import { C } from '../render/palette'
import { hash32 } from '../sim/rng'
import type { BandId } from '../speedLadder'
import { PICTURE_BOTTOM, PICTURE_TOP } from './clockStrip.constants'

/* The four pictures of the clock's track, each what you see move at that band's rates: planets round a star, a town at night, stars in their cloud, galaxies. A picture is painted from its band's left edge, so a narrow band shows its first part. */
type Ink = (x: number, y: number, c: number) => void
type Painter = (put: Ink, w: number) => void

const chance = (seed: number, k: number): number => hash32(seed, k) / 4294967296

function fill(put: Ink, w: number, at: (x: number, y: number) => number): void {
  for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
    for (let x = 0; x < w; x++) {
      put(x, y, at(x, y))
    }
  }
}

function disc(put: Ink, cx: number, cy: number, r2: number, at: (d2: number) => number): void {
  const reach = Math.ceil(Math.sqrt(r2))
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const d2 = x * x + y * y
      if (d2 <= r2) {
        put(cx + x, cy + y, at(d2))
      }
    }
  }
}

const ORBITS = [[6, C.slate], [10.5, C.slate], [15, C.navy]] as const
const ORBIT_SQUASH = 0.62
const PLANETS = [[7, 4, C.sand, C.rock], [11, 8, C.oceanShallow, C.oceanMid], [15, 4, C.peach, C.rust]] as const

const orbits: Painter = (put, w) => {
  fill(put, w, () => C.void)
  for (const [r, ink] of ORBITS) {
    for (let k = 0; k < 200; k++) {
      const a = (k / 200) * 2 * Math.PI
      put(Math.round(1 + r * Math.cos(a)), Math.round(6 + r * ORBIT_SQUASH * Math.sin(a)), ink)
    }
  }
  disc(put, 1, 6, 9, (d2) => (d2 < 5 ? C.starPale : C.starYellow))
  for (const [x, y, lit, dark] of PLANETS) {
    put(x, y, lit)
    put(x + 1, y, lit)
    put(x, y + 1, lit)
    put(x + 1, y + 1, dark)
  }
}

const DUSK = [C.deep, C.indigo, C.plum, C.rust] as const
const HUT = [[2, 9, C.rust], [3, 9, C.rust], [1, 10, C.sand], [2, 10, C.sand], [3, 10, C.sand], [4, 10, C.sand]] as const
const ROCKET = [[20, 2, C.white], [21, 1, C.white]] as const
/* Where the town's houses start growing into towers, and how wide a house is with its gap. */
const TOWN_FROM = 6
const HOUSE = 3

const peoples: Painter = (put, w) => {
  fill(put, w, (x, y) => rampIndex(DUSK, y / 12, x, y))
  for (let x = 0; x < w; x++) {
    const column = x + 2
    const tall = x < TOWN_FROM ? 2 : 2 + Math.floor(chance(77, Math.floor(column / HOUSE) + 6) * 5) + Math.floor((x - 4) / 8)
    for (let y = PICTURE_BOTTOM + 1 - tall; y <= PICTURE_BOTTOM; y++) {
      put(x, y, column % HOUSE === 2 ? C.abyss : y % 2 === 0 && chance(31, (x + 20) * 9 + y) < 0.6 ? C.starYellow : C.slate)
    }
  }
  for (const [x, y, ink] of [...HUT, ...ROCKET]) {
    put(x, y, ink)
  }
}

const CLOUD = [C.void, C.plum, C.violet, C.orchid] as const
const SUNS = [[6, 6, 4.5, 1, C.white, C.starBlue], [15, 4, 1.5, 0, C.starPale, C.starYellow], [24, 7, 10.7, 4.8, C.ember, C.starRed]] as const
const RAYED = 9

const stars: Painter = (put, w) => {
  fill(put, w, (x, y) => {
    const n = Math.sin((x + 44) * 0.42) + Math.cos(y * 0.6 + (x + 44) * 0.21) + chance(5, ((x + 44) >> 1) * 40 + (y >> 1)) * 0.8
    return rampIndex(CLOUD, 0.2 + n * 0.24, x, y)
  })
  for (const [cx, cy, r2, core, hot, cool] of SUNS) {
    disc(put, cx, cy, r2, (d2) => (d2 <= core ? hot : cool))
    if (r2 < RAYED) {
      const ray = Math.floor(Math.sqrt(r2)) + 1
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        put(cx + dx * ray, cy + dy * ray, cool)
      }
    }
  }
}

const COOL_ARMS = [C.indigo, C.teal, C.cyan, C.ice] as const
const WARM_ARMS = [C.maroon, C.rust, C.ember, C.peach] as const
const SPIRALS = [
  { cx: 9, r: 8.5, squash: 0.62, turn: 0.6, arms: COOL_ARMS },
  { cx: 27, r: 7, squash: 0.66, turn: 3.4, arms: WARM_ARMS },
] as const
const HEART = 0.28
const FAINTEST = 0.18

const galaxies: Painter = (put, w) => {
  fill(put, w, () => C.void)
  for (const g of SPIRALS) {
    for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - g.cx
        const dy = (y - 6) / g.squash
        const r = Math.hypot(dx, dy) / g.r
        const arm = 0.5 + 0.5 * Math.cos(2 * (Math.atan2(dy, dx) - g.turn - 2.4 * Math.log(r + 0.12)))
        const light = Math.exp(-r * 1.3) * (0.3 + arm)
        if (r < HEART) {
          put(x, y, C.starPale)
        } else if (r <= 1 && light > FAINTEST) {
          put(x, y, rampIndex(g.arms, light * 1.3, x, y))
        }
      }
    }
  }
}

export const BAND_PICTURES: Readonly<Record<BandId, Painter>> = { orbits, peoples, stars, galaxies }
