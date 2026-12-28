import { BOOTS } from '../weight/weight.constants'
import type { Body } from './body'
import type { Solid } from './solid'
import { RUNGS } from './walk.constants'

/* Up a shaft in which he weighs nothing his hands slow him on its rungs, under the rim, and bring him to the side he is nearer to: there they take hold of it. True while they do. */
export function byRungs(on: Solid, b: Body, push: number, dt: number): boolean {
  const { shaft } = on.plan
  if (shaft === undefined || b.bare !== true || b.vy >= 0 || !on.inShaft(b.x, b.y) || b.y - shaft.y0 > RUNGS.from) {
    return false
  }
  const side = push || Math.sign(b.x - (shaft.x0 + shaft.x1) / 2) || 1
  const soft = 1 - Math.exp(-dt * RUNGS.slows)
  b.vy += (Math.max(b.vy, -RUNGS.up) - b.vy) * soft
  /* By the wall before his hands reach the rim he goes on up along it. */
  const waits = !on.free(b.x + side, b.y) && b.y - shaft.y0 > RUNGS.reach
  b.vx = waits ? 0 : b.vx + (side * RUNGS.aside - b.vx) * soft
  return true
}

/* The way to a shaft whose rim he stands by, on the hull: -1 or 1, or 0 where there is none. */
export function rimSide(on: Solid, { x, y }: { x: number; y: number }, near: number): number {
  const { shaft } = on.plan
  if (shaft === undefined || Math.abs(y - shaft.y0) > BOOTS.floor) {
    return 0
  }
  const by = (shaft.x0 + shaft.x1) / 2 - x
  return Math.abs(by) < (shaft.x1 - shaft.x0) / 2 + near ? Math.sign(by) || 1 : 0
}
