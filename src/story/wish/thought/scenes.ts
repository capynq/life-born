import { smooth, TAU, type RGB } from '../../base/math'
import { paintPiece } from '../../grow/paintPiece'
import { BLUE, WARM } from '../../hints/film/film.constants'
import { borne, gap, gladness, ground, hut, pool, ring, round, ship, space, star, thing, world } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import type { Stage } from '../../hints/film/stage'
import { newWear } from '../../paint/shipWear'
import type { WishId } from '../wishes'
import { handsKey, healed, homeward, limps, sheltered, strikes } from './deeds'
import { amongThem, found, sails, sewn } from '../../suit/look/scenes'
import { elsewhere, garden, greens, makers, making, plated, risen, rising, sleeps, standing, sweeps, told, wades } from './subjects'

const EARTH: RGB = [120, 150, 190]
const GAS: RGB = [214, 170, 120]
const SUN: RGB = [255, 214, 130]
const VIOLET: RGB = [186, 130, 255]
const GREEN: RGB = [110, 178, 120]
const PAPER: RGB = [34, 58, 110]

const eyed = { ...newWear(), eye: true }
const hearted = { ...newWear(), eye: true, heart: true }

type Scene = (stage: Stage) => void

/* Her fire, low and steady. */
const fire = ({ t }: Stage): number => 0.7 + 0.2 * Math.sin(t * 9)

/* She is on her way to a world that is ringed. */
const toWorld: Scene = (k) => {
  space(k, k.t * 5)
  world(k, 28, 17, 9, EARTH)
  ring(k, 28, 17, 13)
  ship(k, { x: 8 + k.at(0, 1) * 4, y: 27 - k.at(0, 1) * 3, heading: -0.55, len: 13, fire: fire(k), lit: 1 })
  strikes(k, 'w', 0.25, 32, 24)
}

const iron: Scene = (k) => {
  ground(k)
  const up = k.at(0.35, 0.6) * 12
  thing(k, 'iron', 24, 28 - up, up > 0 ? 6 : 0)
  hero(k, 24 - 14 * (1 - k.at(0, 0.35)), 33, { arms: up > 4, gait: k.f < 0.35 ? 0.01 + k.f * 9 : 0 })
  strikes(k, handsKey(k), 0.36, 32, 3)
}

const water: Scene = (k) => {
  ground(k)
  pool(k, 28, 27, 14, 6)
  hero(k, 12, 31, { bent: k.f < 0.6 })
  if (k.f > 0.3) {
    borne(k, 'water', 14 + 8 * (1 - k.at(0.3, 0.6)), 27 - 14 * k.at(0.35, 0.7))
  }
  strikes(k, handsKey(k), 0.32, 32, 3)
}

const sunny: Scene = (k) => {
  space(k)
  star(k, 14, 12, 5, SUN)
  world(k, 31, 23, 9, GAS, true)
  ship(k, { x: 12 + 14 * k.f, y: 31 - 4 * k.f, heading: -0.25, len: 11, fire: 0.2, lit: 1 })
  strikes(k, 'w', 0.25, 32, 3)
}

const burning: Scene = (k) => {
  space(k, k.t * 26)
  ship(k, { x: 23, y: 18, heading: 0, len: 21, fire: smooth(0.1, 0.4, k.f), lit: 1 })
}

const worlds: Scene = (k) => {
  space(k)
  const [x, y] = [12, 19]
  star(k, x, y, 3, SUN)
  round(k, x, y, 15, 1)
  round(k, x, y, 26, 1)
  world(k, x + Math.cos(0.7 + k.t * 0.2) * 15, y + Math.sin(0.7 + k.t * 0.2) * 12, 3, EARTH)
  world(k, x + Math.cos(-0.5 + k.t * 0.1) * 26, y + Math.sin(-0.5 + k.t * 0.1) * 20, 5, GAS, true)
}

const village: Scene = (k) => {
  ground(k)
  hut(k, 15, 20)
  hut(k, 35, 28)
  const way = k.at(0.2, 0.75)
  hero(k, 5 + 18 * way, 34, { gait: way > 0 && way < 1 ? 0.01 + k.f * 7 : 0 })
  strikes(k, 'd', 0.25, 32, 3)
}

const friends: Scene = (k) => {
  ground(k)
  hero(k, 11, 30)
  person(k, 31, 30, true)
  const over = k.at(0.25, 0.65)
  borne(k, 'water', 14 + 14 * over, 12 - Math.sin(over * Math.PI) * 5)
  gladness(k, 31, 14, (k.f - 0.65) / 0.3)
}

const gleams: Scene = (k) => {
  space(k)
  world(k, 21, 19, 13, EARTH)
  star(k, 26, 14, 1 + 2 * Math.max(0, Math.sin(k.f * TAU)), [255, 240, 214])
  ship(k, { x: 4 + 5 * k.f, y: 32 - 4 * k.f, heading: -0.6, len: 9, fire: fire(k), lit: 1 })
  strikes(k, 'w', 0.25, 33, 24)
}

const seeing: Scene = (k) => {
  space(k)
  world(k, 35, 10, 5, GREEN)
  ship(k, { x: 13, y: 26, heading: -0.6, len: 19, lit: 1, wear: eyed })
  paintPiece(k.s, 'lens', 13, 9, k.t)
  k.s.beam(20, 21, 33, 11, BLUE, 0.5 + 0.2 * Math.sin(k.t * 3))
}

const station: Scene = (k) => {
  space(k)
  world(k, 40, 38, 16, EARTH)
  for (let i = -13; i <= 13; i++) {
    const half = Math.abs(i) < 4 ? 4 : 1
    for (let j = -half; j <= half; j++) {
      k.s.ink(18 + i, 20 + j, j < 0 ? [164, 173, 192] : [92, 102, 128])
    }
  }
  for (const x of [5, 31]) {
    for (let j = -8; j <= 8; j++) {
      for (let i = -2; i <= 2; i++) {
        k.s.ink(x + i, 20 + j, (j + 9) % 4 === 0 ? [20, 24, 48] : [58, 78, 130])
      }
    }
  }
  const lit = 0.55 + 0.45 * Math.sin(k.f * TAU)
  k.s.disc(18, 13, 1.6, WARM)
  k.s.glow(18, 13, 14, WARM, 0.5 + 0.5 * lit, 5)
  const way = k.at(0.1, 0.75)
  ship(k, { x: 41 - 14 * way, y: 5 + 5 * way, heading: Math.PI - 0.35, len: 9, fire: 0.5 * (1 - way), lit: 1 })
  strikes(k, 'e', 0.45, 33, 24)
}

const chart: Scene = (k) => {
  space(k)
  for (let y = 5; y < 31; y++) {
    for (let x = 6; x < 39; x++) {
      const rim = y === 5 || y === 30 || x === 6 || x === 38
      k.s.ink(x, y, rim ? BLUE : PAPER, rim ? 0.8 : (x - 6) % 8 === 0 || (y - 5) % 8 === 0 ? 1 : 0.6)
    }
  }
  const stars = [[13, 23], [19, 11], [28, 17], [33, 10]] as const
  stars.forEach(([x, y], n) => star(k, x, y, 1.4, n === 1 ? WARM : [206, 226, 255], k.at(n * 0.12, n * 0.12 + 0.2)))
}

const cleft: Scene = (k) => {
  ground(k)
  gap(k, 13, 31)
  k.s.glow(22, 21, 15, VIOLET, 0.9, 5)
  const up = k.at(0.42, 0.7)
  hero(k, 8, 34, { arms: up > 0.5, bent: k.f > 0.25 && up === 0 })
  paintPiece(k.s, 'gleam', 22 - 13 * up, 20 - 11 * up, k.t)
  strikes(k, handsKey(k), 0.4, 33, 3)
}

const leaping: Scene = (k) => {
  space(k)
  ring(k, 24, 18, 12 + 2 * Math.sin(k.f * TAU), VIOLET)
  ship(k, { x: 22, y: 18, heading: 0, len: 17, fire: 0.5, lit: 1, wear: hearted })
}

const far: Scene = (k) => {
  space(k)
  star(k, 6, 30, 1, [206, 226, 255])
  star(k, 32, 10, 4, SUN)
  for (let n = 0; n < 5; n++) {
    k.s.ink(11 + n * 3, 27 - n * 2.6, BLUE, n / 5 < k.f ? 1 : 0.25)
  }
  ship(k, { x: 8 + 16 * k.f, y: 29 - 13 * k.f, heading: -0.7, len: 9, fire: 0.6, lit: 1, wear: hearted })
  strikes(k, 'm', 0.25, 3, 3)
}

/* The two pictures of each thought: what he goes for, and what it will do. */
export const SCENES: Record<WishId, readonly [Scene, Scene]> = {
  ground: [toWorld, standing],
  mend: [iron, plated],
  air: [water, garden],
  fuel: [sunny, burning],
  wound: [limps, healed],
  dusk: [homeward, sheltered],
  up: [rising, worlds],
  people: [village, friends],
  mask: [found, amongThem],
  cloak: [sewn, sails],
  old: [gleams, seeing],
  station: [station, chart],
  yard: [making, makers],
  leap: [cleft, leaping],
  sow: [wades, greens],
  wait: [sleeps, risen],
  star: [far, elsewhere],
  look: [sweeps, told],
}
