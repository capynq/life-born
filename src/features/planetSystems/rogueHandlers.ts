import { ROGUE } from '../../config'
import type { InteractionHandler } from '../../engine/interactions'
import type { Region } from '../../engine/region'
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

export function guardRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    if (isRogue(region.bodies, victim) && inOwnWindow(region, keep, victim)) {
      return
    }
    inner(region, keep, victim)
  }
}

export function captureRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    const { bodies } = region
    if (isRogue(bodies, victim)) {
      if (inOwnWindow(region, keep, victim)) {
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
