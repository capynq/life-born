import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { FEATURE, ramp01, TAU, texelRad, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { CellField, NoiseField, type RowDirs } from './noiseField'

const GLOW = { bright: 255, melt: 200, lake: 230, raft: 60, near: 60, flank: 90 } as const
const LAKE_RISE = 0.035
const WARP = 0.21

/* Where its volcanoes stand and how wide they are. */
export function volcanoesOf(seed: number): { lat: number; lon: number; r: number }[] {
  return Array.from({ length: 5 + (seed % 5) }, (_, k) => ({ lat: Math.asin(1.7 * unit(seed ^ 0x51, k) - 0.85), lon: unit(seed ^ 0x52, k) * TAU - Math.PI, r: 0.12 + 0.12 * unit(seed ^ 0x53, k) }))
}

/* A lava world: a dark cooled crust broken by a net of glowing cracks, lakes of melt with rafts of crust on them where the surface has its seas of lava, and volcanoes with runs of melt. */
export function lavaGround(surface: Surface): GroundMaker {
  const { seed, seaLevel } = surface
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const other = new ValueNoise3(seed ^ 0x77a3)
  const wx = new NoiseField({ noise, freq: 2, octaves: 3, at: [9, 0, 0] })
  const wy = new NoiseField({ noise, freq: 2, octaves: 3, at: [0, 9, 0] })
  const wz = new NoiseField({ noise, freq: 2, octaves: 3, at: [0, 0, 9] })
  const warp = { by: [wx, wy, wz], amount: WARP }
  const base = new CellField(surface.height, surface.cols)
  const big = new NoiseField({ noise, freq: 1.5, octaves: 4 })
  const wide = new NoiseField({ noise: other, freq: 3.1, octaves: 1, warp })
  const mid = new NoiseField({ noise: other, freq: 6.5, octaves: 1, at: [4, 0, 0], warp })
  const thin = new NoiseField({ noise: other, freq: 13, octaves: 1, at: [0, 4, 0], warp })
  const raft = new NoiseField({ noise: other, freq: 7, octaves: 2, ridged: true, warp })
  const rough = new NoiseField({ noise, freq: 9, octaves: 3, ridged: true })
  const width = 0.05
  return {
    fields: [wx, wy, wz, base, big, wide, mid, thin, raft, rough],
    relief: 1.5,
    row(g: GroundGrid, r: number, _dirs: RowDirs): void {
      const at = r * g.width
      const soft = Math.max(1, (0.9 * texelRad(g.width)) / 0.0055)
      for (let i = at; i < at + g.width; i++) {
        const b = big.data[i]
        const c1 = Math.abs(wide.data[i])
        const c2 = mid.held ? Math.abs(mid.data[i]) : 1
        const c3 = thin.held ? Math.abs(thin.data[i]) : 1
        const near = ramp01(0.35, -0.3, b)
        const crack = Math.min(c1 / (width * 1.5), c2 / (width * (0.35 + near)), c3 / Math.max(1e-3, width * 1.1 * (near - 0.6)))
        g.h[i] = 0.16 * b + 0.09 * Math.min(1, c1 * 5) + 0.05 * Math.min(1, c2 * 6) + 0.03 * rough.data[i]
        if (base.data[i] < seaLevel + LAKE_RISE * (1 + b)) {
          const crust = raft.data[i]
          const solid = crust < 0.4
          g.feature[i] = crust > 0.86 ? FEATURE.bright : solid ? FEATURE.none : FEATURE.melt
          g.h[i] = solid ? -0.02 : -0.05
          g.glow[i] = solid ? GLOW.raft : GLOW.lake
        } else if (crack < 0.45 / soft) {
          g.feature[i] = FEATURE.bright
          g.glow[i] = GLOW.bright
        } else if (crack < 1) {
          g.feature[i] = FEATURE.melt
          g.glow[i] = GLOW.melt
        } else {
          g.feature[i] = FEATURE.none
          g.glow[i] = crack < 2.6 ? GLOW.near : 0
        }
      }
    },
    *stamp(g: GroundGrid): Generator<void> {
      for (const { lat, lon, r } of volcanoesOf(seed)) {
        yield* stampVolcano(g, lat, lon, r)
      }
    },
  }
}

function* stampVolcano(g: GroundGrid, lat: number, lon: number, rad: number): Generator<void> {
  const { width: W, height: H } = g
  const sl = Math.sin(lat)
  const cl = Math.cos(lat)
  const y0 = Math.max(0, Math.floor(((Math.PI / 2 - lat - rad) / Math.PI) * H))
  const y1 = Math.min(H - 1, Math.ceil(((Math.PI / 2 - lat + rad) / Math.PI) * H))
  const c0 = Math.round(((lon + Math.PI) / TAU) * W)
  for (let y = y0; y <= y1; y++) {
    const la = Math.PI / 2 - ((y + 0.5) / H) * Math.PI
    const half = Math.min(W / 2, Math.ceil((rad / Math.max(0.03, Math.cos(la)) / TAU) * W) + 1)
    for (let k = -half; k < half; k++) {
      const dl = (k / W) * TAU
      const d = Math.acos(Math.min(1, sl * Math.sin(la) + cl * Math.cos(la) * Math.cos(dl))) / rad
      if (d >= 1) {
        continue
      }
      const i = y * W + ((((c0 + k) % W) + W) % W)
      const theta = Math.atan2(la - lat, dl * cl)
      const run = Math.abs(Math.sin(theta * 2.5 + 3 * Math.sin(d * 5 + lat * 9)))
      g.h[i] = g.h[i] * d + rad * 0.8 * (1 - d) * (1 - d) - (d < 0.14 ? rad * 0.3 : 0)
      if (d < 0.11) {
        g.feature[i] = FEATURE.bright
        g.glow[i] = GLOW.bright
      } else if (run < 0.12 * (1 - d) && d < 0.85) {
        g.feature[i] = FEATURE.melt
        g.glow[i] = GLOW.melt
      } else {
        g.feature[i] = FEATURE.none
        g.glow[i] = d < 0.25 ? GLOW.flank : 0
      }
    }
    yield
  }
}
