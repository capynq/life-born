export const SPEED_LADDER: readonly number[] = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64]
export const MIN_SPEED = SPEED_LADDER[0]
export const MAX_SPEED = SPEED_LADDER[SPEED_LADDER.length - 1]
export const DEFAULT_SPEED = 1

/* Distance ties go to the slower rung: strict comparison keeps the first (lowest) match. */
export function snapToRung(value: number): number {
  let best = SPEED_LADDER[0]
  for (const rung of SPEED_LADDER) {
    if (Math.abs(rung - value) < Math.abs(best - value)) {
      best = rung
    }
  }
  return best
}
