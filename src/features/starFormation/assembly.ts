import { STAR_FORMATION } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { CellGrid, membersWithin } from '../../sim/neighbors'
import { toNearestImage } from '../../sim/period'
import { hash32 } from '../../sim/rng'
import { nodeKey } from '../gasGrid'
import { birthZ } from '../metals'
import { noteAssembledStar, noteBirth, type BirthPath } from '../starLedger'
import { setFuel } from '../stellarFuel'

export interface Conversion {
  id: number
  target: number
}

interface Assembly {
  ids: number[]
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}

export function salpeterMass(u: number, lo: number, hi: number, slope: number): number {
  const e = 1 - slope
  const a = lo ** e
  const b = hi ** e
  return (a + u * (b - a)) ** (1 / e)
}

function freeNear(region: Region, wrapped: CellGrid, seedIndex: number, radius: number, used: Set<number>, size: number): { j: number; d: number }[] {
  const { bodies } = region
  const near: { j: number; d: number }[] = []
  for (const j of membersWithin(wrapped, bodies, bodies.x[seedIndex], bodies.y[seedIndex], radius)) {
    if (j === seedIndex || used.has(bodies.id[j])) {
      continue
    }
    toNearestImage(bodies, j, bodies.x[seedIndex], bodies.y[seedIndex], size)
    near.push({ j, d: Math.hypot(bodies.x[j] - bodies.x[seedIndex], bodies.y[j] - bodies.y[seedIndex]) })
  }
  return near
}

export function gatherAssemblies(region: Region, conversions: Conversion[], free: (index: number) => boolean, radius: number = STAR_FORMATION.gatherRadius): Assembly[] {
  const { bodies } = region
  const period = region.period()
  const wrapped = period === null ? null : new CellGrid(bodies, free, radius, period)
  const bins = new Map<number, number[]>()
  for (let i = 0; i < bodies.count; i++) {
    if (wrapped !== null || !free(i)) {
      continue
    }
    const key = nodeKey(Math.floor(bodies.x[i] / radius), Math.floor(bodies.y[i] / radius))
    const bin = bins.get(key)
    if (bin) {
      bin.push(i)
    } else {
      bins.set(key, [i])
    }
  }
  const used = new Set<number>()
  const assemblies: Assembly[] = []
  for (const { id, target } of conversions) {
    if (used.has(id)) {
      continue
    }
    const seedIndex = bodies.indexOf(id)
    const members = [seedIndex]
    let mass = bodies.mass[seedIndex]
    if (mass < target) {
      const ix = Math.floor(bodies.x[seedIndex] / radius)
      const iy = Math.floor(bodies.y[seedIndex] / radius)
      const near: { j: number; d: number }[] = wrapped === null || period === null ? [] : freeNear(region, wrapped, seedIndex, radius, used, period.size)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of bins.get(nodeKey(ix + dx, iy + dy)) ?? []) {
            if (j === seedIndex || used.has(bodies.id[j])) {
              continue
            }
            const d = Math.hypot(bodies.x[j] - bodies.x[seedIndex], bodies.y[j] - bodies.y[seedIndex])
            if (d < radius) {
              near.push({ j, d })
            }
          }
        }
      }
      near.sort((p, q) => p.d - q.d || bodies.id[p.j] - bodies.id[q.j])
      for (const { j } of near) {
        if (mass >= target) {
          break
        }
        members.push(j)
        mass += bodies.mass[j]
      }
    }
    let total = 0
    let mx = 0
    let my = 0
    let px = 0
    let py = 0
    const ids: number[] = []
    for (const m of members) {
      const w = bodies.mass[m]
      total += w
      mx += w * bodies.x[m]
      my += w * bodies.y[m]
      px += w * bodies.vx[m]
      py += w * bodies.vy[m]
      ids.push(bodies.id[m])
      used.add(bodies.id[m])
    }
    assemblies.push({ ids, x: mx / total, y: my / total, vx: px / total, vy: py / total, mass: total })
  }
  return assemblies
}

export function applyAssemblies(region: Region, assemblies: Assembly[], path: BirthPath): void {
  const { bodies } = region
  for (const assembly of assemblies) {
    const metal = assembly.ids.reduce((sum, id) => sum + bodies.metal[bodies.indexOf(id)], 0)
    for (const id of assembly.ids) {
      region.removeBody(bodies.indexOf(id))
    }
    const id = region.addBody({
      kind: Kind.Star,
      x: assembly.x,
      y: assembly.y,
      vx: assembly.vx,
      vy: assembly.vy,
      mass: assembly.mass,
    })
    bodies.seed[bodies.indexOf(id)] = hash32(region.seed, id)
    bodies.metal[bodies.indexOf(id)] = metal
    setFuel(region, id, 0)
    noteAssembledStar(region, assembly.ids.length, assembly.mass)
    noteBirth(region, path, assembly.mass, assembly.x, assembly.y)
    region.events.emit('starBorn', { id, x: assembly.x, y: assembly.y, mass: assembly.mass, z: birthZ(region, bodies.indexOf(id)) })
  }
}
