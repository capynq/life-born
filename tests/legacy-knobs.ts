import { ACCRETION, BLACK_HOLE, COOLING, COSMIC, DUST_CAP, FEEDBACK, GALAXY_A, STAR_FORMATION, WORLD } from '../src/config'

const LEGACY: [object, Record<string, unknown>][] = [
  [WORLD, { scale: 1, voidContrast: 0 }],
  [DUST_CAP, { growth: 1.02 }],
  [COSMIC, { gasCount: 400 }],
  [COOLING, { mode: 'pairs', cell: 12, gridRate: 0.5, haloDrag: 0.2 }],
  [FEEDBACK, { radius: 0 }],
  [STAR_FORMATION, { mode: 'pairs', gridDensity: 1, efficiency: 0.05 }],
  [ACCRETION, { dustDust: 'merge', starStick: 3, starHitScale: 0.1, oldHitFactor: 1 }],
  [BLACK_HOLE, { retain: 1, starAbsorbStick: 1 }],
  [GALAXY_A, { starPass: 1 }],
]

export function pinLegacyKnobs(): () => void {
  const restores: (() => void)[] = []
  for (const [target, values] of LEGACY) {
    const record = target as Record<string, unknown>
    const saved: Record<string, unknown> = {}
    for (const key of Object.keys(values)) {
      saved[key] = record[key]
    }
    Object.assign(record, values)
    restores.push(() => Object.assign(record, saved))
  }
  return () => {
    for (const restore of restores) {
      restore()
    }
  }
}
