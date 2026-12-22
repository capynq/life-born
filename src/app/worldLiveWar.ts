import { countryNameOf, type WorldMap } from '../render/worldMap'
import { countryHex } from '../render/worldInk'
import type { WarMark } from '../render/worldWar'
import type { LaneIcon } from '../ui/watchWorldLane'
import { LIVE_WAR_COPY, LIVE_WAR_KEY } from './worldStrip.constants'

/* The newest war being fought on the watched world, as the strip's live mark at its now (LB-133): the side that opened it first in the words and the two colours, and the region a click turns the globe to, the one its mark stands on. Null while no war is fought. */
export function liveWarOf(map: WorldMap, all: readonly WarMark[], now: number): { icon: LaneIcon; region: number } | null {
  const marks = all.filter((m) => m.alpha >= 1)
  const newest = marks.find((m) => m.rank === 0) ?? marks[0]
  if (newest === undefined) {
    return null
  }
  const [attacker, defender] = newest.sides
  const pair: [string, string] = [countryHex(map.colour[attacker & 255]), countryHex(map.colour[defender & 255])]
  return { icon: { key: LIVE_WAR_KEY, icon: '', tip: LIVE_WAR_COPY.tip(countryNameOf(map, attacker), countryNameOf(map, defender), marks.length - 1), left: now, rank: 0, pair }, region: newest.region }
}
