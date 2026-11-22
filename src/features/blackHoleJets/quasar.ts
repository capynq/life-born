import { COSMIC, DISCS, INFLOW, SMBH } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { wrapDelta } from '../../sim/period'
import { bodyRoom, headroom } from '../dustCap'
import { hotHalo, moveHot, TWO_PI, VENT_EPSILON } from './state'
import { hotDrop, hotMove, hotRain } from '../metals'

function enclosedMass(region: Region, hole: number, reach: number): number {
  const { bodies } = region
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  const size = region.period()?.size ?? 0
  let total = 0
  for (let j = 0; j < bodies.count; j++) {
    const dx = size > 0 ? wrapDelta(bodies.x[j] - hx, size) : bodies.x[j] - hx
    const dy = size > 0 ? wrapDelta(bodies.y[j] - hy, size) : bodies.y[j] - hy
    if (dx * dx + dy * dy <= reach * reach) {
      total += bodies.mass[j]
    }
  }
  return total
}

export function hostSense(region: Region, hole: number): number {
  const { bodies } = region
  const reach = 0.5 * SMBH.rainDistance
  const reach2 = reach * reach
  const size = region.period()?.size ?? 0
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  let m = 0
  let sx = 0
  let sy = 0
  let px = 0
  let py = 0
  let lz = 0
  for (let j = 0; j < bodies.count; j++) {
    const kind = bodies.kind[j]
    if (kind !== Kind.Dust && kind !== Kind.Star) {
      continue
    }
    const dx = size > 0 ? wrapDelta(bodies.x[j] - hx, size) : bodies.x[j] - hx
    const dy = size > 0 ? wrapDelta(bodies.y[j] - hy, size) : bodies.y[j] - hy
    if (dx * dx + dy * dy > reach2) {
      continue
    }
    const mj = bodies.mass[j]
    m += mj
    sx += mj * dx
    sy += mj * dy
    px += mj * bodies.vx[j]
    py += mj * bodies.vy[j]
    lz += mj * (dx * bodies.vy[j] - dy * bodies.vx[j])
  }
  if (!(m > 0)) {
    return 1
  }
  return lz - (sx * py - sy * px) / m >= 0 ? 1 : -1
}

function rainAround(region: Region, hole: number, parcels: number): void {
  const { bodies } = region
  const reach = SMBH.rainDistance
  const circular = Math.sqrt((region.config.G * enclosedMass(region, hole, reach)) / reach)
  const inward = INFLOW.boundFactor * circular
  const sense = region.cosmic === null ? 1 : DISCS.hostRain ? hostSense(region, hole) : region.rng.next() < 0.5 ? -1 : 1
  const swirl = sense * INFLOW.spinFactor * circular
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  const hvx = bodies.vx[hole]
  const hvy = bodies.vy[hole]
  const stream = TWO_PI * region.rng.next()
  for (let k = 0; k < parcels; k++) {
    const angle = stream + SMBH.rainSpread * region.rng.gaussian()
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    region.addBody({ kind: Kind.Dust, x: hx + reach * c, y: hy + reach * s, vx: hvx - c * inward - s * swirl, vy: hvy - s * inward + c * swirl, mass: COSMIC.gasMass })
  }
}

function withholdInflow(region: Region, parcels: number): void {
  const inflow = region.featureState.inflow as { accumulator: number } | undefined
  if (inflow !== undefined) {
    inflow.accumulator -= parcels
  }
}

function heaviestHole(region: Region): number {
  const { bodies } = region
  let best = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && (best < 0 || bodies.mass[i] > bodies.mass[best])) {
      best = i
    }
  }
  return best
}

/* a full hole's surplus joins its galaxy's hot halo, gas too hot to draw as grains; it cools back as streams that fall in from rainDistance, and each returned parcel replaces one inflow parcel */
export function quasarCensus(region: Region, dt: number): void {
  const { bodies } = region
  const hot = hotHalo(region)
  for (const key of Object.keys(hot.window)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    const tally = hot.window[id]
    if (hole >= 0) {
      region.events.emit('quasarWind', { holeId: id, mass: tally.mass, meals: tally.count, x: bodies.x[hole], y: bodies.y[hole], time: region.time })
    }
    delete hot.window[id]
  }
  for (const key of Object.keys(hot.held)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    if (hole >= 0 && bodies.kind[hole] === Kind.BlackHole) {
      continue
    }
    const heir = heaviestHole(region)
    if (heir >= 0) {
      moveHot(hot, bodies.id[heir], id)
      hotMove(region, bodies.id[heir], id)
    }
  }
  const fade = 1 - Math.exp(-dt / SMBH.rainTime)
  let room = Math.min(headroom(region), bodyRoom(region))
  for (const key of Object.keys(hot.held)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    if (hole < 0) {
      continue
    }
    const held = hot.held[id]
    const due = Math.min(held, (hot.due[id] ?? 0) + held * fade)
    const parcels = Math.max(0, Math.min(Math.floor(due / COSMIC.gasMass), room))
    const mass = parcels * COSMIC.gasMass
    hot.due[id] = due - mass
    if (held <= VENT_EPSILON) {
      delete hot.held[id]
      delete hot.due[id]
      hotDrop(region, id)
      continue
    }
    if (parcels === 0) {
      continue
    }
    const from = bodies.count
    rainAround(region, hole, parcels)
    hotRain(region, id, held, from)
    room -= parcels
    hot.held[id] = held - mass
    hot.rained += mass
    hot.parcels += parcels
    withholdInflow(region, parcels)
  }
}
