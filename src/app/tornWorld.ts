import type { SimEvent } from '../engine/events'
import { originRow } from '../render/birthDisc/loneOrigin'
import { drawnOffsetInto } from '../systems'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { DrawnFrame } from './frameIntake'
import type { PairBook } from './pairBook'
import type { SystemWorlds } from './systemWorlds'
import type { WorldLookup } from './worldLookup'

export interface TornWorldDeps {
  client: Pick<SimClient, 'latest'>
  intake: { readonly drawn: Pick<DrawnFrame, 'systemTime' | 'pick'> | null; readonly pairs: Pick<PairBook, 'setOut'> }
  lookup: Pick<WorldLookup, 'hostAt'>
  closeUp: { readonly worlds: Pick<SystemWorlds, 'passOn'> }
}

/* The page draws every orbit at a part of its size in the sim, which sets a torn world down on the full one: it sets out from where it was drawn instead, with the globe it had (LB-144). The star may have gone with the same event, so it is found in the last picture drawn. */
export function noteTorn(d: TornWorldDeps, event: SimEvent): void {
  const { latest } = d.client
  const { drawn, pairs } = d.intake
  if (event.type !== 'planetStripped' || event.rogueId === null || latest === null || drawn === null) {
    return
  }
  const row = indexOfId(latest.id, latest.count, event.rogueId)
  const planet = row < 0 ? undefined : d.lookup.hostAt(latest, row).planets.find((p) => p.index === event.index)
  if (planet === undefined) {
    return
  }
  const { pick, systemTime } = drawn
  const host = originRow(pick, event.sysId)
  if (host < 0) {
    return
  }
  const star = pick.id[host]
  const { dx, dy } = drawnOffsetInto({ dx: 0, dy: 0 }, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
  const livesOn = indexOfId(latest.id, latest.count, star) >= 0
  pairs.setOut(event.rogueId, { x: pick.x[host] + dx, y: pick.y[host] + dy }, livesOn ? { id: star, x: dx, y: dy } : null)
  d.closeUp.worlds.passOn(star, event.index, event.rogueId)
}
