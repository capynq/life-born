import type { Region } from '../src/engine/region'
import { Kind } from '../src/sim/bodies'

/* Two co-moving stars at the box centre that merge on their first contact. Since GALAXY_A.starPass 0.25 the default box has no star collision in its first few minutes, so tests that need one early add this pair. */
export function addSlowStarPair(region: Region): void {
  const period = region.period()
  const x = period === null ? 0 : period.lowX + period.size / 2
  const y = period === null ? 0 : period.lowY + period.size / 2
  region.addBody({ kind: Kind.Star, x, y, vx: 0, vy: 0, mass: 12 })
  region.addBody({ kind: Kind.Star, x, y, vx: 0.01, vy: 0, mass: 12 })
}
