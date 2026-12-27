import { Gear } from '../../src/story/gear/gear'
import { KEYS } from '../../src/story/flight/keys.constants'
import type { Ground } from '../../src/story/land/ground/ground'
import type { Will } from '../../src/story/land/will'
import { afootOn, DT } from './storyAfoot'

/* The pilot out on a ground of ours with the line on his belt, and F under a finger. */
export function lineOn(ground: Ground, at: { col: number; row: number }, springs = false) {
  const gear = new Gear()
  gear.wear('line', 'belt2')
  const r = afootOn(ground, at, springs, false, gear)
  const tool = KEYS.tool[0]
  let down = false
  let took = false
  /* Any other key that goes down with the next step. */
  const taps = new Set<string>()
  Object.assign(r.input, { down: (k: string) => (k === tool && down ? 1 : 0), took: (k: string) => (k === tool && took) || taps.delete(k) })
  /* `f`: whether the key is held now. */
  const step = (will: Partial<Will> = {}, f = false): boolean => {
    took = f && !down
    down = f
    return r.step(will)
  }
  const run = (s: number, will: Partial<Will> = {}, f = false, each: () => boolean | void = () => undefined): void => {
    for (let k = 0; k < s / DT && each() !== true; k++) {
      step(will, f)
    }
  }
  return { ...r, gear, line: r.works.line, taps, step, run }
}
