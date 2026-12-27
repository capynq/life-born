import type { Input } from '../../src/story/flight/input'
import { seenAt } from '../../src/story/hands/bench'
import type { Here } from '../../src/story/land/here'

/* The mouse was moved in a test's own hand: it leads, or no more. */
export const leads = (input: object, on = true): void => void Object.assign(input, { keys: Reflect.get(input, 'keys') ?? new Set<string>(), pointing: { on, shows: on ? 1 : 0, aimed: () => undefined, ends: () => undefined } })

/* It lies on a place of the ground's picture, `up` cells over the foot of what stands there. */
export function pointAt(input: Input, here: Here, at: { col: number; row: number }, up = 0, on = true): void {
  const { cx, cy, sx, sy } = here.view
  Object.assign(input, { mx: at.col - cx + sx, my: seenAt(here, at) - up - cy + sy })
  leads(input, on)
}
