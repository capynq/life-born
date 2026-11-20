import { STAR_FORMATION } from '../../config'
import type { Region } from '../../engine/region'
import { isSettledDust } from '../accretion'
import { nearestNode, nodeAt } from '../gasGrid'
import { gasNodes, type GasNodes } from '../pressure'
import { applyAssemblies, gatherAssemblies, salpeterMass, type Conversion } from './assembly'

function jeansUnstable(nodes: GasNodes, G: number, cell: number): Uint8Array {
  const { grid, coords, hot, sound } = nodes
  const n = grid.mass.length
  const unstable = new Uint8Array(n)
  const ux = new Float64Array(n)
  const uy = new Float64Array(n)
  for (let s = 0; s < n; s++) {
    ux[s] = grid.px[s] / grid.mass[s]
    uy[s] = grid.py[s] / grid.mass[s]
  }
  for (let s = 0; s < n; s++) {
    if (hot[s] === 1) {
      continue
    }
    const c = sound[s]
    if (!((G * grid.mass[s]) / cell > STAR_FORMATION.jeansFactor * c * c)) {
      continue
    }
    const [ix, iy] = coords[s]
    const right = nodeAt(grid, ix + 1, iy)
    const left = nodeAt(grid, ix - 1, iy)
    const up = nodeAt(grid, ix, iy + 1)
    const down = nodeAt(grid, ix, iy - 1)
    const dudx = ((right === undefined ? ux[s] : ux[right]) - (left === undefined ? ux[s] : ux[left])) / (2 * cell)
    const dvdy = ((up === undefined ? uy[s] : uy[up]) - (down === undefined ? uy[s] : uy[down])) / (2 * cell)
    unstable[s] = dudx + dvdy < 0 ? 1 : 0
  }
  return unstable
}

export function formJeans(region: Region, dt: number): void {
  const { bodies } = region
  const nodes = gasNodes(region)
  const unstable = jeansUnstable(nodes, region.config.G, nodes.grid.cell)
  const probability = 1 - Math.exp(-(STAR_FORMATION.efficiency * dt) / STAR_FORMATION.timescale)
  const conversions: Conversion[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (!isSettledDust(bodies, i)) {
      continue
    }
    const slot = nearestNode(nodes.grid, bodies.x[i], bodies.y[i])
    if (slot === undefined || unstable[slot] === 0) {
      continue
    }
    if (region.rng.next() >= probability) {
      continue
    }
    const target = salpeterMass(region.rng.next(), STAR_FORMATION.imfMinMass, STAR_FORMATION.maxStarMass, STAR_FORMATION.salpeterSlope)
    conversions.push({ id: bodies.id[i], target })
  }
  if (conversions.length === 0) {
    return
  }
  const free = (i: number): boolean => {
    if (!isSettledDust(bodies, i)) {
      return false
    }
    const slot = nearestNode(nodes.grid, bodies.x[i], bodies.y[i])
    return slot === undefined || nodes.hot[slot] === 0
  }
  applyAssemblies(region, gatherAssemblies(region, conversions, free), 'jeans')
}
