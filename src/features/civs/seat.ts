import type { Region } from '../../engine/region'
import { BIN_S } from '../../systems/bombardment'
import { CIV, STAGE } from '../../systems/civ/config'
import { isSeatless, lostOf, reseat, sameWorld, seatOf, worldSafe, type Seat } from '../../systems/civ/seat'
import type { Civ, CivWorld } from '../../systems/civ/types'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { colonyPick, NO_SLOT } from './colony'
import type { CivState } from './types'

const HIT_SPAN = 16
const MYR = 1e6

function recordAt(region: Region, state: CivState, light: number): SystemRecord | undefined {
  const hostId = state.host[light]
  return hostId < 0 ? undefined : region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
}

/* The rung of a planet slot's life as its record stands (0 for none), on the surface only when `surface`. */
function rungOn(record: SystemRecord | undefined, slot: number, surface: boolean): number {
  const entry = record?.life?.find((e) => e.slot === slot)
  return entry === undefined || entry.mode === 0 || (surface && entry.mode !== 1) ? 0 : entry.rung
}

/* The seat candidate (design 2.4), a pure function of sim state so the hand's preview and the handler agree: over the lights the civ holds, each light's colony world by the colonySlotOf rule with `lost` left out, kept when it carries surface life at rung 1 or more, ranked by rung, then the light's richness, then the lowest graph index. Null when none qualifies. */
export function seatCandidate(region: Region, state: CivState, w: CivWorld, civ: Civ, lost: Seat | null): Seat | null {
  const t = w.lights
  let best: Seat | null = null
  let bestRung = 0
  let bestRich = 0
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] !== civ.id) {
      continue
    }
    const light = t.light[s]
    const slot = colonyPick(region, state, light, lost !== null && lost.light === light ? lost.slot : NO_SLOT, NO_SLOT)
    const rung = slot === NO_SLOT ? 0 : rungOn(recordAt(region, state, light), slot, true)
    if (rung < 1) {
      continue
    }
    const rich = t.rich[s]
    if (best === null || rung > bestRung || (rung === bestRung && (rich > bestRich || (rich === bestRich && light < best.light)))) {
      best = { light, slot }
      bestRung = rung
      bestRich = rich
    }
  }
  return best
}

/* The candidate for a loss on the seat world now: only a starfaring civ moves its seat. */
export function seatForLoss(region: Region, state: CivState, w: CivWorld, civ: Civ): Seat | null {
  return civ.stage === STAGE.starfaring ? seatCandidate(region, state, w, civ, seatOf(civ)) : null
}

/* The lost world is safe when the civ still holds its light, it carries a spell now (its life entry's mode is not 0), the system's last large hit is returnCalm game-s behind and the loss returnDelayMyr. Null when not; else whether it has life to be heard through. */
function safeWorld(region: Region, state: CivState, w: CivWorld, civ: Civ, lost: Seat, year: number): { living: boolean } | null {
  if (w.lights.owner[lost.light] !== civ.id || year - (civ.lostAt ?? year) < CIV.returnDelayMyr * MYR) {
    return null
  }
  const record = recordAt(region, state, lost.light)
  const entry = record?.life?.find((e) => e.slot === lost.slot)
  if (record === undefined || entry === undefined || entry.mode === 0) {
    return null
  }
  if (record.hit !== undefined && region.time - Math.floor(record.hit / HIT_SPAN) * BIN_S < CIV.returnCalm) {
    return null
  }
  return { living: entry.rung >= 1 }
}

/* A seatless civ's seat: its birth world while it holds it with life on it and it is not waiting to be returned to, else the seat rule's candidate. */
function reseatOf(region: Region, state: CivState, w: CivWorld, civ: Civ): Seat | null {
  const lost = lostOf(civ)
  const waiting = lost !== null && sameWorld(lost, civ.home, civ.slot)
  if (!waiting && w.lights.owner[civ.home] === civ.id && rungOn(recordAt(region, state, civ.home), civ.slot, false) >= 1) {
    return { light: civ.home, slot: civ.slot }
  }
  return seatCandidate(region, state, w, civ, lost)
}

/* At each light refresh, for the civs that lost a world: the return once the lost world is safe, then a seat for the seatless. A civ that never lost its world is skipped on one field check. */
export function seatPass(region: Region, state: CivState, w: CivWorld, year: number): void {
  for (const id of [...w.live]) {
    const civ = w.civs[id]
    if (civ.seatLight === undefined || civ.slot < 0) {
      continue
    }
    const lost = lostOf(civ)
    const safe = lost === null ? null : safeWorld(region, state, w, civ, lost, year)
    if (lost !== null && safe !== null) {
      worldSafe(w, civ, year, safe.living)
    }
    if (isSeatless(civ)) {
      const seat = reseatOf(region, state, w, civ)
      if (seat !== null) {
        reseat(w, civ, seat, year)
      }
    }
  }
}
