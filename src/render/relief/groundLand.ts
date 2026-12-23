import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { coverAt, FieldRow } from './groundCover'
import { FEATURE, ramp01, unit, WATER_DEEP, WATER_SHELF, type GroundGrid, type GroundMaker } from './groundGrid'
import { CellField, NoiseField, type RowDirs } from './noiseField'

const DEEP_AT = 0.32
const SHELF_AT = 0.1

function landRange(surface: Surface): number {
  let hi = surface.seaLevel
  for (const v of surface.height) {
    hi = Math.max(hi, v)
  }
  return Math.max(1e-6, hi - surface.seaLevel)
}

function depthClass(d: number): number {
  return d > DEEP_AT ? WATER_DEEP : d < SHELF_AT ? WATER_SHELF : 0
}

/* A world with seas and biomes: its own coasts and heights, ridged mountain chains growing out of the high ground, bare crags and snowy peaks, and a shelf that deepens away from the shore. */
export function landGround(surface: Surface): GroundMaker {
  const { seed, seaLevel } = surface
  const range = landRange(surface)
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const base = new CellField(surface.height, surface.cols)
  const fine = new NoiseField({ noise, freq: 11, octaves: 3 })
  const ridge = new NoiseField({ noise, freq: 4.2, octaves: 5, ridged: true })
  const plots = new FieldRow(seed)
  return {
    fields: [base, fine, ridge],
    relief: 1,
    row(g: GroundGrid, r: number, dirs: RowDirs): void {
      const at = r * g.width
      plots.enter(r / g.height, dirs.lat, g.width)
      for (let i = at; i < at + g.width; i++) {
        const hh = (base.data[i] - seaLevel) / range
        const f = fine.data[i]
        const rd = ridge.data[i]
        g.h[i] = 0.35 * Math.max(0, hh) + 0.3 * rd * rd * rd * (0.12 + 0.88 * ramp01(0.12, 0.75, hh)) + 0.02 * f
        const crag = rd > 0.86
        const land = hh > 0.35 && rd > 0.72 ? (crag ? FEATURE.highCrag : FEATURE.peak) : crag && hh > 0.3 ? FEATURE.crag : coverAt(f, plots.kindAt(i - at))
        g.feature[i] = land | depthClass(-hh + 0.05 * f)
      }
    },
  }
}

/* A dry world: red uplands ending in scarps, dune fields across the basins, long canyons, pale salt flats and small polar caps, with what little water and green the map gives it. */
export function desertGround(surface: Surface): GroundMaker {
  const { seed, seaLevel } = surface
  const range = landRange(surface)
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const other = new ValueNoise3(seed ^ 0x77a3)
  const base = new CellField(surface.height, surface.cols)
  const big = new NoiseField({ noise, freq: 1.7, octaves: 4, at: [2, 0, 0] })
  const fine = new NoiseField({ noise, freq: 11, octaves: 3 })
  const ridge = new NoiseField({ noise, freq: 4.2, octaves: 5, ridged: true })
  const drift = new NoiseField({ noise: other, freq: 4, octaves: 2 })
  const fieldOf = new NoiseField({ noise: other, freq: 6, octaves: 2, at: [5, 0, 0] })
  const rift = new NoiseField({ noise: other, freq: 1.5, octaves: 1, at: [3, 0, 0], tall: 1.73, warp: { by: [fine, fine, fine], amount: 0.1 } })
  const wind = unit(seed, 0x71) * Math.PI
  const wx = Math.cos(wind)
  const wz = Math.sin(wind)
  const scarpCut = 0.27 + 0.2 * unit(seed, 0x73)
  return {
    fields: [base, big, fine, ridge, drift, fieldOf, rift],
    relief: 2,
    row(g: GroundGrid, r: number, dirs: RowDirs): void {
      const at = r * g.width
      const { x, z, y } = dirs
      const lat = Math.abs(dirs.lat)
      const dunes = g.width >= 512 ? 1 : 0
      for (let c = 0; c < g.width; c++) {
        const i = at + c
        const b = big.data[i]
        const f = fine.data[i]
        const rd = ridge.data[i]
        const mesa = ramp01(0.06, 0.1, b + 0.12 * f)
        const basin = ramp01(-0.05, -0.2, b)
        const gap = Math.abs(rift.data[i])
        let h = 0.1 * base.data[i] + 0.06 * b + 0.05 * mesa + 0.05 * mesa * rd * rd * rd + 0.006 * f
        if (dunes * basin > 0) {
          h += 0.0042 * Math.sin((x[c] * wx + z[c] * wz) * 104 + y * 46 + 5 * drift.data[i]) * basin * ramp01(-0.12, 0.3, fieldOf.data[i])
        }
        let mark: number = mesa > 0.5 ? (b > scarpCut ? FEATURE.scarp : FEATURE.mesa) : FEATURE.none
        if (gap < 0.05 && b > -0.15) {
          h -= 0.13 * (1 - gap / 0.05)
          mark = gap < 0.02 ? FEATURE.canyon : FEATURE.scarp
        }
        if (basin > 0.5 && f > 0.42) {
          mark = FEATURE.salt
        }
        if (lat > 1.22 + 0.16 * f - 0.1 * b) {
          mark = FEATURE.cap
        }
        g.h[i] = h
        g.feature[i] = mark | depthClass((seaLevel - base.data[i]) / range + 0.05 * f)
      }
    },
  }
}
