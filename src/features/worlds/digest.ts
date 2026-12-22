import type { Region } from '../../engine/region'
import { numbersDigest } from '../../systems/civ/digest'
import { worldDigest } from '../../systems/world/state'
import { catchUpWorlds } from './run'
import { worldsStateOf } from './state'
import { WORLDS_ID } from './types'

const CLASS_CODES = new Map<string, number>()

function codeOf(cls: string): number {
  let code = CLASS_CODES.get(cls)
  if (code === undefined) {
    code = 0
    for (let i = 0; i < cls.length; i++) {
      code = (code * 31 + cls.charCodeAt(i)) >>> 0
    }
    CLASS_CODES.set(cls, code)
  }
  return code
}

/* The digest the schedule, resume and one-way tests pin (design 8): every world caught up to the civ year first, then in record order the anchor, the civs looked at, the records given to resettled worlds, and per record its civ, land key, decided count, ended year, the civ it follows on its world (-1 for none), its own id when it is a resettled world's fresh record (-1 for none), whether it was cut down and the world's own digest (land version, regions, countries or the kept country rows, cities, wars, log, snapshots and the script queue). The watch target, the land builds, the caches and the stamps stay out. */
export function worldDigestOf(region: Region): string {
  if (!region.installed.includes(WORLDS_ID)) {
    return 'none'
  }
  catchUpWorlds(region)
  const state = worldsStateOf(region)
  const out: number[] = [state.anchored ? 1 : 0, state.seen, state.records.length, state.resettled ?? 0]
  for (const r of state.records) {
    const k = r.key
    out.push(r.civ, k.sysId, k.slot, k.seed, codeOf(k.cls), k.wet, k.bare, k.tempK, k.under, r.decided, r.ended, r.prev ?? -1, r.rid ?? -1, r.compact === true ? 1 : 0)
    const d = worldDigest(r.world)
    for (let i = 0; i < d.length; i += 8) {
      out.push(parseInt(d.slice(i, i + 8), 16))
    }
  }
  return numbersDigest(out)
}
