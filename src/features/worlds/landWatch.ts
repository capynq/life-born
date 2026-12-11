import type { Region } from '../../engine/region'
import type { CivWorld } from '../../systems/civ/types'
import { civStateOf } from '../civs/state'
import { takeLandMoved } from '../planetSystems/landMoved'
import { keyOfRow, isLandRow, landRowOf } from './landRow'
import { liveLandKey, push } from './script'
import { landKeyText } from './state'
import { LAND_POLL_STEPS, type LandKey, type WorldRecord, type WorldsState } from './types'

/* The key the world will stand on once its queue is consumed: the last queued land row's, else the record's own. A change is compared with this, so a world that lags behind a change does not queue it twice. */
export function queuedKey(record: WorldRecord): LandKey {
  const q = record.world.queue
  for (let i = q.length - 1; i >= 0; i--) {
    if (isLandRow(q[i])) {
      return keyOfRow(record.key, q[i])
    }
  }
  return record.key
}

/* One live record's land key read again from the planet as it stands, and a land row (design 3.1) queued at `year` when its text differs from the queued key. It is applied when the world's own ticks reach that year, never at this step. */
function checkLand(region: Region, state: WorldsState, w: CivWorld, record: WorldRecord, year: number): void {
  const key = liveLandKey(region, w, w.civs[record.civ])
  if (key !== null && landKeyText(key) !== landKeyText(queuedKey(record))) {
    push(region, state, record, landRowOf(year, key))
  }
}

/* Land follows the planet (LB-132 slice A): every live record is read again at once when its host's climate or impact traits just changed (the planetSystems seam), and otherwise every LAND_POLL_STEPS steps on a phase from its civ id (the star's ageing). */
export function detectLand(region: Region, state: WorldsState, w: CivWorld, year: number): void {
  const moved = takeLandMoved(region)
  const host = civStateOf(region).host
  const phase = region.steps % LAND_POLL_STEPS
  for (const record of state.records) {
    if (record.ended >= 0) {
      continue
    }
    if (record.civ % LAND_POLL_STEPS === phase || (moved.size > 0 && moved.has(host[w.civs[record.civ].home] ?? -1))) {
      checkLand(region, state, w, record, year)
    }
  }
}
