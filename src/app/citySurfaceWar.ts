import type { CitySide, CityWar } from '../render/cityWar'
import { COUNTRY_HEX } from '../render/worldInk'
import type { WorldMap } from '../render/worldMap'
import { siteOf } from '../render/worldSite'
import type { WarMark } from '../render/worldWar'
import { hash32 } from '../sim/rng'
import { NONE, WORLD } from '../systems/world/config'

/* Whether the city a surface view shows stands where a war is fought now (LB-133), read from the watched world's map and the globe's war marks: its region is the one the sim says a marked war is fought over now or, for a war that names none, it is held by one side and borders land of the other (by land, or by sea within the era's reach: the sim's front rule) or is the region that war last took. The enemy is the other side, and its side of the view is the way to the enemy's nearest held regions (east to the right, north up, as the city's patch of land is laid). Null for a city at peace. */
function enemyNeighbours(map: WorldMap, region: number, enemy: number): number[] {
  const { land, owner } = map
  const out: number[] = []
  for (let e = land.eStart[region]; e < land.eStart[region + 1]; e++) {
    if (owner[land.eTo[e]] === enemy) {
      out.push(land.eTo[e])
    }
  }
  const sea = WORLD.seaReach[map.era] ?? 0
  for (let e = land.sStart[region]; e < land.sStart[region + 1]; e++) {
    if (land.sDist[e] <= sea && owner[land.sTo[e]] === enemy) {
      out.push(land.sTo[e])
    }
  }
  return out
}

function sideOf(map: WorldMap, region: number, towards: readonly number[]): CitySide {
  const { cols } = map.land
  const here = siteOf(map.land, region)
  let dx = 0
  let dy = 0
  for (const r of towards) {
    const c = siteOf(map.land, r)
    if (c < 0 || here < 0) {
      continue
    }
    dx += ((((c % cols) - (here % cols)) % cols) + cols * 1.5) % cols - cols / 2
    dy += Math.floor(c / cols) - Math.floor(here / cols)
  }
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy < 0 ? 'top' : 'bottom'
}

function rgbOf(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

/* `marks`: the globe's war marks (live, and the ended ones still fading): the city shows a war as long as the globe does, at the mark's strength. */
export function cityWarOf(map: WorldMap, region: number, marks: readonly WarMark[]): CityWar | null {
  const holder = region < 0 ? undefined : map.owner[region]
  if (holder === undefined || holder === NONE) {
    return null
  }
  for (const m of marks) {
    if (m.a !== holder && m.b !== holder) {
      continue
    }
    const enemy = m.a === holder ? m.b : m.a
    const near = enemyNeighbours(map, region, enemy)
    if (m.region !== region && (m.fought || near.length === 0)) {
      continue
    }
    return {
      seed: hash32(hash32(map.seed, map.civ), region + 1),
      devast: map.devast[region] ?? 0,
      side: near.length === 0 ? null : sideOf(map, region, near),
      enemy: rgbOf(COUNTRY_HEX[map.colour[enemy & 255] % COUNTRY_HEX.length]),
      alpha: m.alpha,
    }
  }
  return null
}
