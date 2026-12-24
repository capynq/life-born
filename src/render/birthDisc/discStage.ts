import { smoothstep } from '../camera'
import { DISC_LEVELS, DUST_GONE, DUST_KEPT, DUST_LOW, EDGE_SOFT, FROST_FROM, GAPS_OPEN, GAPS_WIDEN, GAPS_WIDER, MOONS_OPEN_UNTIL, NEWBORN_POWER, NEWBORN_UNTIL } from './disc.constants'

/* How a birth disc looks at one share of its life: nothing in it is drawn by lot, so the same giant at the same time is the same disc. */
export interface DiscStage {
  /* How wide the moons' gaps are, 1 when just cleared. */
  gaps: number
  density: number
  power: number
  /* The share of its width over which it fades out at the rim, and how far in the ice begins. */
  fade: number
  frost: number
  /* How far it still wears the dusty inks it was born in. */
  dusty: number
  /* How much of the ring that stays behind has come out of it. */
  ring: number
  /* How far it has settled into the way that ring lies. */
  level: number
  /* How far the moons' paths have opened to the map's circles. */
  open: number
}

export const over = ([from, to]: readonly [number, number], at: number): number => smoothstep(Math.min(1, Math.max(0, (at - from) / (to - from))))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function stageOf(part: number): DiscStage {
  const born = 1 - over(NEWBORN_UNTIL, part)
  const low = over(DUST_LOW, part)
  const gone = over(DUST_GONE, part)
  return {
    gaps: over(GAPS_OPEN, part) * mix(1, GAPS_WIDER, over(GAPS_WIDEN, part)),
    density: mix(1, DUST_KEPT, low) * (1 - gone),
    power: mix(1, NEWBORN_POWER, born),
    fade: mix(mix(EDGE_SOFT[1], EDGE_SOFT[0], born), EDGE_SOFT[2], low),
    frost: mix(mix(FROST_FROM[1], FROST_FROM[0], born), FROST_FROM[2], low),
    dusty: born,
    ring: gone,
    level: over(DISC_LEVELS, part),
    open: over([1, MOONS_OPEN_UNTIL], part),
  }
}
