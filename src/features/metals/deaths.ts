import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { ccYield, takeMetal, traceEjecta, traceOf, type Trace } from './flows'
import { METALS } from './state'

export function deathTrace(region: Region, index: number, kind: number, mass: number): Trace | null {
  return kind === Kind.WhiteDwarf ? traceOf(region, index, 'agb', METALS.agb) : traceOf(region, index, 'cc', ccYield(mass))
}

/* A pair body loses what left it (the grains from `from`, the deposit on nearby gas and the wind) at its own metal fraction, and all of it carries the ejecta composition. */
export function pairDeathMetals(region: Region, trace: Trace | null, index: number, from: number, gone: number, blown: number): void {
  if (trace === null) {
    return
  }
  traceEjecta(region, trace, from, gone, blown)
  takeMetal(region, index, gone, trace.src)
}
