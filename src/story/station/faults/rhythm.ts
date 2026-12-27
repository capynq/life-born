import { mix, smooth } from '../../base/math'
import type { Weight } from '../weight/weight.constants'
import { CABLE, DRIVE } from './faults.constants'

/* What a cable does just now, and how far that has gone, 0 to 1. */
export interface Beat { is: 'quiet' | 'warns' | 'spits'; f: number }

export function cableAt(t: number): Beat {
  const { quiet, warns, spits } = CABLE
  const at = t % (quiet + warns + spits)
  if (at < quiet) {
    return { is: 'quiet', f: at / quiet }
  }
  return at < quiet + warns ? { is: 'warns', f: (at - quiet) / warns } : { is: 'spits', f: (at - quiet - warns) / spits }
}

const RESTS = 0.05

/* How bright its bare end is: it swells, holds and dies, and never comes at a stroke; each goes on where the last one ended. */
export function glowOf({ is, f }: Beat): number {
  return is === 'quiet' ? RESTS : is === 'warns' ? RESTS + 0.45 * f * f : mix(mix(RESTS + 0.45, 1, smooth(0, 0.35, f)), RESTS, smooth(0.6, 1, f))
}

/* How strongly its bow of light stands: up, and away again. */
export const bowOf = ({ is, f }: Beat): number => (is === 'spits' ? smooth(0, 0.32, f) * (1 - smooth(0.62, 1, f)) : 0)

/* Both as calm eyes see them: one long slow swell from its first warning to its end, and dim. */
export function calmly({ is, f }: Beat): { glow: number; bow: number } {
  const { warns, spits } = CABLE
  const g = is === 'quiet' ? 0 : (is === 'warns' ? f * warns : warns + f * spits) / (warns + spits)
  return { glow: RESTS + 0.3 * Math.sin(g * Math.PI) ** 2, bow: is === 'spits' ? 0.24 * Math.sin(f * Math.PI) ** 2 : 0 }
}

/* What a room weighs whose drive starves, and how loud that hums before it comes, 0 to 1. */
export function driveAt(t: number): { now: Weight; hums: number } {
  const { none, warns, full } = DRIVE
  const at = t % (none + warns + full)
  return at < none ? { now: 'none', hums: 0 } : at < none + warns ? { now: 'none', hums: (at - none) / warns } : { now: 'full', hums: 1 }
}
