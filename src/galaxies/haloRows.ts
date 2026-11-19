import { HALOS } from '../config'
import { HALO_COLUMNS } from '../features/halos/model'
import { HOLE_STATE } from '../features/smbh'

export interface HaloRow {
  uid: number
  anchorId: number
  x: number
  y: number
  mass: number
  rt: number
  stellarMass: number
  centralHoleId: number
}

export interface HaloHint {
  uid: number
  x: number
  y: number
  rs: number
  mass?: number
  rt?: number
  anchorId?: number
}

export function haloRowsOf(rows: ArrayLike<number> | undefined): HaloRow[] {
  if (rows === undefined) {
    return []
  }
  const out: HaloRow[] = []
  for (let k = 0; k + HALO_COLUMNS <= rows.length; k += HALO_COLUMNS) {
    out.push({
      uid: rows[k],
      anchorId: rows[k + 1],
      x: rows[k + 2],
      y: rows[k + 3],
      mass: rows[k + 4],
      rt: rows[k + 5],
      stellarMass: rows[k + 6],
      centralHoleId: rows[k + 7],
    })
  }
  return out
}

export function haloHintsOf(rows: readonly HaloRow[]): HaloHint[] {
  return rows.map((r) => ({ uid: r.uid, x: r.x, y: r.y, rs: r.rt / HALOS.concentration, mass: r.mass, rt: r.rt, anchorId: r.anchorId }))
}

export function nearestHalo(x: number, y: number, hints: readonly HaloHint[]): HaloHint | undefined {
  let best: HaloHint | undefined
  let bestD = Infinity
  for (const h of hints) {
    const d = Math.hypot(x - h.x, y - h.y)
    if (d > h.rs) {
      continue
    }
    if (d < bestD || (d === bestD && best !== undefined && h.uid < best.uid)) {
      best = h
      bestD = d
    }
  }
  return best
}

export const HOLE_CAPPED = HOLE_STATE.atCap

export function isCentralHoleState(state: number | undefined): boolean {
  return state === HOLE_STATE.belowTarget || state === HOLE_STATE.atCap
}
