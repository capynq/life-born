import { CELL, PASSES } from './landform.constants'
import { mix, smoothstep, type TableNoise } from './noise'

/* Where to read the noise for a place so far round the world, and what each reading counts: before the round is full it passes over into how it began. */
export function waysTo(at: number, round?: number): { at: number; share: number }[] {
  if (round === undefined) {
    return [{ at, share: 1 }]
  }
  const on = at - Math.floor(at / round) * round
  const share = smoothstep(round - PASSES * CELL, round, on)
  return share > 0 ? [{ at: on, share: 1 - share }, { at: on - round, share }] : [{ at: on, share: 1 }]
}

/* Where the fine grain of a place is read. */
export interface Grain {
  x(x: number, y: number): number
  y(x: number, y: number): number
}

export const OWN_GRAIN: Grain = { x: (x) => x, y: (_, y) => y }

/* The noise a river bends by, the same wherever on the round one counts from. */
export function bends(noise: TableNoise, { x, y }: { x: number; y: number }, round: { x: number; y: number } | undefined, over: number, down: number): number {
  let sum = 0
  for (const a of waysTo(x, round?.x)) {
    for (const b of waysTo(y, round?.y)) {
      sum += a.share * b.share * noise.at(a.at / 30 + over, b.at / 30 + down)
    }
  }
  return sum
}

/* What it is on its way between two of the stops. */
export function along(stops: readonly number[], at: number): number {
  const k = Math.floor(at)
  return mix(stops[k], stops[Math.min(k + 1, stops.length - 1)], at - k)
}
