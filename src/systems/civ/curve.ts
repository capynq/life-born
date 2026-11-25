import { CIV } from './config'

export interface LoadWeights {
  light: number
  link: number
  budget: number
  cMin: number
  cMax: number
  lightShare: number
}

export interface Coarsening {
  p: number
  c: number
}

/* W_L x N / p + W_K x L / c <= U, multiplied out so the exact ties of LB-29's table (7 / 35, 14 / 105) compare without rounding. */
function fits(w: LoadWeights, n: number, links: number, p: number, c: number): boolean {
  return w.light * n * c + w.link * links * p <= w.budget * p * c
}

function smallestCadence(w: LoadWeights, n: number, links: number, p: number): number {
  for (let c = w.cMin; c <= w.cMax; c++) {
    if (fits(w, n, links, p, c)) {
      return c
    }
  }
  return -1
}

/* The LB-29 coarsening curve (trade-scope section 8), from counts only: the light period p and the trade cadence c for n settled lights and `links` link entries. Cadence first with every light each step; when no cadence fits, p = ceil(W_L x N / (0.75 U)), raised by one until a cadence fits. */
export function coarsen(n: number, links: number, w: LoadWeights = CIV.load): Coarsening {
  const c = smallestCadence(w, n, links, 1)
  if (c > 0) {
    return { p: 1, c }
  }
  let p = Math.max(1, Math.ceil((w.light * n) / (w.lightShare * w.budget)))
  for (;;) {
    const cp = smallestCadence(w, n, links, p)
    if (cp > 0) {
      return { p, c: cp }
    }
    p++
  }
}

/* A29: one civ-tier update per civ every 32 steps, coarser by ceil(live / 64). */
export function civStride(live: number): number {
  return CIV.stride * Math.max(1, Math.ceil(live / CIV.strideLive))
}

/* The curve changes only when the counts do, so the step tier asks through this one-entry memo. */
export class CurveMemo {
  private n = -1
  private links = -1
  private value: Coarsening = { p: 1, c: CIV.load.cMin }

  get(n: number, links: number): Coarsening {
    if (n !== this.n || links !== this.links) {
      this.n = n
      this.links = links
      this.value = coarsen(n, links)
    }
    return this.value
  }
}
