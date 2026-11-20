export interface ForecastParams {
  /* how far ahead to integrate, sim s; the UI shows nothing past HORIZON_S */
  horizon: number
  step: number
  /* multiplier on the halos' Chandrasekhar rate (model.frictionRate) for a pair inside the heavier one's r_t */
  drag: number
  /* the pair meets when its centres are closer than meet (r50a + r50b) while slow enough to stay: v^2 < capture G (Ma + Mb) / (r50a + r50b), physical v (Infinity: any speed) */
  meet: number
  capture: number
  maxBodies: number
}

export const FORECAST: ForecastParams = {
  horizon: 600,
  step: 8,
  drag: 0,
  meet: 0.5,
  capture: 2,
  maxBodies: 24,
}

/* The UI shows only encounters within HORIZON_S: the longest of 1, 2, 5 and 10 sim-min whose forecasts came true at least 70% of the time on every fresh seed. None passed (10 min: 63%, 73% and 100% on seeds 4-6, 84% pooled), so it is 0 until the owner chooses otherwise. */
export const HORIZON_S = 0

/* P(the pair really meets within 600 s | forecast lead up to this many sim s), fresh seeds 4-6. */
export const CONFIDENCE: readonly (readonly [number, number])[] = [
  [60, 0.99],
  [120, 0.89],
  [300, 0.84],
  [600, 0.5],
]

export interface ForecastGalaxy {
  uid: number
  cx: number
  cy: number
  vx: number
  vy: number
  stellarMass: number
  radius: number
}

export interface ForecastHalo {
  uid: number
  x: number
  y: number
  mass: number
  rt: number
}

export interface ForecastBody {
  uid: number
  x: number
  y: number
  vx: number
  vy: number
  mass: number
  rt: number
  r50: number
}

export interface ForecastFrame {
  /* epoch time (s since the bang), as the fate's a(t) and H(t) take it */
  time: number
  /* box side L at `time`, 0 when the box is off */
  period: number
  /* a(time), 1 when the box is off */
  scale: number
  scaleAt?: (t: number) => number
  hubbleAt?: (t: number) => number
  G?: number
  softening?: number
}

export interface Encounter {
  a: number
  b: number
  /* sim seconds from the frame's time; yearsOf(seconds) gives years */
  seconds: number
  /* the pair already overlaps at the frame (seconds 0): say they are meeting, not when */
  already: boolean
  confidence: number
}

export interface GalaxyForecast {
  time: number
  scale: number
  period: number
  horizon: number
  encounters: Encounter[]
  pathUid: number
  /* x0, y0, x1, y1, ... at the frame's scale, one vertex per step from now to the galaxy's first meeting or the horizon: resolve with resolvePath */
  path: Float64Array
}

export function confidenceOf(seconds: number, table: readonly (readonly [number, number])[] = CONFIDENCE): number {
  for (const [upTo, share] of table) {
    if (seconds <= upTo) {
      return share
    }
  }
  return table.length > 0 ? table[table.length - 1][1] : 0
}
