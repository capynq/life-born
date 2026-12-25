import { expect } from 'bun:test'
import type { BeltPost } from '../../src/story/belt/beltPost'
import type { Great } from '../../src/story/belt/family'
import { free, inside, stayOf } from './postRig'
import { keptAt, storyRig, type Rig } from './storyRig'

const BELT = { kind: 'asteroid', x0: 0.55, x1: 0.9, count: 300 } as const

export const beltOf = (r: Rig): BeltPost => (stayOf(r).landings as unknown as { ports: { belt: BeltPost | null } }).ports.belt as BeltPost

/* She is at a star that has a belt between its worlds. */
export function atBelt(calm = false): { r: Rig; belt: BeltPost } {
  const r = storyRig(calm)
  r.journey.first = { facts: (is) => ({ ...is, spec: { ...is.spec, belts: [BELT] } }), put: () => undefined }
  expect(inside(r.journey).resume(keptAt(r, {}), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  return { r, belt: beltOf(r) }
}

/* She stands `off` steps from the side of a rock, on the side away from the star, and goes toward it at `pace` beside its own. */
export function by(r: Rig, g: Great, off: number, pace = 0): void {
  const d = Math.hypot(g.x, g.y)
  const [c, n] = [g.x / d, g.y / d]
  const far = g.line.reach(Math.atan2(n, c) - g.turn) / 11.5 + 3.2 + off
  Object.assign(stayOf(r).scene.flight.ship, { x: g.x + c * far, y: g.y + n * far, vx: g.vx - c * pace, vy: g.vy - n * pace })
}

/* She hangs on one that carries ore. */
export function hung(calm = false): { r: Rig; belt: BeltPost } {
  const { r, belt } = atBelt(calm)
  const g = belt.mooring.family.find((k) => k.lodes.length > 0) as Great
  by(r, g, 4)
  expect(r.until(() => belt.mooring.state === 'held' && belt.rock !== null, 500)).toBe(true)
  return { r, belt }
}
