import { hash32 } from '../../sim/rng'
import { craterSpecs } from '../../surface/generate'
import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { stampCrater, type CraterMark, type CraterStyle } from './crater'
import { FEATURE, ramp01, TAU, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { NoiseField, type RowDirs } from './noiseField'

const SMALL_CRATERS = 190
const YOUNG_MAX = 4
const POLAR_ICE_CHANCE = 0.35
const MARE_STYLE: CraterStyle = { floorAt: 0.13, floor: FEATURE.mare, depth: 1 }

/* The craters the surface was stamped with, at their own places and sizes, then a crowd too small for its cells; the largest first, so the small ones cut into them. */
export function craterMarks(surface: Surface, youngMax = YOUNG_MAX): CraterMark[] {
  const marks: CraterMark[] = []
  const cellRad = Math.PI / surface.rows
  const { seed } = surface
  const stamped = surface.craters
  if (stamped !== undefined) {
    craterSpecs(stamped.seed, stamped.count).forEach((c, k) => {
      marks.push({ lat: c.lat, lon: c.lon, rad: c.radiusCells * cellRad, seed: hash32(seed, k), young: false })
    })
  }
  for (let k = 0; k < SMALL_CRATERS; k++) {
    marks.push({ lat: Math.asin(2 * unit(seed ^ 0x11, k) - 1), lon: unit(seed ^ 0x12, k) * TAU - Math.PI, rad: 0.014 + 0.03 * unit(seed ^ 0x13, k) ** 4, seed: hash32(seed ^ 9, k), young: false })
  }
  marks.sort((p, q) => q.rad - p.rad)
  let young = 0
  for (const m of marks) {
    if (young < youngMax && m.rad > 0.04 && m.rad < 0.1 && m.seed % 7 === 0) {
      m.young = true
      young++
    }
  }
  return marks
}

/* A bare rock: worn highlands, dark flat seas of old lava, and craters everywhere. */
export function rockGround(surface: Surface): GroundMaker {
  const { seed } = surface
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const other = new ValueNoise3(seed ^ 0x77a3)
  const big = new NoiseField({ noise, freq: 1.4, octaves: 4, at: [3, 0, 0] })
  const fine = new NoiseField({ noise, freq: 7, octaves: 4 })
  const wrinkle = new NoiseField({ noise: other, freq: 6, octaves: 2, ridged: true })
  const mareCut = -0.24 + 0.3 * unit(seed, 0x31)
  const polar = unit(seed, 0x35) < POLAR_ICE_CHANCE
  const marks = craterMarks(surface)
  return {
    fields: [big, fine, wrinkle],
    relief: 1.9,
    row(g: GroundGrid, r: number, dirs: RowDirs): void {
      const at = r * g.width
      const lat = Math.abs(dirs.lat)
      for (let i = at; i < at + g.width; i++) {
        const b = big.data[i]
        const f = fine.data[i]
        const low = ramp01(mareCut + 0.06, mareCut - 0.06, b + 0.12 * f)
        g.h[i] = (0.09 * b + 0.03 * f) * (1 - 0.85 * low) - 0.02 * low + 0.004 * low * wrinkle.data[i]
        g.feature[i] = polar && lat > 1.28 + 0.1 * f ? FEATURE.cap : low > 0.5 ? FEATURE.mare : FEATURE.none
      }
    },
    *stamp(g: GroundGrid): Generator<void> {
      for (const m of marks) {
        yield* stampCrater(g, m, MARE_STYLE)
      }
    },
  }
}
