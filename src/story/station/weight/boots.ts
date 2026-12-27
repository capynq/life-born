import { clamp, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Walker } from '../walk/walker'
import { JETS, LIGHT_STEP, SOLES } from './seen.constants'

const weightOf = ({ on, middle: { x, y } }: Walker): ReturnType<Walker['on']['weightAt']> => on.weightAt(x, y)

/* So high he comes off the floor just now where he weighs a little. */
export function lightStep(w: Walker): number {
  const { mode, vx } = w.body
  return mode === 'stand' && Math.abs(vx) > 8 && weightOf(w) === 'little' ? Math.abs(Math.sin(w.gait * TAU)) * LIGHT_STEP : 0
}

/* One sees what holds him where he weighs nothing: his soles glow on the hull, and flare at each step. */
export function paintSoles(s: Screen, w: Walker, X: number, Y: number): void {
  const { mode, vx, x, y } = w.body
  if (mode !== 'stand' || weightOf(w) !== 'none') {
    return
  }
  const { c, rests, step, lands, dies, r, half } = SOLES
  const clicks = Math.abs(vx) > 3 ? step * Math.exp(-((w.gait * 2) % 1) * dies) : 0
  const a = rests + clicks + lands * clamp(w.crouch)
  const [cx, cy] = [X + Math.floor(x), Y + Math.floor(y)]
  for (let i = -half; i <= half; i++) {
    s.ink(cx + i, cy, c, a * (Math.abs(i) < 2 ? 0.35 : 0.8))
  }
  s.glow(cx, cy, r + clicks * 6, c, a * 0.7, 4)
}

/* What his jets blow the other way. */
export function paintJets(s: Screen, w: Walker, X: number, Y: number): void {
  const { x: jx, y: jy } = w.float.jets
  if (w.body.bare !== true || (jx === 0 && jy === 0)) {
    return
  }
  const { x, y } = w.middle
  const d = Math.hypot(jx, jy)
  for (let k = 0; k < JETS.long; k++) {
    const out = (JETS.from + k) / d
    s.ink(X + Math.floor(x - jx * out), Y + Math.floor(y - jy * out), JETS.c, 0.9 * (1 - k / JETS.long))
  }
}
