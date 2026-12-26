import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'

export interface LensInks {
  brass: readonly RGB[]
  deep: readonly RGB[]
  rim: RGB
}

const LINE = 0.36
const LUG = { half: 1.4, out: 1.5, hole: 0.42 } as const

const glass = (i: number, j: number, d: number, inner: number, grain: number, deep: readonly RGB[]): RGB => {
  const way = (i + j) / ((inner + 1.4) * 2) + 0.45 + grain * 0.12
  const arc = i + j < -2 && d > inner - 1.3 && d < inner - 0.75
  const caustic = i + j > 2.4 && Math.abs(Math.hypot(i + 1.2, j + 1.2) - inner + 0.2) < 0.3
  const spark = Math.hypot(i + 1.5, j + 1.9) < 0.62
  return arc || spark ? deep[3] : caustic ? deep[2] : d > inner - 0.24 ? deep[0] : deep[way < 0.25 ? 2 : way < 0.6 ? 1 : 0]
}

/* The old ship's lens from near: a turned brass ring with a groove, a screw in each lug, and thick glass with a bright edge. */
export function nearLens(p: Screen, x: number, y: number, r: number, { brass, deep, rim }: LensInks): void {
  const outer = r + 0.4
  const inner = r - 1.4
  p.spread(x - r - 3, y - r - 2, x + r + 3, y + r + 2, 1, (u, v, grain) => {
    const [i, j] = [u - x, v - y]
    const d = Math.hypot(i, j)
    if (d < inner) {
      return glass(i, j, d, inner, grain, deep)
    }
    const side = Math.abs(i) - r - LUG.out + 0.9
    const screw = Math.hypot(Math.abs(i) - r - 0.75, j)
    if (d > outer && screw < LUG.hole) {
      return Math.abs(j - i * 0.2) < 0.12 ? rim : brass[2]
    }
    const tone = (i + j) / (d || 1)
    if (d <= outer) {
      const groove = Math.abs(d - (inner + outer) / 2) < 0.13
      const turned = d > (inner + outer) / 2 ? tone : -tone * 0.8
      return groove ? rim : brass[turned + grain * 0.3 < -0.45 ? 2 : turned + grain * 0.3 < 0.75 ? 1 : 0]
    }
    if (Math.abs(j) < LUG.half && side < 0.6) {
      return brass[j < -0.8 ? 2 : j < 0.7 ? 1 : 0]
    }
    return d < outer + LINE || (Math.abs(j) < LUG.half + LINE && side < 0.6 + LINE) ? rim : null
  })
}
