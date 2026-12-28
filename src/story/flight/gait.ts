import { clamp, mix, smooth } from '../base/math'
import type { StorySystem, World } from '../system/storySystem'
import { firstPace } from './first/firstWay'
import { GAIT } from './ship.constants'

/* The pace that fits so far from a rim: slow beside it, and the freer the further off. */
const paceOff = (off: number): number => GAIT.near + GAIT.more * Math.max(0, off - GAIT.close)

/* How far she is into a belt, 0 to 1: among the stones one goes with care. */
function amongStones(system: StorySystem, x: number, y: number): number {
  const d = Math.hypot(x, y)
  return system.belts.reduce((most, b) => Math.max(most, 1 - smooth(b.wide * 0.6, b.wide * 1.1, Math.abs(d - b.r))), 0)
}

/* The pace that fits a place, in cells a second. To the world she is sent to she comes gently; what lies on the way she passes a little faster, and the belts she crosses. */
export function paceAt(system: StorySystem, x: number, y: number, to: World | null, led: boolean): number {
  let pace = led ? Infinity : paceOff(Math.hypot(x, y) - system.sunR) * GAIT.sun
  for (const w of system.worlds) {
    pace = Math.min(pace, paceOff(Math.hypot(x - w.x, y - w.y) - w.r) * (led && w !== to ? GAIT.past : 1))
  }
  return led ? pace : Math.min(pace, mix(GAIT.open, GAIT.stones, amongStones(system, x, y)))
}

/* The same as a share of what her engine would come to; `first`: the world she is to come to on her very first way. */
export function gaitAt(system: StorySystem, { x, y, heading }: { x: number; y: number; heading: number }, first: World | null = null): number {
  const pace = clamp(paceAt(system, x, y, null, false), GAIT.near, GAIT.open)
  return (first === null ? pace : Math.min(pace, firstPace(first, x, y, heading))) / GAIT.engine
}
