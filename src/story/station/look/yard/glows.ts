import { hash, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { BODY, LEGS } from '../../../land/pilot/pilot.constants'
import { HULL, UPWARD } from '../../plans/yard.constants'
import { WITHIN } from '../../yard/growth.constants'
import { GARDEN, HALL, LAMPS, PANES, WARMTH } from './house.constants'
import { LAMP } from '../look.constants'
import type { Dyes } from './inks'
import { panesOf, type ShipLook } from './ship'

const BULB: RGB = [255, 240, 200]
const WOOD: RGB = [88, 62, 48]
const LEAVES: readonly RGB[] = [[156, 206, 104], [98, 160, 82], [58, 112, 74]]
const CROWN = [[0, -8, 12], [-9, -2, 8], [9, -3, 8]] as const
const HEALTH: RGB = [200, 230, 150]
const FACE: RGB = [255, 226, 170]
const DINERS = [[84, false], [118, true], [150, false]] as const
const STAND = [...BODY.side, ...LEGS.side[0]]

type At = (x: number, y: number) => readonly [number, number]

/* One lit window. */
function pane(s: Screen, [i, j]: readonly [number, number], r: number, g: number, salt: number): void {
  const q = Math.max(0, Math.round((r - 2) * g))
  const more = hash(salt, 3) > 0.7 ? 60 : 0
  for (let v = -q; v <= q; v++) {
    for (let u = -q; u <= q; u++) {
      if (u * u + v * v <= q * q + 1) {
        s.set(i + u, j + v, 255, v > 0 ? 180 : 206, (v > 0 ? 98 : 122) + more)
      }
    }
  }
  s.glow(i, j, 3 + r * 2.4 * g, WARMTH, 0.4, 5)
}

/* The hall behind its glass, and who sits at the table there. */
function hall(s: Screen, at: At, g: number, dyes: Dyes): void {
  const [x0, y0] = at(HALL.x0, HALL.y0)
  for (let j = 0; j < (HALL.y1 - HALL.y0) * g; j++) {
    const v = j / g
    for (let i = 0; i < (HALL.x1 - HALL.x0) * g; i++) {
      if (g < 0.7 || ((i / g) % 29 >= 2 && v % 28 >= 2)) {
        s.set(x0 + i, y0 + j, 236 - v, 200 - v * 1.2, 122 - v)
      }
    }
  }
  if (g < 1) {
    return
  }
  for (const [x, left] of DINERS) {
    const [i, j] = at(x, 138)
    STAND.forEach((row, v) => [...row].forEach((q, u) => {
      if (q !== '.') {
        const c = 'gGl'.includes(q) ? FACE : v < 3 ? dyes.fill : dyes.mid
        s.ink(i - 5 + (left ? row.length - 1 - u : u), j - STAND.length + v, c)
      }
    }))
  }
  const [i, j] = at(92, 131)
  for (let u = 0; u < 22; u++) {
    for (let v = 0; v < (u === 3 || u === 18 ? 7 : 1); v++) {
      s.ink(i + u, j + v, WOOD)
    }
  }
}

/* A young tree in its own light. */
function garden(s: Screen, at: At, g: number): void {
  const [i, j] = at(GARDEN.x, GARDEN.y)
  const R = GARDEN.r * g
  for (let v = -Math.floor(R); v <= R; v++) {
    for (let u = -Math.floor(R); u <= R; u++) {
      if (u * u + v * v < R * R) {
        const d = Math.hypot(u, v + R * 0.2) / R
        s.set(i + u, j + v, 150 - d * 90, 150 - d * 70, 96 - d * 40)
      }
    }
  }
  for (let v = 0; v < R * 0.9; v++) {
    s.ink(i + Math.round(Math.sin((v * 0.2) / g) * 1.2 * g), j + v, WOOD)
  }
  for (const [u, v, r] of CROWN) {
    for (let b = -r; b <= r; b++) {
      for (let a = -r; a <= r; a++) {
        if (a * a + b * b < r * r * (0.8 + hash(a * 9 + b * 71, 3) * 0.3)) {
          s.ink(i + (u + a) * g, j + (v + b) * g, LEAVES[b < -r * 0.2 ? 0 : b < r * 0.4 ? 1 : 2])
        }
      }
    }
  }
  s.glow(i, j, 60 * g + 4, HEALTH, 0.3, 6)
}

/* All that is lit from within, and the lamps along the slip. X, Y is where the yard's middle stands. */
export function paintGlows(s: Screen, look: ShipLook, X: number, Y: number, g: number): void {
  const at: At = (x, y) => [Math.round(X + x * g), Math.round(Y + y * g)]
  const seen = (x: number, y: number): boolean => {
    const [i, j] = at(x, y)
    return i > -40 && j > -40 && i < s.w + 40 && j < s.h + 40
  }
  PANES.forEach(([x, y, r], n) => {
    if (hash(n, 77) > 0.12 && seen(x, y)) {
      pane(s, at(x, y), r, g, n)
    }
  })
  paintHerPanes(s, look, X, Y, g)
  if (seen(HALL.x0, HALL.y0) || seen(HALL.x1, HALL.y1)) {
    hall(s, at, g, look.dyes)
  }
  if (seen(GARDEN.x, GARDEN.y)) {
    garden(s, at, g)
  }
  for (const { x, y } of LAMPS) {
    if (seen(x, y)) {
      const [i, j] = at(x, y)
      s.glow(i, j, 5 + 23 * g, WARMTH, 0.5, 6)
      s.ink(i, j, BULB)
    }
  }
  for (const { x, y } of UPWARD) {
    if (seen(x, y)) {
      const [i, j] = at(x, y)
      s.glow(i, j, 3 + 13 * g, LAMP.c, 0.6, 6)
      s.ink(i, j, BULB)
      if (g >= 1) {
        s.ink(i - 1, j, BULB)
        s.ink(i, j - 1, BULB)
        s.ink(i - 1, j - 1, BULB)
      }
    }
  }
  const [i, j] = at(-75, -24)
  s.glow(i, j, 6 + 22 * g, WARMTH, 0.6, 6)
}

/* The windows of the ship: they go with her. */
export function paintHerPanes(s: Screen, { hull }: ShipLook, X: number, Y: number, g: number): void {
  panesOf(hull).forEach(({ x, y }, n) => {
    const [i, j] = [Math.round(X + x * g), Math.round(Y + y * g)]
    if (i > -20 && j > -20 && i < s.w + 20 && j < s.h + 20) {
      pane(s, [i, j], 4, g, n)
    }
  })
  if (hull.grown > WITHIN.eye) {
    pane(s, [Math.round(X + (HULL.x0 + 150) * g), Math.round(Y + (HULL.y - 30) * g)], 21, g, 3)
  }
}
