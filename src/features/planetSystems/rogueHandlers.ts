import { ROGUE } from '../../config'
import type { InteractionHandler } from '../../engine/interactions'
import type { Region } from '../../engine/region'
import { systemOfStar } from '../../systems/seed'
import { isRogue, recordOf } from './record'

export function passRogues(inner: InteractionHandler): InteractionHandler {
  return (region, i, j) => {
    const { bodies } = region
    if (isRogue(bodies, i) || isRogue(bodies, j)) {
      return
    }
    inner(region, i, j)
  }
}

function inOwnWindow(region: Region, keep: number, victim: number): boolean {
  const { bodies } = region
  const record = recordOf(region, bodies.id[victim])
  const keepId = bodies.id[keep]
  return bodies.age[victim] < ROGUE.selfCaptureWindow && record !== undefined && (record.sysId === keepId || record.guard === keepId)
}

/* A giant thrown off a wide orbit is fast and far out: for its first seconds nothing catches it. */
function sheltered(region: Region, victim: number): boolean {
  const { bodies } = region
  if (bodies.age[victim] >= ROGUE.wideShelter) {
    return false
  }
  const record = recordOf(region, bodies.id[victim])
  return record !== undefined && systemOfStar(region.seed, record.sysId).planets[record.rogueIdx]?.wide === true
}

export function guardRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    if (isRogue(region.bodies, victim) && (inOwnWindow(region, keep, victim) || sheltered(region, victim))) {
      return
    }
    inner(region, keep, victim)
  }
}

export function captureRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    const { bodies } = region
    if (isRogue(bodies, victim)) {
      if (inOwnWindow(region, keep, victim) || sheltered(region, victim)) {
        return
      }
      const dist = Math.hypot(bodies.x[victim] - bodies.x[keep], bodies.y[victim] - bodies.y[keep])
      if (dist > ROGUE.hostCapture * bodies.radius[keep]) {
        return
      }
    }
    inner(region, keep, victim)
  }
}
