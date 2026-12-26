import { bayer, clamp, hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { METAL, WELL } from '../dash.constants'
import { CHART, CHART_INK, STARS, WAYS } from './chart.constants'

const tone = (a: RGB, b: RGB, f: number): RGB => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]

/* Its piece of the sill, down to the picture's lower edge. */
function plate(p: Screen, x: number, y: number, lit: number): void {
  const { half, high } = CHART
  for (let j = -high; j <= p.h - 1 - y; j++) {
    for (let i = -half; i <= half; i++) {
      const corner = Math.abs(i) === half && j === -high
      if (corner) {
        continue
      }
      const hole = Math.abs(i) <= half - 3 && j > -high + 2 && j < high - 2
      const rim = !hole && Math.abs(i) <= half - 2 && j > -high + 1 && j < high - 1
      const grain = hash((i >> 1) * 31 + (j >> 1) * 517, 9) * 0.5 + bayer(i + 200, j + 40) * 0.5
      const k = j === -high ? 5 : Math.abs(i) === half ? 1 : rim ? (j < 0 ? 1 : 4) : clamp(Math.floor(2.6 + grain * 0.7 - (j + high) * 0.03), 1, 4)
      const c = hole ? WELL[j < -3 ? 0 : 1] : METAL[k]
      p.ink(x + i, y + j, rim && lit > 0 ? tone(c, CHART_INK.lit, lit * 0.8) : c)
    }
  }
}

/* The star map's button, its middle at x, y; `lit` from 0 to 1. The dashboard and the moving hint show the same one. */
export function paintChart(p: Screen, x: number, y: number, lit: number): void {
  plate(p, x, y, lit)
  for (const [a, b] of WAYS) {
    p.stroke(x + STARS[a][0], y + STARS[a][1], x + STARS[b][0], y + STARS[b][1], tone(CHART_INK.line, CHART_INK.lit, lit), 0.55 + 0.3 * lit)
  }
  STARS.forEach(([i, j], k) => {
    p.ink(x + i, y + j, CHART_INK.star)
    if (k < 4) {
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        p.ink(x + i + u, y + j + v, CHART_INK.star, 0.35 + 0.35 * lit)
      }
    }
  })
  if (lit > 0.02) {
    p.glow(x, y, CHART.half * 1.9, CHART_INK.lit, lit * 0.22, 5)
  }
}
