import type { Spot } from '../../plans/plan'
import { LIES } from './ways.constants'

/* A place on it, from its soles and as if it looked to the right, once it lies so far over. */
export function turned({ x, y }: Spot, over: number): Spot {
  const [c, n] = [Math.cos(leant(over)), Math.sin(leant(over))]
  const v = y - LIES.pivot
  return { x: x * c - v * n, y: x * n + v * c + LIES.pivot + Math.abs(over) * (over > 0 ? LIES.face : LIES.back).drops }
}

/* Back from there: what of it as it stands is at a place it lies on. */
export function stoodAt({ x, y }: Spot, over: number): Spot {
  const [c, n] = [Math.cos(leant(over)), Math.sin(leant(over))]
  const v = y - LIES.pivot - Math.abs(over) * (over > 0 ? LIES.face : LIES.back).drops
  return { x: x * c + v * n, y: v * c - x * n + LIES.pivot }
}

export const leant = (over: number): number => over * (over > 0 ? LIES.face : LIES.back).turn
