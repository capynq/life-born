import { BANG_END_S } from '../render/bang/bang.constants'
import { ROLL_RANGE } from '../render/bang/bangRoll.constants'
import { bangTiles } from '../render/bang/bangTiles'
import type { BootPlan } from '../save/boot'
import type { StartFn } from '../save/startup'
import { parseParams } from '../ui/params'
import { LOAD_BAKE_MS } from './bangBake.constants'

/* The oldest world whose plasma may still show, at the slowest tempo of a roll. */
const YOUNG_S = BANG_END_S / ROLL_RANGE.tempo[0]

/* A page that bangs on its own, or a universe saved while its plasma still showed: no waiting screen comes before it. */
function showsPlasmaAtOnce(plan: BootPlan, search: string): boolean {
  return parseParams(search, () => 0).autobang || (plan.kind === 'resume' && (plan.record.snapshot.epochElapsed ?? plan.record.summary.epochTime) < YOUNG_S)
}

async function bake(): Promise<void> {
  while (!bangTiles.step(LOAD_BAKE_MS)) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/* Such a start draws the plasma from its first frames: the patterns are made in slices before the game starts, so no frame of it waits for them. */
export function bakedFirst(start: StartFn, failed: (error: unknown) => void): StartFn {
  return (plan, env) => {
    if (!showsPlasmaAtOnce(plan, location.search) || bangTiles.whole) {
      start(plan, env)
      return
    }
    void bake()
      .then(() => start(plan, env))
      .catch(failed)
  }
}
