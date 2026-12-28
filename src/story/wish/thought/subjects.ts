import { clamp, TAU, type RGB } from '../../base/math'
import { gladness, ground, hut, lander, pool, ship, sign, space, world } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import { BLUE, LAND, WARM } from '../../hints/film/film.constants'
import { hull } from '../../hints/film/stationFilms'
import type { Stage } from '../../hints/film/stage'
import { paintRound } from '../../rounds/paintRounds'
import { SIZES } from '../../rounds/rounds.constants'
import { strikes } from './deeds'
import { AFAR, GIVEN, GREENED, GROWN, HAMMER, HOUSES, LIMB, PANE, RIBS, SEEN, SPROUTS, STANDS, UP, WOUNDED, YEARS } from './subjects.constants'

/* The round of a ground against the sky, its top at height y. */
function limb({ s }: Stage, y: number, r: number, inks: readonly RGB[]): void {
  for (let i = 0; i < s.w; i++) {
    const top = Math.round(y + r - Math.sqrt(r * r - (i - s.w / 2) ** 2))
    for (let j = top; j < s.h; j++) {
      s.ink(i, j, inks[j === top ? 2 : j - top < 4 ? 1 : 0])
    }
  }
}

/* A thick arrow that points up, its tip at x, y. */
function up({ s }: Stage, x: number, y: number, a: number): void {
  for (let j = 0; j < UP.high; j++) {
    const half = j < UP.head ? j : UP.stem
    for (let i = -half; i <= half; i++) {
      s.ink(x + i + 1, y + j + 1, [6, 8, 16], a * 0.7)
      s.ink(x + i, y + j, WARM, a)
    }
  }
}

/* She goes up from a ground on her fire, straight into the sky. */
export function rising(k: Stage): void {
  space(k)
  limb(k, LIMB.y, LIMB.r, LAND)
  const y = 23 - 7 * k.at(0.1, 1)
  k.s.glow(16, y + 12, 15, WARM, 0.9, 5)
  ship(k, { x: 16, y, heading: -Math.PI / 2, len: 17, fire: 1, lit: 1 })
  up(k, 35, 7 - Math.round(2 * k.at(0.1, 1)), 1)
  strikes(k, 'shift', 0.25, 29, 24)
}

/* She came down on a ground: whole, her fire out, she stands on her legs as the dust of it settles. */
export function standing(k: Stage): void {
  const { x, y, len, hips, feet, foot, ink, dark, dust } = STANDS
  space(k)
  limb(k, foot, LIMB.r * 2, LAND)
  const f = k.at(0.05, 0.7)
  for (const side of [-1, 1]) {
    const to = x + side * feet
    k.s.stroke(x + side * hips, y + 5, to, foot + 1, dark, 1)
    k.s.stroke(x + side * hips, y + 4, to, foot, ink, 1)
    for (let i = -2; i <= 2; i++) {
      k.s.ink(to + i, foot + 1, ink)
      k.s.ink(to + i, foot + 2, dark)
    }
    for (let n = 0; n < 3 && f < 1; n++) {
      k.s.disc(to + side * (2 + n * 2 + f * 5), foot - n * f * 2, 1.8 * (1 - f), dust)
    }
  }
  ship(k, { x, y, heading: -Math.PI / 2, len, lit: 0 })
  gladness(k, x, y - 4, (k.f - 0.6) / 0.35)
}

/* Her side so near that it fills the picture: a new plate lies over the hole, and the hammer comes down on it. */
export function plated(k: Stage): void {
  const { x, y, w, h } = WOUNDED
  hull(k, 0, k.s.w, 0)
  const on = k.at(0, 0.3)
  for (let j = -h - 2; j <= h + 2; j++) {
    for (let i = -w - 2; i <= w + 2; i++) {
      k.s.ink(x + i, y + j, [10, 10, 18], Math.abs(i) + Math.abs(j) > w + h + 1 ? 0 : 0.9)
    }
  }
  const down = Math.round((1 - on) * 14)
  for (let j = -h; j <= h; j++) {
    for (let i = -w; i <= w; i++) {
      const edge = Math.abs(i) === w || Math.abs(j) === h
      const nail = Math.abs(i) === w - 2 && Math.abs(j) === h - 2
      k.s.ink(x + i, y + j + down, nail ? [92, 58, 40] : edge ? [255, 206, 150] : (i + j) % 7 === 0 ? [226, 150, 96] : [208, 128, 78])
    }
  }
  const hit = on < 1 ? 0 : Math.max(0, Math.sin((k.f - 0.3) * TAU * 2.5))
  hammer(k, 20 + (1 - hit) * 2, 12 - (1 - hit) * 4)
  gladness(k, 20, 20, on < 1 ? 0 : 0.2 + 0.7 * (1 - hit))
}

function hammer({ s }: Stage, x: number, y: number): void {
  for (let k = 0; k <= HAMMER.long; k++) {
    for (let n = -1; n <= 1; n++) {
      s.ink(x + 4 + k, Math.round(y - k * 0.25) + n, n === 1 ? [96, 62, 40] : [206, 146, 88])
    }
  }
  for (let j = -HAMMER.h; j <= HAMMER.h; j++) {
    for (let i = -HAMMER.w; i <= HAMMER.w; i++) {
      const rim = Math.abs(j) === HAMMER.h || Math.abs(i) === HAMMER.w
      s.ink(x + i, y + j, rim ? [30, 34, 50] : i < 0 ? [232, 238, 250] : [160, 170, 194])
    }
  }
}

/* What grows behind her round window in the light of a lamp, and he before it, who breathes. */
export function garden(k: Stage): void {
  const { x, y, r } = PANE
  hull(k, 0, k.s.w, 0)
  k.s.disc(x, y, r + 2, [206, 214, 232])
  k.s.disc(x, y, r, [16, 40, 36])
  k.s.glow(x, y - 4, r, GROWN, 0.5 + 0.5 * k.at(0.1, 0.6), 5)
  for (const [n, i] of [-7, 0, 7].entries()) {
    sign(k, 'flower', x + i, y + (n === 1 ? 5 : 8) - (n === 1 ? 6 : 4) * k.at(n * 0.12, n * 0.12 + 0.4))
  }
  hero(k, 8, 33, { face: 'front' })
}

/* Between two long beams a ship is made: her front is whole, her back still ribs. */
export function making(k: Stage): void {
  space(k)
  for (const y of [5, 30]) {
    for (let i = 0; i < k.s.w; i++) {
      for (let j = 0; j < 3; j++) {
        k.s.ink(i, y + j, j === 1 && i % 4 < 2 ? [20, 24, 48] : j === 0 ? [164, 173, 192] : [92, 102, 128])
      }
    }
  }
  for (const x of [8, 36]) {
    k.s.stroke(x, 8, x, 13, [92, 102, 128], 1)
    k.s.stroke(x, 24, x, 30, [92, 102, 128], 1)
  }
  ship(k, { x: 26, y: 18, heading: 0, len: 25, lit: 1 })
  for (let i = 10; i < RIBS.till; i++) {
    for (let j = -7; j <= 7; j++) {
      const bow = 3 + (i - 10) * 0.25
      k.s.ink(i, 18 + j, i % 4 === 0 && Math.abs(j) <= bow ? RIBS.c : j === 0 ? RIBS.c : [10, 12, 26])
    }
  }
  const at = 18 + Math.round(5 * Math.sin(k.t * 1.3))
  k.s.glow(RIBS.till, at, 11, [190, 226, 255], 0.6 + 0.4 * Math.sin(k.t * 21), 5)
  k.s.disc(RIBS.till, at, 1, [255, 255, 255])
}

/* One of the makers stands before him on their deck and gives him a hammer, from hand to hand. */
export function makers(k: Stage): void {
  space(k)
  hull(k, 0, k.s.w, 29)
  const { him, maker, y, from, to } = GIVEN
  const over = k.at(0.25, 0.6)
  hero(k, him, 29)
  person(k, maker, 29, true)
  given(k, Math.round(from + (to - from) * over), y)
  gladness(k, to, y - 4, (k.f - 0.6) / 0.35)
}

/* The hammer as it is given: small, its head up. */
function given({ s }: Stage, x: number, y: number): void {
  for (let j = -1; j <= 7; j++) {
    s.ink(x, y + j, [226, 160, 96])
    s.ink(x + 1, y + j, [140, 90, 56])
  }
  for (let j = -5; j < 0; j++) {
    for (let i = -4; i <= 5; i++) {
      s.ink(x + i, y + j, j === -5 ? [240, 246, 255] : j === -1 ? [92, 102, 128] : [176, 186, 210])
    }
  }
}

/* A strange ground under another sun. */
export function elsewhere(k: Stage): void {
  space(k)
  k.s.glow(14, 15, 30, AFAR.sun, 0.8, 6)
  k.s.disc(14, 15, 8, AFAR.sun)
  k.s.disc(14, 15, 6, [226, 250, 255])
  world(k, 35, 8, 4, [232, 160, 110], true)
  limb(k, 25, 70, AFAR.ground)
  ship(k, { x: 31, y: 21 - 2 * Math.sin(k.f * TAU), heading: -0.35, len: 13, fire: 0.5, lit: 1 })
}

/* Her light lies on a world, wide as a fan, and goes over it. */
export function sweeps(k: Stage): void {
  space(k)
  world(k, 32, 14, 11, [110, 178, 120])
  const way = Math.sin(k.f * TAU) * 0.18
  for (let n = -7; n <= 7; n++) {
    const a = -0.6 + way + n * 0.032
    k.s.beam(12, 27, 12 + Math.cos(a) * 28, 27 + Math.sin(a) * 28, BLUE, Math.abs(n) === 7 ? 0.8 : 0.22)
  }
  ship(k, { x: 9, y: 29, heading: -0.6, len: 13, lit: 1 })
  strikes(k, 'q', 0.25, 3, 3)
}

/* What her light tells of that world: whether there is water, a leaf, a house. */
export function told(k: Stage): void {
  space(k)
  world(k, 22, 43, 24, [110, 178, 120])
  SEEN.forEach(({ x, y, is }, n) => {
    const a = k.at(n * 0.2, n * 0.2 + 0.2)
    if (a < 0.3) {
      return
    }
    k.s.stroke(x, y + 7, x + (22 - x) * 0.25, 25, BLUE, a * 0.8)
    paintRound(k.s, is, k.told[is], x, y, Math.round(SIZES.small.r * a), 1)
  })
}

/* He wades into the water, and where his boots stood it grows green. */
export function wades(k: Stage): void {
  ground(k)
  pool(k, 28, 25, 17, 9)
  const way = k.at(0, 0.6)
  for (const [n, [x, y]] of SPROUTS.entries()) {
    const a = k.at(0.35 + n * 0.1, 0.55 + n * 0.1)
    if (a > 0) {
      k.s.glow(x, y, 8, GROWN, 0.6 * a, 4)
      k.s.disc(x, y, 2.4 * a, GROWN)
    }
  }
  hero(k, 5 + 20 * way, 34 - 6 * way, { gait: way > 0 && way < 1 ? 0.01 + k.f * 7 : 0 })
  strikes(k, 'd', 0.25, 32, 3)
}

/* From that place life goes over the whole world. */
export function greens(k: Stage): void {
  const { x, y, r, from, c } = GREENED
  space(k)
  world(k, x, y, r, c)
  const reach = r * 2.1 * k.at(0.05, 0.95)
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const near = Math.hypot(i - from.x, j - from.y) + 3 * Math.sin(i * 0.9 + j * 1.7)
      if (i * i + j * j < r * r - 2 && near < reach && Math.sin(i * 0.5) + Math.cos(j * 0.6 + i * 0.2) > -0.7) {
        k.s.ink(x + i, y + j, GROWN, 0.75 - 0.4 * clamp((i + j) / r))
      }
    }
  }
  sign(k, 'flower', x + from.x, y + from.y - 5)
}

/* He sleeps in her, and over her the stars run round: the years go by. */
export function sleeps(k: Stage): void {
  const { pole, rounds, long, ink } = YEARS
  space(k)
  const at = k.keys?.calm === true ? 0.6 : k.f
  for (const [n, r] of rounds.entries()) {
    const from = n * 2.1 + at * TAU * 0.7
    for (let a = 0; a < long; a += 1 / r) {
      k.s.ink(pole.x + Math.cos(from + a) * r, pole.y + Math.sin(from + a) * r, ink, 0.2 + (0.8 * a) / long)
    }
  }
  limb(k, 28, LIMB.r * 2, LAND)
  k.s.glow(17, 26, 13, WARM, 0.5, 5)
  lander(k, 17, 30, 'home')
  sign(k, 'moon', 35, 9)
  strikes(k, 'space', 0.25, 27, 25)
}

/* Where nobody was, houses stand and their windows are lit. */
export function risen(k: Stage): void {
  ground(k)
  for (const [n, [x, y]] of HOUSES.entries()) {
    const a = k.at(n * 0.25, n * 0.25 + 0.2)
    if (a > 0.2) {
      k.s.glow(x, y - 3, 12, WARM, 0.7 * a, 5)
      hut(k, x, y)
    }
  }
  person(k, 22, 34, false)
}
