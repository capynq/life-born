import { ValueNoise3 } from '../../surface/noise'
import type { Surface } from '../../surface/types'
import { FEATURE, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { NoiseField, type RowDirs } from './noiseField'
import { cracksOf, crackiness, stampCracks } from './shellCracks'

/* How much of a broken patch shows the stained ice between its blocks. */
const CHAOS_CUT = 0.38
/* Where the ice is broken: over this level of the patch noise on the most cracked shell, and how much higher on the calmest. */
const PATCH_CUT = 0.22
const PATCH_CALM = 0.2

/* An ice shell over a sea: bright smooth ice, patches of broken ice, and a few long cracks with short branches. */
export function shellGround(surface: Surface): GroundMaker {
  const { seed } = surface
  const noise = new ValueNoise3(seed ^ 0x2f1)
  const other = new ValueNoise3(seed ^ 0x77a3)
  const swell = new NoiseField({ noise, freq: 4, octaves: 4 })
  const patch = new NoiseField({ noise: other, freq: 1.7, octaves: 3 })
  const block = new NoiseField({ noise: other, freq: 13, octaves: 2, ridged: true })
  const patchCut = PATCH_CUT + PATCH_CALM * (1 - crackiness(seed)) + 0.06 * (unit(seed, 0x87) - 0.5)
  const cracks = cracksOf(seed)
  return {
    fields: [swell, patch, block],
    relief: 1.6,
    row(g: GroundGrid, r: number, _dirs: RowDirs): void {
      const at = r * g.width
      for (let i = at; i < at + g.width; i++) {
        g.h[i] = 0.05 * swell.data[i]
        g.feature[i] = FEATURE.none
        if (patch.data[i] > patchCut) {
          const j = block.data[i]
          g.h[i] += 0.05 * j
          if (j < CHAOS_CUT) {
            g.feature[i] = FEATURE.chaos
          }
        }
      }
    },
    stamp: (g: GroundGrid): Generator<void> => stampCracks(g, cracks),
  }
}
