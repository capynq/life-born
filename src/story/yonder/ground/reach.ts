import { LEAP } from '../../leap/leap.constants'

/* How far a leap from standing goes over even ground, its key held, on a world that pulls so. */
export function reachOf(pull: number): number {
  const high = LEAP.rise * LEAP.hold + LEAP.rise ** 2 / (2 * pull)
  return LEAP.stand * (LEAP.hold + LEAP.rise / pull + Math.sqrt((2 * high) / pull))
}
