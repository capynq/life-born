import { CIV_ASK_COLUMNS, CIV_EPITAPH_COLUMNS, CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../features/civs/frame'
import type { FrameData } from '../worker/protocol'

const ROW_NAMES = ['id', 'parent', 'homeHost', 'slot', 'capital', 'galaxy', 'stage', 'stageYear', 'born', 'lights', 'peak', 'tpMask', 'flags', 'pattern', 'patternStart', 'K', 'P', 'C', 'cover'] as const
const EPITAPH_NAMES = ['id', 'homeSys', 'born', 'ended', 'cause', 'peak'] as const
const ASK_NAMES = ['civ', 'tp', 'cause', 'opened', 'deadline'] as const

export interface CivReadout {
  worldYear: number
  civs: Record<(typeof ROW_NAMES)[number], number>[]
  epitaphs: Record<(typeof EPITAPH_NAMES)[number], number>[]
  asks: Record<(typeof ASK_NAMES)[number], number>[]
  settled: number
  ships: number
}

export interface CivHooks {
  civs(): CivReadout | null
  civWatch(sysId: number, slot: number, on?: boolean): void
  civChoice(civ: number, tp: number, option: number): void
}

export interface CivSource {
  latest(): FrameData | null
  command(command: { type: 'civWatch'; sysId: number; slot: number; on: boolean } | { type: 'civChoice'; civ: number; tp: number; option: number }): void
}

function rowsOf<const N extends readonly string[]>(table: Float64Array, width: number, names: N): Record<N[number], number>[] {
  const out: Record<N[number], number>[] = []
  for (let o = 0; o + width <= table.length; o += width) {
    out.push(Object.fromEntries(names.map((name, k) => [name, table[o + k]])) as Record<N[number], number>)
  }
  return out
}

/* Dev only (LB-9 C3): `civs()` decodes the latest frame's civ tables; `civWatch` and `civChoice` send the year-keyed commands the C5 card will send. */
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
    civWatch: (sysId, slot, on = true) => source.command({ type: 'civWatch', sysId, slot, on }),
    civChoice: (civ, tp, option) => source.command({ type: 'civChoice', civ, tp, option }),
  }
}

export function installCivHooks(source: CivSource): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, civHooksOf(source))
}
