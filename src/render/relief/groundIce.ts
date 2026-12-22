import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { stampCrater, type CraterStyle } from './crater'
import { FEATURE, ramp01, texelRad, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { craterMarks } from './groundRock'
import { CellField, NoiseField, type RowDirs } from './noiseField'

const ICE_CRATER: CraterStyle = { floorAt: Infinity, floor: FEATURE.none, depth: 0.8 }

/* A frozen world: ridged ice uplands, smooth plains with a faint net of joints, and blue crevasses. An icy moon has the same ice with its craters in it. */
export function frozenGround(surface: Surface): GroundMaker {
  const { seed } = surface
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const other = new ValueNoise3(seed ^ 0x77a3)
  const base = new CellField(surface.height, surface.cols)
  const big = new NoiseField({ noise, freq: 1.6, octaves: 4, at: [5, 0, 0] })
  const rough = new NoiseField({ noise, freq: 3.4, octaves: 4, ridged: true })
  const bend = new NoiseField({ noise: other, freq: 3, octaves: 1 })
  const warp = (amount: number): { by: NoiseField[]; amount: number } => ({ by: [bend, bend, bend], amount })
  const joint = new NoiseField({ noise: other, freq: 8, octaves: 1, warp: warp(0.05) })
  const split = new NoiseField({ noise, freq: 2.6, octaves: 1, at: [8, 0, 0], warp: warp(0.11) })
  const grain = new NoiseField({ noise, freq: 14, octaves: 3 })
  const plainCut = 0.1 + 0.16 * unit(seed, 0x61)
  const cratered = surface.craters !== undefined
  const marks = cratered ? craterMarks(surface, 2) : []
  return {
    fields: [base, big, rough, bend, joint, split, grain],
    relief: 1.55,
    row(g: GroundGrid, r: number, _dirs: RowDirs): void {
      const at = r * g.width
      const soft = 1.2 * texelRad(g.width)
      for (let i = at; i < at + g.width; i++) {
        const b = big.data[i]
        const ridge = rough.data[i]
        const plain = ramp01(plainCut, plainCut + 0.1, b)
        g.h[i] =
          0.2 * (cratered ? 0 : base.data[i]) +
          0.1 * b +
          0.15 * ridge * ridge * ridge * (1 - plain) * ramp01(0, -0.25, b - 0.12) * 1.5 +
          0.012 * grain.data[i] +
          0.02 * plain * Math.min(1, Math.abs(joint.data[i]) * 7)
        let f: number = !cratered && ridge > 0.84 && b < -0.16 ? FEATURE.crag : FEATURE.none
        if (plain < 0.3 && Math.abs(split.data[i]) < Math.max(soft, 0.013 + 0.03 * ramp01(0.1, -0.3, b))) {
          f = FEATURE.crevasse
          g.h[i] -= 0.03
        }
        g.feature[i] = f
      }
    },
    *stamp(g: GroundGrid): Generator<void> {
      for (const m of marks) {
        yield* stampCrater(g, m, ICE_CRATER)
      }
    },
  }
}
