import { hash, TAU } from '../../base/math'

/* The air over a ground, right and toward the viewer, in cells a second. */
export interface Wind {
  x: number
  y: number
}

/* How hard it blows on a plain day and how much more in its gusts; how slowly it turns and how far. */
const BLOWS = { least: 9, more: 22, gust: 9, breath: 0.23, turns: 0.05, wide: 0.7 } as const

/* Each ground has its own wind, always from about one side, that comes and goes. `storm` 0 to 1. */
export function windOf(spot: number, t: number, storm: number): Wind {
  const way = hash(spot, 641) * TAU + Math.sin(t * BLOWS.turns + hash(spot, 642) * TAU) * BLOWS.wide
  const plain = BLOWS.least + BLOWS.more * hash(spot, 643) + BLOWS.gust * Math.sin(t * BLOWS.breath) * Math.sin(t * BLOWS.breath * 2.7)
  const v = plain * (1 + 2 * storm)
  return { x: Math.cos(way) * v, y: Math.sin(way) * v }
}
