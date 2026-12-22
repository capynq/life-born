import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { DECK_RELIEF, GLOW_FROM, GLOW_GAIN, LAYOUT, OVAL_LONG, OVAL_REACH, SOFT_RELIEF, SWIRL, WISP_CUT } from './deck.constants'
import { beltAt, deckPlanOf, toneOf, type Oval } from './deckPlan'
import { ramp01, TAU, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { NoiseField, type RowDirs } from './noiseField'

const ROWS_A_SLICE = 4

function settle(g: GroundGrid, i: number, t: number, glows: boolean): void {
  g.h[i] = t < 0 ? 0 : t > 1 ? 1 : t
  g.feature[i] = toneOf(t)
  if (glows) {
    g.glow[i] = Math.max(0, Math.min(255, (t - GLOW_FROM) * GLOW_GAIN))
  }
}

/* The deck round one oval, turned with the winds: every texel in reach shows the one the winds have carried there, so the lanes roll up into it at any size of the map; its own cloud lies in the middle with a pale or dark collar. */
function* stampOval(g: GroundGrid, o: Oval, noise: ValueNoise3, glows: boolean): Generator<void> {
  const { width: W, height: H } = g
  const reach = o.r * OVAL_REACH
  const wide = reach * OVAL_LONG
  const rowOf = (lat: number): number => Math.min(H - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * H)))
  const from = rowOf(o.lat + wide)
  const was = g.h.slice(from * W, (rowOf(o.lat - wide) + 1) * W)
  const held = was.length / W
  const cl = Math.cos(o.lat)
  const ax = cl * Math.cos(o.lon)
  const ay = Math.sin(o.lat)
  const az = cl * Math.sin(o.lon)
  yield
  for (let r = rowOf(o.lat + reach); r <= rowOf(o.lat - reach); r++) {
    const lat = Math.PI / 2 - ((r + 0.5) / H) * Math.PI
    const c = Math.cos(lat)
    const y = Math.sin(lat)
    const mid = Math.round(((o.lon + Math.PI) / TAU) * W)
    const half = Math.min(W / 2, Math.ceil((wide / cl / TAU) * W) + 1)
    for (let k = -half; k < half; k++) {
      const col = (mid + k) & (W - 1)
      const lon = -Math.PI + ((col + 0.5) / W) * TAU
      const away = Math.atan2(Math.sin(lon - o.lon), Math.cos(lon - o.lon))
      const d = Math.hypot((away * cl) / OVAL_LONG, lat - o.lat) / o.r
      if (d >= OVAL_REACH) {
        continue
      }
      const near = 1 - d / OVAL_REACH
      const turn = o.turn * SWIRL * near * near
      const co = Math.cos(turn)
      const si = Math.sin(turn)
      const x = c * Math.cos(lon)
      const z = c * Math.sin(lon)
      const along = (x * ax + y * ay + z * az) * (1 - co)
      const X = x * co + (ay * z - az * y) * si + ax * along
      const Y = y * co + (az * x - ax * z) * si + ay * along
      const Z = z * co + (ax * y - ay * x) * si + az * along
      const fr = ((Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, Y)))) / Math.PI) * H - 0.5 - from
      const fc = ((Math.atan2(Z, X) + Math.PI) / TAU) * W - 0.5
      const r0 = Math.min(held - 1, Math.max(0, Math.floor(fr)))
      const r1 = Math.min(held - 1, r0 + 1)
      const c0 = Math.floor(fc)
      const tr = Math.min(1, Math.max(0, fr - r0))
      const tc = fc - c0
      const a = was[r0 * W + (c0 & (W - 1))] * (1 - tc) + was[r0 * W + ((c0 + 1) & (W - 1))] * tc
      const b = was[r1 * W + (c0 & (W - 1))] * (1 - tc) + was[r1 * W + ((c0 + 1) & (W - 1))] * tc
      let t = a * (1 - tr) + b * tr
      if (d < 1) {
        const collar = d > 0.82 ? (o.tone > 0.5 ? -0.5 : 0.3) : 0
        t = o.tone * (1 - 0.35 * ramp01(0.5, 1, d)) + 0.22 * noise.fbm(X * 8, Y * 14, Z * 8, 2) + collar
      } else if (d < 1.35) {
        const ring = 1 - (d - 1) / 0.35
        t = t * (1 - ring) + 0.02 * ring
      }
      settle(g, r * W + col, t, glows)
    }
    if (r % ROWS_A_SLICE === 0) {
      yield
    }
  }
}

/* A deck of cloud (LB-134): lanes of pale and dark cloud whose edges roll up where the winds shear past each other, long streaks along them, storms that wind the lanes up round them. The feature byte is its tone, and a pale lane stands higher than a dark one. A greenhouse's lanes are swept into chevrons by the winds that carry its heat to the night side. */
export function deckGround(surface: Surface): GroundMaker {
  const { kind, seed, belts, ovals } = deckPlanOf(surface)
  const layout = LAYOUT[kind]
  const noise = new ValueNoise3(seed ^ 0x6a17)
  const other = new ValueNoise3(seed ^ 0x6a99)
  const wind = new NoiseField({ noise, freq: 2.2, octaves: 3, tall: 6 / 2.2 })
  const eddy = new NoiseField({ noise, freq: 5, octaves: 4, tall: 13 / 5, warp: { by: [wind, null, wind], amount: 0.6 } })
  const roll = new NoiseField({ noise: other, freq: 9, octaves: 3, tall: 16 / 9, warp: { by: [eddy, null, eddy], amount: 0.27 } })
  const streak = new NoiseField({ noise: other, freq: 3, octaves: 3, tall: 30 / 3, warp: { by: [eddy, null, eddy], amount: 0.33 } })
  const wisp = new NoiseField({ noise: other, freq: 1.6, octaves: 3, tall: 15 / 1.6, ridged: true, at: [11, 0, 0] })
  const calm = unit(seed, 0x21)
  const push = layout.push + layout.morePush * (1 - calm)
  const lean = unit(seed, 0x26) * 6
  const glows = kind === 'hot'
  const wisps = kind === 'ice'
  return {
    fields: wisps ? [wind, eddy, roll, streak, wisp] : [wind, eddy, roll, streak],
    relief: -(kind === 'ice' || kind === 'haze' ? SOFT_RELIEF : DECK_RELIEF),
    row(g: GroundGrid, r: number, dirs: RowDirs): void {
      const at = r * g.width
      const { lat, cl } = dirs
      const polar = kind === 'smother' ? 0 : ramp01(1.02, 1.2, Math.abs(lat))
      for (let c = 0; c < g.width; c++) {
        const i = at + c
        const w = wind.data[i]
        const e = eddy.data[i]
        const o = roll.data[i]
        let lt = lat + push * (0.8 * w + 0.75 * e) + layout.roll * o
        if (kind === 'smother') {
          lt = Math.abs(lat) - 0.32 * Math.cos(-Math.PI + ((c + 0.5) / g.width) * TAU + lean) * cl + 0.16 * w + 0.07 * e
        }
        let t = beltAt(belts, lt) + layout.streak * streak.data[i] + layout.grain * o
        if (polar > 0) {
          t += polar * (0.6 * layout.pole - 0.6 * t + 0.14 * o)
        }
        if (wisps && w > 0.02 && wisp.data[i] > WISP_CUT) {
          t = 0
        }
        settle(g, i, t, glows)
      }
    },
    *stamp(g: GroundGrid): Generator<void> {
      for (const oval of ovals) {
        yield* stampOval(g, oval, other, glows)
      }
    },
  }
}
