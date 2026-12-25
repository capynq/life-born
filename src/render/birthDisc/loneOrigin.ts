import { wrapDelta } from '../../sim/period'
import { drawnOffsetInto, hostsSystem, type PlanetSpec } from '../../systems'
import { hostCeiling, type HostColumns } from '../../systems/lost'
import { hostOfCeiling } from '../../systems/birthDisc'
import type { BodyView } from '../view'

/* The row of the star a lost world came from, which lives on after nearly every loss, or -1. */
export function originRow(view: Pick<BodyView, 'count' | 'kind' | 'sysId'>, sysId: number): number {
  for (let i = 0; i < view.count; i++) {
    if (view.sysId?.[i] === sysId && hostsSystem(view.kind[i], sysId)) {
      return i
    }
  }
  return -1
}

/* When the system the lost world in row `at` came from was born, or null where nothing holds that any more: its own row says it, else that of its star in row `host`. */
export function originBornAt(view: BodyView, at: number, host: number): number | null {
  const own = view.sysBornAt?.[at] ?? -1
  const born = own >= 0 || host < 0 ? own : (view.sysBornAt?.[host] ?? -1)
  return born >= 0 ? born : null
}

/* The mass of that star: as the lost world's own row holds it, for what is left of a star that ended weighs less; else by the star's row, else by the most it let its giants weigh, else that of a sun. */
export function originMass(view: BodyView, at: number, host: number): number {
  const held = view.originMass?.[at] ?? 0
  const mass = held > 0 || host < 0 ? held : (view.mass?.[host] ?? 0)
  return mass > 0 ? mass : hostOfCeiling(hostCeiling(view as HostColumns, at))
}

/* The way from the lost world in row `at` to the star in row `host`, as the light falls. */
export function towardOrigin(out: { x: number; y: number }, view: BodyView, at: number, host: number, period: number): void {
  const dx = view.x[host] - view.x[at]
  const dy = view.y[host] - view.y[at]
  const x = period > 0 ? wrapDelta(dx, period) : dx
  const y = period > 0 ? wrapDelta(dy, period) : dy
  const far = Math.hypot(x, y)
  if (far > 0) {
    out.x = x / far
    out.y = y / far
  }
}

/* The same with that star gone: the way to where it stood as the world was torn away, at the time `since`. */
export function towardLost(out: { x: number; y: number }, { x, e, omega, m0, period }: PlanetSpec, since: number): void {
  const { dx, dy } = drawnOffsetInto({ dx: 0, dy: 0 }, x, e, omega, m0, period, since)
  const far = Math.hypot(dx, dy)
  if (far > 0) {
    out.x = -dx / far
    out.y = -dy / far
  }
}
