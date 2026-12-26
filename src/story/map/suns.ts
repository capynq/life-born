import { clamp, mix, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Kind } from '../../sim/bodies'
import { HOLE_INK } from '../sky/sky.constants'
import { starInk } from '../sky/starInk'
import { BREATH, SUN } from './map.constants'
import type { Chart } from './stars/chart'
import type { Light } from './stars/reach'
import type { Standing } from './stars/standing'

export type Shining = Pick<Light, 'suns' | 'kind'>

const DARK: RGB = [4, 4, 10]
const EMBER: RGB = [186, 206, 255]

/* Its own colour, told more plainly than a point in the sky can. */
function vivid(c: RGB): RGB {
  const grey = (c[0] + c[1] + c[2]) / 3
  const more = (v: number): number => clamp((v + (v - grey) * SUN.vivid) / 255) * 255
  return [more(c[0]), more(c[1]), more(c[2])]
}

export const inkOf = ({ kind, suns }: Shining): RGB => (kind === Kind.BlackHole ? HOLE_INK : vivid(kind === Kind.Star ? starInk(suns) : EMBER))

/* How large a star stands on a picture that shows many, in cells: the heavier, the larger. */
export const sizeOf = ({ kind, suns }: Shining): number => (kind === Kind.Star ? clamp(SUN.from + suns * SUN.by, SUN.least, SUN.most) : kind === Kind.BlackHole ? SUN.hole : SUN.least)

/* One slow breath, 0 to 1, each star in its own time. */
export const breathOf = (id: number, t: number, calm: boolean): number => (calm ? 0.5 : 0.5 + 0.5 * Math.sin((t / BREATH.lastsS + (id % 16) / 16) * TAU))

/* The body of a star, a few cells across: white within, its own colour at the rim. `a` how clear it burns. */
export function paintBody(s: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  const out = Math.ceil(r)
  for (let j = -out; j <= out; j++) {
    for (let i = -out; i <= out; i++) {
      const d = Math.hypot(i, j)
      const edge = clamp(r + 0.5 - d)
      if (edge > 0) {
        const white = clamp(1 - d / (r + 0.2)) * SUN.white
        s.set(cx + i, cy + j, mix(c[0], 255, white), mix(c[1], 255, white), mix(c[2], 255, white), a * edge)
      }
    }
  }
}

function rays(s: Screen, x: number, y: number, r: number, long: number, c: RGB, a: number): void {
  const from = Math.ceil(r)
  for (let k = 1; k <= long; k++) {
    const f = a * (1 - k / (long + 1))
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      s.add(x + i * (from + k), y + j * (from + k), c[0], c[1], c[2], f)
    }
  }
}

/* A star out of reach: small, in its own colour, and dull. */
export function paintShut(s: Screen, x: number, y: number, light: Shining, zoom: number, a: number): void {
  const r = Math.max(0.5, sizeOf(light) * SUN.shut * zoom)
  const c = inkOf(light)
  s.glow(x, y, r * 2 + 3, c, SUN.dim * 0.4 * a, 3)
  paintBody(s, x, y, r, c, SUN.dim * a)
  if (light.kind === Kind.BlackHole) {
    s.ink(x, y, DARK, a)
  }
}

/* A star that burns clear, with light about it: one in reach, one she knows, her own. */
export function paintClear(s: Screen, x: number, y: number, light: Shining, breath: number, a: number): void {
  const r = sizeOf(light)
  const c = inkOf(light)
  s.glow(x, y, r * 3 + 6 + breath * BREATH.wide, c, mix(BREATH.from, BREATH.to, breath) * a, 7)
  rays(s, x, y, r, Math.round(2 + r + breath * BREATH.rays), c, 0.75 * a)
  paintBody(s, x, y, r, c, a)
  if (light.kind === Kind.BlackHole) {
    s.disc(x, y, 1, DARK, a)
  }
}

/* A star she knows to have no worlds: a lone still light, with nothing round it. */
export function paintBare(s: Screen, x: number, y: number, light: Shining, a: number): void {
  const r = sizeOf(light)
  const c = inkOf(light)
  s.glow(x, y, r * 2 + 4, c, 0.3 * a, 4)
  paintBody(s, x, y, r * SUN.bare, c, 0.85 * a)
}

/* The star she is at: no other has so wide a light. */
export function paintHome(s: Screen, x: number, y: number, { light, next }: { light: Shining; next: number }, a: number): void {
  s.glow(x, y, Math.min(SUN.home, next * SUN.spills), inkOf(light), 0.42 * a, 9)
  paintClear(s, x, y, light, 1, a)
}

/* Every star there truly is but her own, the first: the ones in reach burn clear and breathe, the others stay small and dull. */
export function paintStars(s: Screen, { all, shown, x, y }: Standing, { chart, t, calm, zoom }: { chart: Chart; t: number; calm: boolean; zoom: number }, a: number): void {
  for (const k of shown) {
    const light = all[k]
    if (k === 0) {
      continue
    }
    if (chart.of(light.id)?.worlds.length === 0) {
      paintBare(s, x[k], y[k], light, a)
    } else if (light.open || chart.been(light.id)) {
      paintClear(s, x[k], y[k], light, breathOf(light.id, t, calm || !light.open), a)
    } else {
      paintShut(s, x[k], y[k], light, zoom, a)
    }
  }
}
