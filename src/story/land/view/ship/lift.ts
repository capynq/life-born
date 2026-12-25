import { bayer, clamp, hash, mix, smooth, TAU } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { NOZZLES } from '../../../paint/ship.constants'
import type { SunWay } from '../../ground/ground'
import { FORE } from '../../ground/ground.constants'
import type { Stand } from './hull'
import { FIRE, MIST, SHADE, SPARK } from './lander.constants'
import { pool } from '../pool'

/* Her engines turned down: three short flames that break on the ground. Painted under her. */
export function paintLift(p: Screen, s: Stand, power: number, t: number, wet: boolean): void {
  if (power < 0.03) {
    return
  }
  const half = s.len / 2
  const c = Math.cos(s.heading)
  const n = Math.sin(s.heading)
  pool(p, s.x, s.y + 1, half * (1.5 + 0.02 * s.z), wet ? MIST : FIRE, 0.5 * power * clamp(1.25 - s.z / 70), 6)
  NOZZLES.forEach((q, i) => {
    const u = i === 1 ? 0.3 : -0.45
    const v = q.v * 0.85
    const x = s.x + (u * c - v * n) * half
    const deep = (u * n + v * c) * half * FORE
    const from = s.y - s.z + deep + 3
    const long = Math.max(3, Math.min(s.y + deep - from + 2, 24 + 5 * Math.sin(t * 5 + i * 2))) * (0.4 + 0.6 * power)
    flame(p, x, from, long, half * 0.12 * (0.7 + q.k * 0.4), power)
  })
}

function flame(p: Screen, x: number, y: number, long: number, wide: number, power: number): void {
  for (let k = 0; k <= long; k += 0.8) {
    const f = k / long
    const w = wide * (1 - f * 0.55)
    for (let a = -w; a <= w; a += 0.8) {
      const hot = 1 - f * 0.8 - (Math.abs(a) / (w + 0.01)) * 0.35
      p.add(x + a, y + k, 255, mix(120, 245, clamp(hot * 1.4)), mix(40, 200, clamp(hot * 1.2 - 0.1)), clamp(0.25 + hot) * power)
    }
  }
}

/* Her shadow, which runs out from under her as she climbs. */
export function paintShade(p: Screen, s: Stand, z: number, sun: SunWay, a: number): void {
  const far = Math.min(2.2, 1 / Math.max(0.2, sun.z)) * 0.8 * z
  const cx = Math.floor(s.x - sun.x * far)
  const cy = Math.floor(s.y - sun.y * far * FORE)
  const rx = s.len * 0.46
  const ry = s.len * 0.3
  const soft = clamp(1 - z / 170)
  const dark = 0.42 * a * (0.5 + 0.5 * soft)
  for (let j = Math.floor(-ry); j <= ry; j++) {
    for (let i = Math.floor(-rx); i <= rx; i++) {
      const d = (i * i) / (rx * rx) + (j * j) / (ry * ry)
      if (d < 1 && (d < 0.6 + 0.2 * soft || (1 - d) * 2.4 > bayer(cx + i, cy + j))) {
        p.ink(cx + i, cy + j, SHADE, dark)
      }
    }
  }
}

/* The air glows round her on the way in. */
export function paintHeat(p: Screen, s: Stand, t: number): void {
  const y = s.y - s.z
  for (let k = 0; k < 26; k++) {
    const a = hash(k, 61) * TAU
    const life = (hash(k, 62) + t * (0.9 + hash(k, 63))) % 1
    const r = s.len * (0.42 + life * 0.9)
    const end = r + 9 * (1 - life)
    p.beam(s.x + Math.cos(a) * r, y + Math.sin(a) * r, s.x + Math.cos(a) * end, y + Math.sin(a) * end, SPARK, s.heat * (1 - life) * 0.6 * smooth(0, 0.15, life))
  }
}
