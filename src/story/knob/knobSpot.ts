import { layWay, type Spot } from '../hands/weld/seam'
import type { Knob } from './knobs'

const STEPS = 1000

const known = new WeakMap<Knob, Spot>()

/* Where a knob sits, in cells from the middle of its plate. */
export function knobSpot(k: Knob): Spot {
  const was = known.get(k)
  if (was !== undefined) {
    return was
  }
  const way = layWay(k.shape)
  const at = way[Math.min(way.length - 1, Math.round(k.at * way.length))]
  known.set(k, at)
  return at
}

/* Plate and place in one number, for its drawing. */
export const knobSeed = ({ shape, at }: Knob): number => shape * STEPS + Math.min(STEPS - 1, Math.round(at * STEPS))

export const knobOf = (seed: number): Pick<Knob, 'shape' | 'at'> => ({ shape: Math.floor(seed / STEPS), at: (seed % STEPS) / STEPS })
