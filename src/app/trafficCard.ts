import { CIV_SHIP_COLUMNS, SHIP_KIND } from '../features/civs/frame'
import type { PlanetSpec } from '../systems'
import { STAGE } from '../systems/civ/config'
import { LANE, lanesOf } from '../render/trafficLanes'
import type { SystemCraft } from '../render/trafficTypes'
import { formatYearsShort } from '../ui/timeScale'
import { TRAFFIC_DARK, TRAFFIC_TIP, trafficBuilders, trafficHops, trafficLaunches, trafficShuttles, tripFlyingLine } from '../ui/trafficText'
import { TRIP_KIND } from '../worker/sysTripsTables'
import type { TrafficItem, TrafficView } from '../ui/trafficRow'
import type { CivInfo } from './civBook'
import { patternBusy } from './systemTraffic'

/* The Traffic row (LB-133 step 6): the lanes the system view draws round this star, counted over its present worlds, and the real launches in flight from or to it (the civShips rows: kind, launch and arrive years), as glyphs and counts with the words in the tooltip. Null when nothing flies. */

export interface TrafficFacts {
  craft: SystemCraft | undefined
  /* The people seated here, for the dark age line. */
  seated: Pick<CivInfo, 'stage' | 'pattern'> | undefined
  planets: readonly PlanetSpec[]
  sysId: number
  ships: Float64Array
  year: number
  /* The watched system's real trips in flight now by TRIP_KIND (TripScene.flying), null when the page holds none for this system: the hop count is then the hops in flight (a shuttle's half-day trips are a sample in the table, so its count stays the lanes'). */
  flying?: number[] | null
}

function launchLines(f: TrafficFacts, items: TrafficItem[]): string[] {
  const out: string[] = []
  for (const inbound of [false, true]) {
    for (const probe of [false, true]) {
      let n = 0
      let first = Infinity
      for (let o = 0; o + CIV_SHIP_COLUMNS <= f.ships.length; o += CIV_SHIP_COLUMNS) {
        const end = inbound ? f.ships[o + 2] : f.ships[o + 1]
        const isProbe = f.ships[o + 5] !== SHIP_KIND.colony
        if (end === f.sysId && isProbe === probe && f.ships[o + 3] <= f.year && f.ships[o + 4] > f.year) {
          n++
          first = Math.min(first, f.ships[o + 4] - f.year)
        }
      }
      if (n > 0) {
        out.push(trafficLaunches(probe, n, inbound, formatYearsShort(first)))
        items.push({ glyph: probe ? 'probe' : 'ship', count: `${inbound ? '+' : ''}${n}` })
      }
    }
  }
  return out
}

export function trafficCardOf(f: TrafficFacts): TrafficView | null {
  const lines: string[] = []
  const items: TrafficItem[] = []
  const c = f.craft
  if (c !== undefined) {
    let moons = 0
    let worlds = 0
    let shuttles = 0
    for (const l of lanesOf(c, f.planets, 1, Infinity)) {
      moons += l.kind === LANE.moon ? 1 : 0
      worlds += l.kind === LANE.hop ? 1 : 0
      shuttles += l.kind === LANE.shuttle ? c.habitats : 0
    }
    const real = c.left ? null : (f.flying ?? null)
    if (moons + worlds > 0) {
      lines.push(trafficHops(moons, worlds))
      items.push({ glyph: 'hop', count: String(real === null ? moons + worlds : real[TRIP_KIND.hop]) })
    }
    if (shuttles > 0) {
      lines.push(trafficShuttles(shuttles))
      items.push({ glyph: 'shuttle', count: String(shuttles) })
    }
    if (real !== null && real[TRIP_KIND.hop] + real[TRIP_KIND.shuttle] + real[TRIP_KIND.builder] > 0) {
      lines.push(tripFlyingLine(real[TRIP_KIND.hop], real[TRIP_KIND.shuttle], real[TRIP_KIND.builder]))
    }
    if (c.builders > 0) {
      const percent = Math.round(Math.min(1, c.swarm) * 100)
      lines.push(trafficBuilders(percent))
      items.push({ glyph: 'builder', count: `${percent}%` })
    }
  }
  const s = f.seated
  if (lines.length === 0 && s !== undefined && s.stage >= STAGE.spacefaring && s.stage !== STAGE.ended && patternBusy(s.pattern) <= 0) {
    lines.push(TRAFFIC_DARK)
    items.push({ glyph: 'dark', count: '' })
  }
  lines.push(...launchLines(f, items))
  return lines.length === 0 ? null : { items, tip: [TRAFFIC_TIP, ...lines].join('\n') }
}
