import { COSMOS, DISCS } from '../config'
import type { CosmicFrame, Region } from '../engine/region'
import { AutoGravity } from '../sim/autoGravity'
import { BarnesHutGravity, type PeriodicBox } from '../sim/barnesHut'
import { Kind } from '../sim/bodies'
import type { Period } from '../sim/period'
import { cosmicHubble, cosmicScale, fateEndOf, fateHubble, fateScale, type Fate } from './fate'

export const COSMOS_ID = 'cosmos'

interface CosmosState {
  cx: number
  cy: number
  lastSeam: number
  seamMoves: number
  box: Period
}

export const TWO_PI = 2 * Math.PI

export function cosmosState(region: Region): CosmosState {
  return region.state<CosmosState>(COSMOS_ID, () => ({
    cx: 0,
    cy: 0,
    lastSeam: 0,
    seamMoves: 0,
    box: { size: COSMOS.size, lowX: -0.5 * COSMOS.size, lowY: -0.5 * COSMOS.size },
  }))
}

function boxOf(region: Region): PeriodicBox {
  const solver = region.solver
  if (solver instanceof AutoGravity || solver instanceof BarnesHutGravity) {
    return solver.periodic
  }
  throw new Error('the expanding box needs a Barnes-Hut solver')
}

export function boxSoftening(softening: number): Float64Array {
  const table = new Float64Array(256).fill(softening * softening)
  const heavy = Math.max(softening, DISCS.softening)
  for (const kind of [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]) {
    table[kind] = heavy * heavy
  }
  return table
}

export function wrapInto(v: number, centre: number, size: number): number {
  return v - size * Math.floor((v - centre) / size + 0.5)
}

/* The box's frame for one fate. Lambda keeps the module functions themselves; a crunch or a rip halts the region once its end has fired. */
export function frameFor(fate: Fate): CosmicFrame {
  const scale = fate === 'lambda' ? cosmicScale : (t: number): number => fateScale(fate, t)
  const hubble = fate === 'lambda' ? cosmicHubble : (t: number): number => fateHubble(fate, t)
  const frame: CosmicFrame = {
    hubble,
    scale,
    settle(region: Region, t: number): void {
      settleBox(region, scale(t))
    },
    period(region: Region): Period {
      return cosmosState(region).box
    },
  }
  if (fate === 'crunch' || fate === 'rip') {
    frame.halted = (region: Region): boolean => fateEndOf(region) !== null
  }
  return frame
}

function settleBox(region: Region, a: number): void {
  const size = COSMOS.size * a
  const st = cosmosState(region)
  const cx = st.cx * a
  const cy = st.cy * a
  const lowX = cx - 0.5 * size
  const lowY = cy - 0.5 * size
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    const x = bodies.x[i]
    const y = bodies.y[i]
    if (x < lowX || x >= lowX + size) {
      bodies.x[i] = wrapInto(x, cx, size)
    }
    if (y < lowY || y >= lowY + size) {
      bodies.y[i] = wrapInto(y, cy, size)
    }
  }
  st.box.size = size
  st.box.lowX = lowX
  st.box.lowY = lowY
  const box = boxOf(region)
  box.on = true
  box.size = size
  box.cx = cx
  box.cy = cy
}

export function since(now: number, last: number): number {
  return now >= last ? now - last : Infinity
}
