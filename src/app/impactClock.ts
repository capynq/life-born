import { YEARS_PER_GAME_SECOND } from '../systems/star'

/* The years before a hit lands, read off the clock the planets are drawn by. `systemTime` is the visual clock V (VisualClock.step): below the cosmic rung it is the world year in game-s (worldYear / YEARS_PER_GAME_SECOND, between steps plus the commanded rate), so the years left are the row's world year minus it; at the cosmic rung it is the played-back epoch time, so they are the row's epoch time minus it. The two rows' clocks differ by under a year (the world year is the integer floor of the epoch clock in years), so the rung change moves the result by less than a step. Never negative: after the hit the comet is at its target. */
export function yearsToHit(hitYear: number, hitEpoch: number, systemTime: number, slow: boolean): number {
  const years = slow ? hitYear - systemTime * YEARS_PER_GAME_SECOND : (hitEpoch - systemTime) * YEARS_PER_GAME_SECOND
  return years > 0 ? years : 0
}
