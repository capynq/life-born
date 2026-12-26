import { bayer, hash } from '../base/math'
import type { Screen } from '../base/screen'
import { CHAR, STEAM } from '../danger/danger.constants'
import { FORE } from '../land/ground/ground.constants'
import type { Here, Standing } from '../land/here'
import { pool } from '../land/view/pool'
import { paintFlame, swayOf, topOf } from '../village/folk/fires'
import { EMBER, FLAME } from '../village/folk/folk.constants'
import { paintPlume } from '../village/folk/smoke'
import type { Hut } from '../village/village'
import { BLAZE, BURNS, DARK_SMOKE, SMOULDER } from './fire.constants'
import type { Blaze, Fire } from './fire'
import { maskOf } from './hutMask'

/* Seconds in which a burnt roof falls in. */
const FALLS = 1.2

/* How strongly it burns, 0 to 1. */
const fierce = ({ age, out }: Blaze): number => (out !== null ? 0 : Math.min(1, 0.35 + age / 4) * Math.min(1, (BURNS.s - age) / 6 + 0.35))

const isNear = (p: Screen, x: number, y: number): boolean => x > -90 && y > -60 && x < p.w + 90 && y < p.h + 150

/* The house itself turns black from its eaves up, and when it is lost its roof falls in and the edges of its walls are left. */
function char(p: Screen, here: Here, hut: Hut, share: number, falls: number): void {
  const g = here.ground
  if (g === null) {
    return
  }
  const { i, j, top, keeps, n } = maskOf(g, hut)
  const dx = Math.round(here.x(0))
  const dy = Math.round(here.flat(0))
  for (let k = 0; k < n; k++) {
    const x = dx + i[k]
    const y = dy + j[k]
    if (x < 0 || y < 0 || x >= p.w || y >= p.h) {
      continue
    }
    if (keeps[k] === 0 && falls > bayer(i[k], j[k])) {
      /* What lies behind it, from just above. */
      const up = dy + 2 * top[k] - j[k] - 1
      if (up >= 0) {
        const o = (up * p.w + x) * 4
        p.set(x, y, p.px[o], p.px[o + 1], p.px[o + 2])
      }
    } else if (share > bayer(i[k], j[k]) * 0.9) {
      p.ink(x, y, CHAR[hash(i[k], j[k]) > 0.86 ? 2 : (i[k] + j[k]) % 5 === 0 ? 1 : 0], 0.78)
    }
  }
}

/* A row of tongues that run into each other along its ridge, and a lower one before it along its eaves, each beating by itself. */
function flames(p: Screen, here: Here, k: Blaze, t: number): void {
  const { hut } = k
  const much = fierce(k)
  const x = here.x(hut.col)
  const y = here.flat(hut.row)
  const high = topOf(hut)
  const round = hut.hd === 0
  const long = hut.hw * (round ? 0.9 : 1.05)
  const along = { x: round ? 1 : hut.ux, y: round ? 0 : hut.uy * FORE }
  const n = Math.max(3, Math.round((2 * long * Math.hypot(along.x, along.y)) / BLAZE.apart))
  for (let q = 0; q < n * 2; q++) {
    const low = q >= n
    const seed = hut.seed + q * 7
    const f = ((q % n) + 0.5 + (hash(q, seed) - 0.5) * 0.9) / n - 0.5
    const lift = low ? hut.floor + hut.posts + hut.wall * (0.6 + 0.8 * hash(q, 3)) : high - (round ? hut.rise * Math.abs(f) * 1.5 : 1) - 3
    const size = much * (0.3 + 0.95 * hash(seed, 11)) * (1 - 1.1 * f * f) * (low ? 0.6 : 1)
    const fx = x + f * 2 * long * along.x
    const fy = y + f * 2 * long * along.y + (low ? (round ? hut.hw * (1 - 2 * f * f) : hut.hd * 0.8) * FORE : 0) - lift
    if (size > 0.12) {
      paintFlame(Math.round(fx), Math.round(fy), BLAZE.half * (0.5 + 0.7 * size), BLAZE.high * size * (0.8 + 0.25 * Math.sin(t * 2.3 + seed)), t + q * 1.7, seed, (i, j, c) => p.ink(i, j, c))
    }
  }
  for (let q = 0; q < BLAZE.sparks; q++) {
    const up = (t * (0.45 + 0.2 * hash(q, 5)) + hash(q, hut.seed)) % 1
    p.add(x + (hash(q, 8) - 0.5) * hut.hw * 1.6 + Math.sin(t * 2.4 + q * 2) * 4 + up * 14, y - high * 0.6 - up * 56, EMBER[0], EMBER[1], EMBER[2], (1 - up) * much)
  }
}

/* What burns and what has burnt, among all that stands there. */
export function standingFire(p: Screen, here: Here, fire: Fire, t: number): Standing[] {
  const out: Standing[] = []
  for (const [hut, s] of fire.lost) {
    if (isNear(p, here.x(hut.col), here.flat(hut.row))) {
      out.push({ row: hut.row - hut.r, paint: () => char(p, here, hut, 1, Math.min(1, s / FALLS)) })
      if (s < SMOULDER.after) {
        out.push({ row: hut.row + hut.r, paint: () => paintPlume(p, { x: here.x(hut.col), y: here.flat(hut.row) - 6, ...SMOULDER, seed: hut.seed, row: hut.row + hut.r, ink: DARK_SMOKE, much: 1 - s / SMOULDER.after }, t, here) })
      }
    }
  }
  for (const k of fire.blazes) {
    const { hut } = k
    if (fire.lost.has(hut) || !isNear(p, here.x(hut.col), here.flat(hut.row))) {
      continue
    }
    const burnt = Math.min(1, k.age / BURNS.saved)
    out.push({ row: hut.row - hut.r, paint: () => char(p, here, hut, burnt * 0.95, 0) })
    if (k.out === null) {
      out.push({ row: hut.row + hut.r + 0.5, paint: () => {
        paintPlume(p, { x: here.x(hut.col) + 3, y: here.flat(hut.row) - topOf(hut) - 4, high: SMOULDER.high + 50, from: 6, to: 22, seed: hut.seed, row: hut.row + hut.r, ink: DARK_SMOKE, much: Math.min(1, k.age / 3) }, t, here)
        flames(p, here, k, t)
      } })
    } else if (k.out < 4) {
      const { out: s } = k
      out.push({ row: hut.row + hut.r + 0.5, paint: () => paintPlume(p, { x: here.x(hut.col), y: here.flat(hut.row) - topOf(hut) + 6, high: SMOULDER.high, from: 8, to: 20, seed: hut.seed, row: hut.row + hut.r, ink: STEAM, much: 1 - s / 4 }, t, here) })
    }
  }
  return out
}

/* Its light on the ground about it, slowly swaying. */
export function glowFire(p: Screen, here: Here, fire: Fire, t: number): void {
  for (const k of fire.burning) {
    const { hut } = k
    const x = here.x(hut.col)
    const y = here.flat(hut.row) - hut.floor
    if (isNear(p, x, y)) {
      const much = fierce(k) * swayOf(t, hut.seed)
      pool(p, x, y + 6, BLAZE.glow, FLAME[1], BLAZE.strong * much, 6)
      p.glow(x, y - topOf(hut) * 0.7, 26, FLAME[1], 0.4 * much, 5)
    }
  }
}
