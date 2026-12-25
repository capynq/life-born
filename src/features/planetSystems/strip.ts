import { STRIP } from '../../config'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { CellGrid } from '../../sim/neighbors'
import { imageNear, wrapDelta } from '../../sim/period'
import { isForming } from './forming'
import { active, captureHost, isLost, outermostOrbit, planetsOf, recordOf, setRecord } from './record'
import { inherited, release } from './release'
import { BIN_S } from '../../systems/bombardment'
import { HOST_KINDS, MASSIVE_KINDS, SHOWER_COOLDOWN_BINS, SHOWER_RANGE, type Source, type SystemRecord } from './types'

const PLANET_X_MAX = 0.25 * Math.pow(2.2, 7)

/* Past an ordinary system's edge the tearing distance grows far slower than the orbit: orbits are drawn thousands of times too large against the room between stars, so a far planet would be torn by any star going by. */
export function tearingX(x: number): number {
  return x <= STRIP.edgeX ? x : STRIP.edgeX * Math.pow(x / STRIP.edgeX, STRIP.outerPower)
}

export function stripReach(): number {
  return Math.min(STRIP.maxRange, (STRIP.scale * PLANET_X_MAX) / (STRIP.k * STRIP.ratioMin))
}

function passerCutoff(region: Region, host: number, passer: number, distance: number): number {
  const { bodies } = region
  const ratio = Math.min(STRIP.ratioMax, Math.max(STRIP.ratioMin, Math.cbrt(bodies.mass[host] / bodies.mass[passer])))
  return distance * STRIP.k * ratio
}

let stripScratch = new Int32Array(64)

/* A massive neighbour inside the shower range stirs the comets of this bin; a cooldown of a few bins keeps a dense core from running away. */
function markShower(region: Region, record: SystemRecord): void {
  const bin = Math.floor(region.time / BIN_S)
  if (record.showerBin === undefined || bin - record.showerBin >= SHOWER_COOLDOWN_BINS) {
    record.showerBin = bin
  }
}

export const stripSystem: System = {
  id: 'planetSystems.strip',
  phase: 'post',
  order: 27,
  rateHz: STRIP.rateHz,
  update(region: Region): void {
    if (!active(region)) {
      return
    }
    const { bodies } = region
    const reach = stripReach()
    const reachClear = reach * reach * (1 + 1e-9)
    const hostIds: number[] = []
    const period = region.period()
    const size = period?.size ?? 0
    const cells = new CellGrid(bodies, (i) => MASSIVE_KINDS.includes(bodies.kind[i]), reach, period)
    for (let i = 0; i < bodies.count; i++) {
      if (HOST_KINDS.includes(bodies.kind[i]) && recordOf(region, bodies.id[i]) !== undefined) {
        hostIds.push(bodies.id[i])
      }
    }
    for (const hostId of hostIds) {
      const h = bodies.indexOf(hostId)
      const record = recordOf(region, hostId)
      if (h < 0 || record === undefined) {
        continue
      }
      let cutoff = Infinity
      let passer = -1
      let nearest = Infinity
      const cx = cells.colOf(bodies.x[h])
      const cy = cells.rowOf(bodies.y[h])
      let count = 0
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const c = cells.cellAt(cx + dx, cy + dy)
          if (c < 0) {
            continue
          }
          for (let p = cells.starts[c]; p < cells.starts[c + 1]; p++) {
            if (count === stripScratch.length) {
              const grown = new Int32Array(count * 2)
              grown.set(stripScratch)
              stripScratch = grown
            }
            stripScratch[count++] = cells.members[p]
          }
        }
      }
      const candidates = stripScratch.subarray(0, count).sort()
      for (let q = 0; q < count; q++) {
        const j = candidates[q]
        if (j === h) {
          continue
        }
        const ex = size > 0 ? wrapDelta(bodies.x[j] - bodies.x[h], size) : bodies.x[j] - bodies.x[h]
        const ey = size > 0 ? wrapDelta(bodies.y[j] - bodies.y[h], size) : bodies.y[j] - bodies.y[h]
        if (ex * ex + ey * ey > reachClear) {
          continue
        }
        const d = Math.hypot(ex, ey)
        if (d > reach) {
          continue
        }
        nearest = Math.min(nearest, d)
        const c = passerCutoff(region, h, j, d)
        if (c < cutoff) {
          cutoff = c
          passer = j
        }
      }
      if (nearest <= SHOWER_RANGE) {
        markShower(region, record)
      }
      if (passer < 0 || STRIP.scale * tearingX(outermostOrbit(region, record.sysId)) <= cutoff) {
        continue
      }
      const host = captureHost(region, h)
      const passerState: Source = {
        x: size > 0 ? imageNear(bodies.x[passer], bodies.x[h], size) : bodies.x[passer],
        y: size > 0 ? imageNear(bodies.y[passer], bodies.y[h], size) : bodies.y[passer],
        vx: bodies.vx[passer],
        vy: bodies.vy[passer],
        mass: bodies.mass[passer],
      }
      for (const planet of planetsOf(region, record)) {
        if (isLost(record, planet) || isForming(region, record, planet) || STRIP.scale * tearingX(planet.x) <= cutoff) {
          continue
        }
        record.mask = (record.mask | (1 << planet.index)) >>> 0
        setRecord(region, hostId, record)
        release(region, record.sysId, planet, host, 'pass', passerState, 1, { origin: inherited(record, host.originMass) })
      }
    }
  },
}
