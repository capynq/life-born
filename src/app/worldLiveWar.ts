import { countryNameOf, type WorldMap } from '../render/worldMap'
import { countryHex } from '../render/worldInk'
import type { WarMark } from '../render/worldWar'
import { LIVE_WAR_COPY } from './people/story/worldStory.constants'

/* The newest war being fought on the watched world, for the look-back's live mark (LB-133): the side that opened it first in the words and the two colours, and the region a click turns the globe to, the one its mark stands on. Null while no war is fought. */
export function liveWarOf(map: WorldMap, all: readonly WarMark[]): { tip: string; pair: [string, string]; region: number } | null {
  const marks = all.filter((m) => m.alpha >= 1)
  const newest = marks.find((m) => m.rank === 0) ?? marks[0]
  if (newest === undefined) {
    return null
  }
  const [attacker, defender] = newest.sides
  const pair: [string, string] = [countryHex(map.colour[attacker & 255]), countryHex(map.colour[defender & 255])]
  return { tip: LIVE_WAR_COPY.tip(countryNameOf(map, attacker), countryNameOf(map, defender), marks.length - 1), pair, region: newest.region }
}
