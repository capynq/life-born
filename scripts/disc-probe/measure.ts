import type { Region } from '../../src/engine/region'
import { type Bodies, Kind } from '../../src/sim/bodies'
import { starLedger } from '../../src/features/starLedger'
import { centreOf, halfMassRadius } from '../discSpin'
import { type Tally, type Kin, type Sample, type MassAt, type Centre } from './types'
import { circularSpeed, indicesOf } from './field'

export function median(values: number[]): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b)
  if (v.length === 0) {
    return NaN
  }
  const mid = v.length >> 1
  return v.length % 2 === 1 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

function probeDisc(bodies: Bodies, ids: Iterable<number>): { cx: number; cy: number; r90: number } | null {
  const alive = indicesOf(bodies, ids).filter((i) => bodies.kind[i] === Kind.Star)
  if (alive.length === 0) {
    return null
  }
  const { cx, cy } = centreOf(bodies, alive)
  const dist = alive.map((i) => Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)).sort((a, b) => a - b)
  return { cx, cy, r90: dist[Math.min(dist.length - 1, Math.ceil(0.9 * dist.length) - 1)] }
}

function sq(x: number): number {
  return x * x
}

function kinematics(bodies: Bodies, alive: number[], frame: Centre, massAt: MassAt): Kin {
  let weight = 0
  let meanVr = 0
  let rmsVr = 0
  let meanVtOverVc = 0
  let rmsVtRes = 0
  let meanVt = 0
  let resSq = 0
  for (const i of alive) {
    const rx = bodies.x[i] - frame.x
    const ry = bodies.y[i] - frame.y
    const r = Math.hypot(rx, ry)
    if (r === 0) {
      continue
    }
    const m = bodies.mass[i]
    const dvx = bodies.vx[i] - frame.vx
    const dvy = bodies.vy[i] - frame.vy
    const ux = -ry / r
    const uy = rx / r
    const vr = (dvx * rx + dvy * ry) / r
    const vt = dvx * ux + dvy * uy
    const vc = circularSpeed(massAt, r)
    const ex = dvx - vc * ux
    const ey = dvy - vc * uy
    weight += m
    meanVr += m * (vr / vc)
    rmsVr += m * sq(vr / vc)
    meanVtOverVc += m * (vt / vc)
    rmsVtRes += m * sq((vt - vc) / vc)
    meanVt += m * vt
    resSq += m * (ex * ex + ey * ey)
  }
  if (weight <= 0) {
    return { vr: NaN, vrRms: NaN, vt: NaN, vtRes: NaN, sigma: NaN, vOverSigma: NaN }
  }
  const sigma = Math.sqrt(resSq / weight)
  return {
    vr: meanVr / weight,
    vrRms: Math.sqrt(rmsVr / weight),
    vt: meanVtOverVc / weight,
    vtRes: Math.sqrt(rmsVtRes / weight),
    sigma,
    vOverSigma: sigma > 0 ? Math.abs(meanVt / weight) / sigma : NaN,
  }
}

export function measure(region: Region, ids: number[], massAt: MassAt, t: number, tally: Tally, centre: Centre, r90: number, rd: number, vcRd: number): Sample {
  const { bodies } = region
  const alive = indicesOf(bodies, ids).filter((i) => bodies.kind[i] === Kind.Star)
  const probeCentre = centreOf(bodies, alive)
  const frameB: Centre = { x: probeCentre.cx, y: probeCentre.cy, vx: probeCentre.mvx, vy: probeCentre.mvy }
  const inside = alive.filter((i) => Math.hypot(bodies.x[i] - frameB.x, bodies.y[i] - frameB.y) < r90).length
  return {
    t,
    survivors: alive.length,
    hostRHalf: NaN,
    hostDrift: NaN,
    rHalf: halfMassRadius(bodies, alive),
    inR90: alive.length === 0 ? NaN : inside / alive.length,
    offset: Math.hypot(frameB.x - centre.x, frameB.y - centre.y) / rd,
    dvRel: Math.hypot(frameB.vx - centre.vx, frameB.vy - centre.vy) / vcRd,
    a: kinematics(bodies, alive, centre, massAt),
    b: kinematics(bodies, alive, frameB, massAt),
    losses: { ...tally },
  }
}

export function instrumentLosses(region: Region, probeIds: Set<number>, tally: Tally): void {
  const ledger = starLedger(region)
  const pending: boolean[] = []
  let seenBlackHole = ledger.blackHoleAbsorbed
  let seenOther = ledger.otherRemovals
  const removeBody = region.removeBody.bind(region)
  region.removeBody = (index: number): void => {
    const { bodies } = region
    if (bodies.kind[index] === Kind.Star) {
      const probe = probeIds.has(bodies.id[index])
      if (ledger.blackHoleAbsorbed > seenBlackHole) {
        seenBlackHole = ledger.blackHoleAbsorbed
        if (probe) {
          tally.blackHole++
        }
      } else if (ledger.otherRemovals > seenOther) {
        seenOther = ledger.otherRemovals
        if (probe) {
          tally.other++
        }
      } else {
        pending.push(probe)
      }
    }
    removeBody(index)
  }
  region.events.on('starCollision', (event) => {
    const pair = pending.splice(0)
    const probes = pair.filter((p) => p).length
    if (pair.length === 2) {
      if (probes === 2) {
        tally.ssProbePair++
      } else if (probes === 1) {
        tally.ssProbeOther++
      }
    }
    const disc = probeDisc(region.bodies, probeIds)
    if (disc !== null && Math.hypot(event.x - disc.cx, event.y - disc.cy) <= disc.r90) {
      tally.discAll++
      if (probes > 0) {
        tally.discProbe++
      }
    }
  })
}
