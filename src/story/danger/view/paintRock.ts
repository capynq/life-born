import { bayer, hash, smooth, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { LIGHT, WHITE } from '../../glove/glove.constants'
import { FIRE_INK, FLASH, OMEN, ROCK_INK } from '../danger.constants'
import type { Rock } from '../rock'

/* Its flame: how long against its size and its pace, and in how many tongues. */
const FLAME = { least: 3.2, most: 8.5, by: 0.022, steps: 22 } as const

export interface Tongue {
  x: number
  y: number
  ux: number
  uy: number
  r: number
  long: number
}

/* The rock with its fire behind it on the way it came, over everything else. */
export function paintRock(p: Screen, here: Here, rock: Rock, t: number): void {
  const at = rock.seen
  const x = here.x(at.x)
  const y = here.flat(at.y)
  const { r, near, struck, v } = rock
  if (x < -160 || y < -160 || x > p.w + 160 || y > p.h + 160) {
    return
  }
  const beat = 0.94 + 0.06 * Math.sin(t * 13)
  p.glow(x, y, (r * 5 + 26) * beat, OMEN, 0.4 + 0.25 * near, 7)
  p.glow(x, y, r * 2.3, FIRE_INK[1], 0.45, 5)
  const star = rock.flung ? 0 : 1 - smooth(0.3, 0.6, near)
  if (star > 0) {
    shine(p, x, y, star, t)
  }
  const pace = Math.hypot(v.x, v.y) || 1
  paintLump(p, { x, y, ux: -v.x / pace, uy: -v.y / pace, r, long: Math.min(FLAME.most, FLAME.least + pace * FLAME.by) }, t)
  if (struck > 0) {
    flash(p, x, y, r, struck)
  }
}

/* The lump itself, and its flame behind it. */
export function paintLump(p: Screen, to: Tongue, t: number): void {
  flame(p, to, t)
  body(p, Math.round(to.x), Math.round(to.y), to.r, t)
}

/* At first it is a star that is too bright: long rays that slowly grow and shrink. */
function shine(p: Screen, x: number, y: number, star: number, t: number): void {
  p.glow(x, y, 46, FIRE_INK[0], 0.5 * star, 7)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.12
    const long = (k % 2 === 0 ? 34 : 17) * (0.85 + 0.15 * Math.sin(t * 3 + k * 2))
    p.beam(x, y, x + Math.cos(a) * long, y + Math.sin(a) * long, FIRE_INK[0], 0.75 * star)
  }
}

/* Ball behind ball, each smaller and cooler, whipping about in the wind of its fall. */
function flame(p: Screen, { x, y, ux, uy, r, long }: Tongue, t: number): void {
  for (let k = FLAME.steps; k >= 0; k--) {
    const f = k / FLAME.steps
    const q = r * (1.12 - f) + 0.6
    const sway = (Math.sin(t * 17 + k * 1.3) + 0.6 * Math.sin(t * 29 + k * 2.3)) * f * r * 0.3
    const cx = Math.round(x + ux * f * r * long - uy * sway)
    const cy = Math.round(y + uy * f * r * long + ux * sway)
    const n = Math.ceil(q)
    const qq = q * q
    for (let j = -n; j <= n; j++) {
      for (let i = -n; i <= n; i++) {
        const d = (i * i + j * j) / qq
        if (d < 1) {
          const heat = (1 - d) * 0.6 + (1 - f) * 0.95 + (bayer(cx + i, cy + j) - 0.5) * 0.4
          const c = heat > 1.2 ? 0 : heat > 0.86 ? 1 : heat > 0.5 ? 2 : 3
          p.ink(cx + i, cy + j, FIRE_INK[c], c === 3 ? 0.75 - 0.5 * f : 1)
        }
      }
    }
  }
}

/* A rough lump, dark with hot cracks, that turns as it falls. */
function body(p: Screen, x: number, y: number, r: number, t: number): void {
  const turn = t * 2.6
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const n = Math.ceil(r + 1)
  const grain = Math.max(1.8, r / 5)
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const d = Math.hypot(i, j)
      if (d > r * 1.05) {
        continue
      }
      const a = Math.atan2(j, i) + turn
      const rim = r * (0.86 + 0.1 * Math.sin(a * 3) + 0.08 * Math.sin(a * 5 + 1))
      if (d <= rim) {
        const u = Math.floor((i * cos - j * sin) / grain)
        const w = Math.floor((i * sin + j * cos) / grain)
        const hot = hash(u * 13 + w, 77) > 0.72 && d < rim * 0.85
        p.ink(x + i, y + j, d > rim - 1.6 ? FIRE_INK[1] : hot ? FIRE_INK[1 + ((u + w) & 1)] : ROCK_INK[i + j > r * 0.35 ? 3 : 2])
      }
    }
  }
}

/* As the wave strikes it: a core so short that one only feels it, and a soft ring that opens fast, thins and lets the rock be seen in it, with a few sparks of light running before it. */
function flash(p: Screen, x: number, y: number, r: number, struck: number): void {
  const f = 1 - struck
  const core = 1 - (f * FLASH.s) / FLASH.core
  if (core > 0) {
    p.disc(x, y, r * FLASH.small, WHITE, 0.6 + 0.4 * core)
    p.glow(x, y, r * 2.2, WHITE, 0.7 * core, 6)
  }
  const out = r * 0.9 + FLASH.opens * (1 - struck ** 2.6)
  const thick = 1.5 + FLASH.thick * struck
  const a = FLASH.a * struck ** 1.3
  for (let j = Math.ceil(-out); j <= out; j++) {
    const to = Math.sqrt(out * out - j * j)
    const from = out - thick > Math.abs(j) ? Math.sqrt((out - thick) ** 2 - j * j) : 0
    for (let q = Math.floor(from); q <= to; q++) {
      const v = (Math.hypot(q, j) - out + thick) / thick
      if (v > 0 && v <= 1) {
        const c = v > 0.6 ? WHITE : LIGHT
        p.add(x + q, y + j, c[0], c[1], c[2], a * v * v)
        if (q > 0) {
          p.add(x - q, y + j, c[0], c[1], c[2], a * v * v)
        }
      }
    }
  }
  for (let k = 0; k < FLASH.rays; k++) {
    const b = (k / FLASH.rays) * TAU + hash(k, 91)
    const long = out * (1.06 + 0.4 * hash(k, 92))
    p.beam(x + Math.cos(b) * (out + 2), y + Math.sin(b) * (out + 2), x + Math.cos(b) * long, y + Math.sin(b) * long, LIGHT, a * 0.5)
  }
}
