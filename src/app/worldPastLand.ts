import type { LandKey } from '../features/worlds/types'
import type { Land } from '../systems/world/land'
import type { Snapshot } from '../systems/world/types'
import { keyText, landKeyOfRow, landKeyOfText } from './worldLands'
import type { WorldRow } from './worldWatch'

export interface PastLands {
  landOfKey(key: LandKey): Land | null
}

/* The land a look-back picture stands on (LB-132 slice A): the land of the snapshot's own key, so a past map is drawn on the regions and habitable cells of its time. A snapshot with no key text, a text that is no key, or the same key as today's stands on `today`. Null while its land is still being built (the caller asks again next frame). The terrain under the map is still today's surface: the portrait's surface goes through the shared morph book, which a past class would start a blend on. */
export function pastLandOf(seed: number, lands: PastLands, snap: Snapshot, row: WorldRow, today: Land): Land | null {
  const key = landKeyOfText(seed, snap.land)
  return key === null || keyText(key) === keyText(landKeyOfRow(seed, row)) ? today : lands.landOfKey(key)
}
