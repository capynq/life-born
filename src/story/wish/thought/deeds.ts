import { smooth, TAU } from '../../base/math'
import { gladness, ground, lander, sign } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import type { Stage } from '../../hints/film/stage'
import type { Key } from '../../hints/hints.constants'
import { paintKey } from '../../hints/keycap'
import { DUSK, STRIKE, TENDED } from './subjects.constants'

/* What his hands do is done by the mouse, unless he does it by the keys: as its tip shows it. */
export const handsKey = ({ keys }: Stage): Key => (keys?.byKeys === true ? 'e' : 'left')

/* The key of the deed comes up in a corner, goes down once at the stroke `at`, and is gone before the picture stands still; where nothing may move it stands there. */
export function strikes({ s, f, keys }: Stage, key: Key, at: number, x: number, y: number): void {
  if (keys?.calm === true) {
    paintKey(s, key, 'small', { x, y, a: 1, down: false })
    return
  }
  const a = smooth(at - STRIKE.before, at - STRIKE.before / 2, f) * smooth(at + STRIKE.after, at + STRIKE.down, f)
  if (a > 0) {
    paintKey(s, key, 'small', { x, y, a, down: f >= at && f < at + STRIKE.down })
  }
}

/* The dark over all of it, from above. */
function darkens({ s }: Stage, much: number): void {
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w; i++) {
      s.ink(i, j, DUSK.ink, clamped(much * (1.25 - (j / s.h) * 0.5)))
    }
  }
}

const clamped = (a: number): number => Math.min(DUSK.most, a)

/* The dark comes down, and he runs to her and in. */
export function homeward(k: Stage): void {
  ground(k)
  darkens(k, 0.35 + 0.35 * k.at(0, 0.8))
  k.s.glow(DUSK.door, DUSK.row, 13, DUSK.lamp, 0.4, 5)
  lander(k, DUSK.her, DUSK.row, 'open')
  const way = k.at(0, 0.5)
  if (k.f < 0.9) {
    hero(k, 5 + (DUSK.door - 5) * way, DUSK.row + 3, { gait: way < 1 ? 0.01 + k.f * 6 : 0 })
  }
  sign(k, 'moon', 7, 7)
  strikes(k, 'e', 0.52, 3, 23)
}

/* Night all about, and he is safe in her: her windows are lit, and nothing comes near. */
export function sheltered(k: Stage): void {
  ground(k)
  darkens(k, DUSK.most)
  k.s.glow(k.s.w / 2 + 2, DUSK.row - 4, 24, DUSK.lamp, 0.5 + 0.06 * Math.sin(k.t * 2), 6)
  lander(k, k.s.w / 2 + 2, DUSK.row, 'home')
  sign(k, 'moon', 8, 7)
  for (const [x, y] of DUSK.stars) {
    k.s.ink(x, y, [226, 232, 255], 0.6 + 0.3 * Math.sin(k.t * 2 + x))
  }
}

/* He limps to a fire, and one who lives there sees to him. */
export function limps(k: Stage): void {
  const { from, him, fire, one, row, before } = TENDED
  ground(k)
  for (let j = 0; j < 9; j++) {
    const half = Math.round((1 - j / 9) * 3 + 0.6 * Math.sin(k.t * 9 + j))
    for (let i = -half; i <= half; i++) {
      k.s.ink(fire + i, row - j, Math.abs(i) === half ? [240, 110, 50] : j < 4 ? [255, 236, 170] : [255, 180, 80])
    }
  }
  k.s.glow(fire, row - 3, 13, [255, 150, 60], 0.45, 5)
  person(k, one, row, true)
  const way = k.at(0, 0.45)
  const walks = way > 0 && way < 1
  hero(k, from + (him - from) * way, row + (walks && Math.floor(k.f * 14) % 2 === 1 ? 1 : 0), { gait: walks ? k.f * 5 : 0, hurts: { marks: before } })
  strikes(k, 'e', 0.5, 31, 3)
}

/* He is whole, and lets one see it. */
export function healed(k: Stage): void {
  ground(k)
  const up = Math.abs(Math.sin(k.f * TAU)) * 4 * (k.f < 0.5 ? 1 : 0)
  k.s.glow(22, 24, 18, [255, 220, 170], 0.5, 5)
  hero(k, 22, 33 - up, { face: 'front' })
  sign(k, 'well', 36, 9)
  gladness(k, 22, 18, k.f)
}
