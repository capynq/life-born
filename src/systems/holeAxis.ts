import { BLACK_HOLE } from '../config'
import { hash32 } from '../sim/rng'

const TWO_PI = 2 * Math.PI
const UINT32_RANGE = 4294967296

/* The jet axis of a black hole as a screen angle, the page's copy of jetAxis in features/blackHoleJets/jet.ts (tests pin the two together): fixed by the hole's id, precessing with epoch time. The sim's jet lies in the screen plane, so this is also the angle the close-up turns its disc by. */
export function holeAxis(seed: number, id: number, epochTime: number): number {
  return TWO_PI * (hash32(seed, id) / UINT32_RANGE) + BLACK_HOLE.jetPrecess * epochTime
}
