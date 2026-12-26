import { BAYER, blended, hash, packed } from '../base/math'
import type { Screen } from '../base/screen'
import { CHAR, STEAM } from '../danger/danger.constants'
import { FORE } from '../land/ground/ground.constants'
import type { Here, Standing } from '../land/here'
import { NearScreen } from '../land/near/nearScreen'
import { spark } from '../land/near/rings'
import { pool } from '../land/view/pool'
import { paintFlame, swayOf, topOf } from '../village/folk/fires'
import { EMBER, FLAME } from '../village/folk/folk.constants'
import { fineFlame } from '../village/folk/near/fineFlame'
import { paintPlume } from '../village/folk/smoke'
import type { Hut } from '../village/village'
import { burnOf } from './burn'
import { BLAZE, BURNS, DARK_SMOKE, SMOULDER } from './fire.constants'
import type { Blaze, Fire } from './fire'
import { maskOf } from './hutMask'

/* Seconds in which a burnt roof falls in. */
const FALLS = 1.2
const BURNT = CHAR.map((c) => packed(c[0], c[1], c[2]))

/* How strongly it burns, 0 to 1. */
const fierce = ({ age, out }: Blaze): number => (out !== null ? 0 : Math.min(1, 0.35 + age / 4) * Math.min(1, (BURNS.s - age) / 6 + 0.35))

const isNear = (p: Screen, x: number, y: number): boolean => x > -90 && y > -60 && x < p.w + 90 && y < p.h + 150

/* The house itself turns black from its eaves up, and when it is lost its roof falls in and the edges of its walls are left. */
function char(p: Screen, here: Here, hut: Hut, share: number, falls: number): void {
  const g = here.ground
  if (g === null) {
    return
  }
  const mask = maskOf(g, hut)
  const { i, j, top, keeps, n } = mask
  const { fine, px32 } = p
  const { when, ink } = burnOf(mask, fine)
  const dx = Math.round(here.x(0))
  const dy = Math.round(here.flat(0))
  const wide = p.w * fine
  const gone = share * 255
  for (let k = 0; k < n; k++) {
    const x = dx + i[k]
    const y = dy + j[k]
    if (x < 0 || y < 0 || x >= p.w || y >= p.h) {
      continue
    }
    const falling = keeps[k] === 0 && falls > 0
    for (let q = 0, at = k * fine * fine; q < fine * fine; q++, at++) {
      const u = q % fine
      const v = (q / fine) | 0
      const o = (y * fine + v) * wide + x * fine + u
      if (falling && falls > BAYER[(((j[k] * fine + v) & 3) << 2) | ((i[k] * fine + u) & 3)]) {
        /* What lies behind it, from just above. */
        const up = (dy + 2 * top[k] - j[k]) * fine - v - 1
        px32[o] = up < 0 ? px32[o] : px32[up * wide + x * fine + u]
      } else if (gone > when[at]) {
        px32[o] = blended(px32[o], BURNT[ink[at]], 200)
      }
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
      const to = { x: fx, y: fy, half: BLAZE.half * (0.5 + 0.7 * size), high: BLAZE.high * size * (0.8 + 0.25 * Math.sin(t * 2.3 + seed)) }
      if (p instanceof NearScreen && p.fine > 1) {
        fineFlame(p, to, t + q * 1.7, seed)
      } else {
        paintFlame(Math.round(fx), Math.round(fy), to.half, to.high, t + q * 1.7, seed, (i, j, c) => p.ink(i, j, c))
      }
    }
  }
  for (let q = 0; q < BLAZE.sparks; q++) {
    const up = (t * (0.45 + 0.2 * hash(q, 5)) + hash(q, hut.seed)) % 1
    spark(p, x + (hash(q, 8) - 0.5) * hut.hw * 1.6 + Math.sin(t * 2.4 + q * 2) * 4 + up * 14, y - high * 0.6 - up * 56, EMBER, (1 - up) * much)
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
