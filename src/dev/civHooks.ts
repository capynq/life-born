import { CIV_ASK_COLUMNS, CIV_EPITAPH_COLUMNS, CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../features/civs/frame'
import type { FrameData } from '../worker/protocol'
import type { CivLayer } from '../app/civLayer'
import type { SwarmMark } from '../app/civSwarms'
import type { FlowStats } from '../app/civFlow'

const ROW_NAMES = ['id', 'parent', 'homeHost', 'slot', 'capital', 'galaxy', 'stage', 'stageYear', 'born', 'lights', 'peak', 'tpMask', 'flags', 'pattern', 'patternStart', 'K', 'P', 'C', 'cover', 'seatHost', 'seatSlot', 'lostHost', 'lostSlot', 'lostAt', 'ring', 'homeSys', 'lostConflict', 'birthGalaxy', 'dK', 'dP', 'endIn', 'foe'] as const
const EPITAPH_NAMES = ['id', 'homeSys', 'born', 'ended', 'cause', 'peak', 'parent', 'slot', 'ice', 'stars', 'joined', 'ascended', 'birthGalaxy'] as const
const ASK_NAMES = ['civ', 'tp', 'cause', 'opened', 'deadline'] as const

const ALONG = Array.from({ length: 19 }, (_, k) => (k + 1) / 20)

export interface CivReadout {
  worldYear: number
  civs: Record<(typeof ROW_NAMES)[number], number>[]
  epitaphs: Record<(typeof EPITAPH_NAMES)[number], number>[]
  asks: Record<(typeof ASK_NAMES)[number], number>[]
  settled: number
  ships: number
}

/* The map layer's cost and hues (LB-9 C4): table read (per new frame), scene build and draw ms per frame as p50 / p95 over the last samples, the hue of each civ, and whether two civs in view share one. */
export interface CivLayerReadout {
  read: { p50: number; p95: number; n: number }
  build: { p50: number; p95: number; n: number }
  draw: { p50: number; p95: number; n: number }
  dom: { p50: number; p95: number; n: number }
  hues: Record<string, number>
  inView: number[]
  clash: boolean
  tally: ReturnType<CivLayer['tally']>
  capitals: { civ: number; lights: number; stage: number; host: number; x: number; y: number }[]
  worlds: { civ: number; x: number; y: number; role: string }[]
  /* The nods to classic science fiction so far, and the peoples asked for before a frame showed them (always none). */
  nods: { civ: number; nod: string }[]
  nodsMissed: number[]
}

export interface CivHooks {
  civs(): CivReadout | null
  civLayer(reset?: boolean): CivLayerReadout | null
  /* The last scene's galaxy traffic: links in view and how busy, the lanes laid (with some places along each), ship marks drawn, and the flights held (streaks among them). */
  civTraffic(): (FlowStats & { shipMarks: number; flights: { probes: number; streaks: number; real: number }; live: { civ: number; fromHost: number; toHost: number; u: number; span: number }[]; rate: number; moving: boolean; lanes: { civ: number; level: number; length: number; shown: number; places: { x: number; y: number }[] }[] }) | null
  /* The page's swarm index (W5): one entry per light with a swarm, by its host star. */
  civSwarms(): SwarmMark[]
  /* The system view's launch legs this tick (LB-133 step 6): host body id, out or in, how far along. */
  craftLegs(): { host: number; inbound: boolean; u: number }[]
  /* Each settled light's civ and world place (unwrapped), and the box period: for map measurements. */
  civPlaces(): { period: number; civ: number[]; x: number[]; y: number[]; share: number[] } | null
  civWatch(sysId: number, slot: number, on?: boolean): void
  civMayAsk(civ: number, on?: boolean): void
  civChoice(civ: number, tp: number, option: number): void
}

export interface CivSource {
  layer?: CivLayer
  latest(): FrameData | null
  command(command: { type: 'civWatch'; sysId: number; slot: number; on: boolean } | { type: 'civMayAsk'; civ: number; on: boolean } | { type: 'civChoice'; civ: number; tp: number; option: number }): void
}

function rowsOf<const N extends readonly string[]>(table: Float64Array, width: number, names: N): Record<N[number], number>[] {
  const out: Record<N[number], number>[] = []
  for (let o = 0; o + width <= table.length; o += width) {
    out.push(Object.fromEntries(names.map((name, k) => [name, table[o + k]])) as Record<N[number], number>)
  }
  return out
}

function quantiles(list: readonly number[]): { p50: number; p95: number; n: number } {
  const sorted = [...list].sort((a, b) => a - b)
  const at = (q: number): number => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))])
  return { p50: at(0.5), p95: at(0.95), n: sorted.length }
}

function capitalsOf(layer: CivLayer, frame: FrameData | null): CivLayerReadout['capitals'] {
  const out: CivLayerReadout['capitals'] = []
  if (frame === null) {
    return out
  }
  for (const info of layer.book.civs.values()) {
    const sys = info.capitalSys >= 0 ? info.capitalSys : layer.book.homeSysOf(info)
    const i = layer.book.indexOfSys.get(sys)
    if (i !== undefined && i < frame.count) {
      out.push({ civ: info.id, lights: info.lights, stage: info.stage, host: frame.id[i], x: frame.x[i], y: frame.y[i] })
    }
  }
  return out.sort((a, b) => b.lights - a.lights)
}

function layerReadout(layer: CivLayer, frame: FrameData | null): CivLayerReadout {
  const hues: Record<string, number> = {}
  for (let civ = 0; civ < layer.hues.size; civ++) {
    const hue = layer.hues.hueOf(civ)
    if (hue >= 0) {
      hues[String(civ)] = hue
    }
  }
  const inView = layer.inViewCivs()
  const shown = inView.map((civ) => layer.hues.hueOf(civ))
  return { read: quantiles(layer.readMs), build: quantiles(layer.buildMs), draw: quantiles(layer.drawMs), dom: quantiles(layer.domMs), hues, inView, clash: new Set(shown).size !== shown.length, tally: layer.tally(), capitals: capitalsOf(layer, frame), worlds: layer.worlds.map((w) => ({ ...w })), nods: layer.nods?.all() ?? [], nodsMissed: [...(layer.nods?.missed ?? [])] }
}

/* Dev only (LB-9 C3): `civs()` decodes the latest frame's civ tables; `civWatch`, `civMayAsk` and `civChoice` send the year-keyed commands the C5 card will send. */
export function civHooksOf(source: CivSource): CivHooks {
  return {
    civs: () => {
      const frame = source.latest()
      if (frame === null) {
        return null
      }
      return {
        worldYear: frame.worldYear,
        civs: rowsOf(frame.civRows, CIV_ROW_COLUMNS, ROW_NAMES),
        epitaphs: rowsOf(frame.civEpitaphs, CIV_EPITAPH_COLUMNS, EPITAPH_NAMES),
        asks: rowsOf(frame.civAsks, CIV_ASK_COLUMNS, ASK_NAMES),
        settled: frame.civLights.length / CIV_LIGHT_COLUMNS,
        ships: frame.civShips.length / CIV_SHIP_COLUMNS,
      }
    },
    craftLegs: () => (source.layer === undefined ? [] : source.layer.craftLegs.map((l) => ({ host: l.host, inbound: l.inbound, u: l.u }))),
    civSwarms: () => (source.layer === undefined ? [] : [...source.layer.swarms.byHost.values()].map((m) => ({ ...m }))),
    civLayer: (reset = false) => {
      const layer = source.layer
      if (layer === undefined) {
        return null
      }
      const out = layerReadout(layer, source.latest())
      if (reset) {
        layer.buildMs.length = 0
        layer.readMs.length = 0
        layer.drawMs.length = 0
        layer.domMs.length = 0
      }
      return out
    },
    civTraffic: () => {
      const layer = source.layer
      if (layer === undefined) {
        return null
      }
      const { clock } = layer.fx
      const frame = source.latest()
      const hostOf = (sys: number): number => {
        const i = layer.book.indexOfSys.get(sys)
        return frame === null || i === undefined || i >= frame.count ? -1 : frame.id[i]
      }
      const flights = { probes: 0, streaks: 0, real: 0 }
      const live: { civ: number; fromHost: number; toHost: number; u: number; span: number }[] = []
      for (const f of layer.fx.flights.values()) {
        const u = layer.fx.progress(f, clock.year)
        flights.probes += f.probe ? 1 : 0
        flights.streaks += !f.probe && f.streak ? 1 : 0
        flights.real += !f.probe && !f.streak ? 1 : 0
        if (!f.probe && clock.year >= f.launch && u < 1) {
          live.push({ civ: f.civ, fromHost: hostOf(f.from), toHost: hostOf(f.to), u, span: f.arrive - f.launch })
        }
      }
      return { ...layer.map.tradeFlow.stats(), shipMarks: layer.map.scene.ships.length / 5, flights, live, rate: clock.rate, moving: clock.moving, lanes: layer.map.scene.lanes.map(({ civ, level, length, shown, ax, bx, mx, ay, by, my }) => ({ civ, level, length, shown, places: ALONG.map((u) => ({ x: (1 - u) ** 2 * ax + 2 * u * (1 - u) * mx + u * u * bx, y: (1 - u) ** 2 * ay + 2 * u * (1 - u) * my + u * u * by })) })) }
    },
    civPlaces: () => {
      const frame = source.latest()
      const book = source.layer?.book
      if (frame === null || book === undefined) {
        return null
      }
      const out = { period: frame.period, civ: [] as number[], x: [] as number[], y: [] as number[], share: [] as number[] }
      for (let r = 0; r < book.count; r++) {
        const i = book.indexOfRow(r)
        if (!book.isMark(r) && i >= 0 && i < frame.count) {
          out.civ.push(book.civ[r])
          out.x.push(frame.x[i])
          out.y.push(frame.y[i])
          out.share.push(book.share[r])
        }
      }
      return out
    },
    civWatch: (sysId, slot, on = true) => source.command({ type: 'civWatch', sysId, slot, on }),
    civMayAsk: (civ, on = true) => source.command({ type: 'civMayAsk', civ, on }),
    civChoice: (civ, tp, option) => source.command({ type: 'civChoice', civ, tp, option }),
  }
}

export function installCivHooks(source: CivSource): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, civHooksOf(source))
}
