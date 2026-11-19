import { Kind } from '../sim/bodies'
import { HOLE_STATE } from '../features/smbh'
import { nearImage } from '../render/period'

export interface HoleSource {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  mass: ArrayLike<number>
  holeState: ArrayLike<number>
  period?: number
}

export interface HoleGalaxy {
  members: ReadonlySet<number>
  cx: number
  cy: number
  radius: number
}

export type FullRule = 'vent' | 'decline'

export interface CentralHoleFacts {
  mass: number
  stellarMass: number
  full: false | FullRule
}

interface Candidate {
  id: number
  mass: number
  state: number
  distance: number
}

export function isCentralState(state: number): boolean {
  return state === HOLE_STATE.belowTarget || state === HOLE_STATE.atCap
}

function prefers(a: Candidate, b: Candidate | undefined): boolean {
  return b === undefined || a.mass > b.mass || (a.mass === b.mass && a.id < b.id)
}

function nearer(a: Candidate, b: Candidate | undefined): boolean {
  return b === undefined || a.distance < b.distance || (a.distance === b.distance && a.id < b.id)
}

export function centralHoleFacts(source: HoleSource, galaxy: HoleGalaxy, stellarMass: number, rule: FullRule): CentralHoleFacts | undefined {
  if (!(stellarMass > 0)) {
    return undefined
  }
  let member: Candidate | undefined
  let near: Candidate | undefined
  const period = source.period ?? 0
  for (let i = 0; i < source.count; i++) {
    const state = source.holeState[i]
    if (source.kind[i] !== Kind.BlackHole || !isCentralState(state)) {
      continue
    }
    const candidate: Candidate = {
      id: source.id[i],
      mass: source.mass[i],
      state,
      distance: Math.hypot(nearImage(source.x[i], galaxy.cx, period) - galaxy.cx, nearImage(source.y[i], galaxy.cy, period) - galaxy.cy),
    }
    if (galaxy.members.has(candidate.id)) {
      if (prefers(candidate, member)) {
        member = candidate
      }
    } else if (candidate.distance <= galaxy.radius && nearer(candidate, near)) {
      near = candidate
    }
  }
  const hole = member ?? near
  return hole === undefined ? undefined : { mass: hole.mass, stellarMass, full: hole.state === HOLE_STATE.atCap ? rule : false }
}
