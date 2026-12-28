import { mix, type RGB } from '../../base/math'
import { gladness, ground, hut } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import type { Stage } from '../../hints/film/stage'
import { hunter } from '../../hunters/hints/film'
import { handsKey, strikes } from '../../wish/thought/deeds'
import { shapeOf, Suit } from '../suit'
import { paintLyingSuit } from './lying'
import { paintSmallOpen } from './open'

/* What his thoughts of the two pieces show (`src/story/wish`). */
const NIGHT = { ink: [14, 14, 40] as RGB, much: 0.5 } as const
const SEWN = [0, 1, 2, 4] as const
const RIVER = { from: 15, to: 34, inks: [[30, 84, 138], [58, 138, 190], [150, 212, 236]] as readonly RGB[] } as const
const HIGH = 17

const spread = new Suit()
spread.restore({ worn: ['cloak'], patches: [...SEWN] })
for (let k = 0; k < 20; k++) {
  spread.drape.step(0.1, 0, 0, true, true)
}
const under = { suit: spread }
const nowhere = (): boolean => false

/* A face with yellow eyes lies in the dusk; he comes up to it and has it on. */
export function found(k: Stage): void {
  ground(k)
  k.s.veil(0, 0, k.s.w, k.s.h, NIGHT.ink, () => NIGHT.much * 0.6)
  const on = k.f > 0.7
  if (!on) {
    paintLyingSuit(k.s, 'mask', 0, 31, 30, k.t, 1)
  }
  const way = k.at(0.05, 0.5)
  hero(k, 4 + 12 * way, 33, { gait: way > 0 && way < 1 ? 0.01 + k.f * 6 : 0, mask: on })
  strikes(k, handsKey(k), 0.62, 3, 3)
}

/* By night, with that face on, he walks between two of those who hunt. */
export function amongThem(k: Stage): void {
  ground(k)
  k.s.veil(0, 0, k.s.w, k.s.h, NIGHT.ink, () => NIGHT.much)
  const pose = { yaw: 0.1, crouch: 0.1, run: 0, going: 1, phase: (k.f * 2) % 1 }
  const sways = Math.sin(k.f * Math.PI * 2)
  hunter(k, 14 + sways, 15, pose, 0.7)
  hunter(k, 29 - sways, 26, pose, 0.9)
  hero(k, 11, 34, { gait: 0.01 + k.f * 4, mask: true })
}

/* One of a village comes out of his house with a cloak of many cloths for him. */
export function sewn(k: Stage): void {
  ground(k)
  hut(k, 37, 20)
  const way = k.at(0.05, 0.6)
  const x = mix(37, 26, way)
  const y = mix(22, 32, way)
  person(k, x, y, true)
  paintLyingSuit(k.s, 'cloak', shapeOf(SEWN), Math.round(x) - 4, Math.round(y) - 7, 0, 0)
  hero(k, 8, 33)
  gladness(k, 17, 22, (k.f - 0.62) / 0.33)
}

/* A river from the back to the front, between two columns. */
export function river({ s, t }: Stage, from: number, to: number): void {
  for (let j = 0; j < s.h; j++) {
    const by = Math.sin(j * 0.35) * 1.6
    for (let i = Math.round(from + by); i <= to + by; i++) {
      s.ink(i, j, RIVER.inks[i < from + by + 2 ? 1 : Math.sin(j * 1.9 + Math.floor(i / 4) * 2.3 + t * 1.5) > 0.93 ? 2 : 0])
    }
  }
}

/* The cloak over one who stands at x, y in the air, so far `open`. */
export function canopy({ s }: Stage, x: number, y: number, open = 1): void {
  spread.drape.open = open
  paintSmallOpen(s, under, Math.round(x) - 5, Math.round(y) - HIGH, nowhere)
}

/* Under that cloak, spread out over him, he sails over a river. */
export function sails(k: Stage): void {
  ground(k)
  const { s } = k
  river(k, RIVER.from, RIVER.to)
  const way = k.f
  const [x, y] = [7 + 30 * way, 33 - Math.sin(way * Math.PI) * 3]
  s.oval(Math.round(x), 34, 5, 1.6, 0.5, [16, 20, 30], 0.6)
  hero(k, x, y - 3, { lift: -1 })
  canopy(k, x, y - 3)
}
