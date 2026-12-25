import type { MatName } from '../../../../render/closer/mats.constants'
import { PALETTE_RGB } from '../../../../render/palette'
import { MAT, RAMP_ROW, RAMP_STEPS } from '../../../../render/relief/materials.constants'
import { reliefRamps } from '../../../../render/relief/reliefRamps'
import { hex, mix, type RGB } from '../../../base/math'
import { GLOBE_PULL, type Inks } from '../ground.constants'
import type { GroundWorld } from '../groundWorld'

const lightOf = ([r, g, b]: RGB): number => (r * 3 + g * 6 + b) / 10

/* Seas and rivers keep their own colours. */
const WET = new Set<MatName>(['deep', 'sea', 'river', 'shallow'])

const hexOf = (rgb: RGB): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/* The colours the globe lights this world's ground through, from its shade to its full light. */
function globeSteps({ surface, climate }: GroundWorld, icy: boolean): RGB[] {
  const ramps = reliefRamps(climate)
  const row = (icy ? (surface.cls === 'icy-ocean' ? MAT.shell : MAT.snow) : MAT.regolith) * RAMP_ROW
  return Array.from({ length: RAMP_STEPS }, (_, k): RGB => {
    const at = ramps[row + k] * 3
    return [PALETTE_RGB[at], PALETTE_RGB[at + 1], PALETTE_RGB[at + 2]]
  })
}

/* The globe's colour that is as light as `light`, between two of its steps. */
function toneAt(steps: readonly RGB[], light: number): RGB {
  const k = steps.findIndex((s) => lightOf(s) >= light)
  if (k <= 0) {
    return steps[k === 0 ? 0 : steps.length - 1]
  }
  const [a, b] = [steps[k - 1], steps[k]]
  const t = (light - lightOf(a)) / Math.max(1, lightOf(b) - lightOf(a))
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

/* Bare rock and frost in the hues their globe has, each ink as light as it was: the ground one stands on is the one seen from space. */
export function globeInks(world: GroundWorld, inks: Inks, icy: boolean): Inks {
  const steps = globeSteps(world, icy)
  const out: Inks = { ...inks }
  for (const [name, ink] of Object.entries(inks) as [MatName, string][]) {
    if (!WET.has(name)) {
      const own = hex(ink)
      const to = toneAt(steps, lightOf(own))
      const gain = lightOf(own) / Math.max(1, lightOf(to))
      const pulled = (c: 0 | 1 | 2): number => mix(own[c], Math.min(255, to[c] * gain), GLOBE_PULL)
      out[name] = hexOf([pulled(0), pulled(1), pulled(2)])
    }
  }
  return out
}
