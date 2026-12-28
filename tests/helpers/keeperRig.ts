import type { Hurts } from '../../src/story/hurt/hurts'
import type { GuardKept } from '../../src/story/station/kept'
import { newStation } from '../../src/story/station/kept'
import type { Keeper } from '../../src/story/station/keeper/keeper'
import { onFoot, type OnFoot } from './stationRig'

export interface Kept { f: OnFoot; keeper: Keeper; guard: GuardKept }

/* He on a dead station with the old one in it. */
export function withKeeper(kind: 'watch' | 'relay' | 'husk' = 'relay', { hunts = true, seed = 7, calm = false, hurts, wears = [], mended = [], guard = { hunts, caught: 0 } }: { hunts?: boolean; seed?: number; calm?: boolean; hurts?: Hurts; wears?: readonly string[]; mended?: number[]; guard?: GuardKept } = {}): Kept {
  const f = onFoot({ ...newStation(0, kind), ...(kind === 'husk' ? { seed } : { broken: { seed, mended, used: [] } }), guard }, calm, { hurts, gear: { wears: (id: string) => wears.includes(id), wear: () => true } })
  const { keeper } = f.scene
  if (keeper === null) {
    throw new Error('nobody')
  }
  return { f, keeper, guard }
}

/* He stands on the deck of its room there, behind nothing. */
export function stands({ f, keeper }: Kept, x: number): void {
  keeper.hiding.leaves()
  f.scene.walker.put(x, f.scene.walker.on.floorUnder(x, keeper.home.floor - 12, 24) ?? keeper.home.floor)
}
