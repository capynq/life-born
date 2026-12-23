import { BANG_END_S } from '../render/bang/bang.constants'
import { ROLL_RANGE } from '../render/bang/bangRoll.constants'
import { bangTiles, type BangTileBake } from '../render/bang/bangTiles'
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

type Tiles = Pick<BangTileBake, 'whole' | 'step'>

/* The wait between slices, cut short when the tab is hidden, where a timer may come a second late or more. */
function pause(): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', done)
      resolve()
    }
    const timer = setTimeout(done, 0)
    document.addEventListener('visibilitychange', done)
  })
}

/* In a hidden tab all is made in one go: no one sees it stall. */
async function bake(tiles: Tiles): Promise<void> {
  while (!tiles.step(document.hidden ? Number.POSITIVE_INFINITY : LOAD_BAKE_MS)) {
    await pause()
  }
}

/* Such a start draws the plasma from its first frames: the patterns are made in slices before the game starts, so no frame of it waits for them. */
export function bakedFirst(start: StartFn, failed: (error: unknown) => void, tiles: Tiles = bangTiles): StartFn {
  return (plan, env) => {
    if (!showsPlasmaAtOnce(plan, location.search) || tiles.whole) {
      start(plan, env)
      return
    }
    void bake(tiles)
      .then(() => start(plan, env))
      .catch(failed)
  }
}
