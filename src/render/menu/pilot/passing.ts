import { hash32 } from '../../../sim/rng'
import type { Framebuffer } from '../../framebuffer'
import type { ScenePose } from '../menuTypes'
import { MOTES, SHIP_HEADING } from './pilotScene.constants'

const UNIT = 1 / 4294967296

/* Specks that pass by the pilot's ship. */
export class Passing {
  /* How far they have run: summed, so that a change of speed never throws them about. */
  private run = 0
  private last = 0

  /* `left` 0 to 1: how many of them there still are. */
  draw(fb: Framebuffer, p: ScenePose, left = 1): void {
    const dt = Math.max(0, Math.min(0.1, p.time - this.last))
    this.last = p.time
    this.run += dt * (1 + (MOTES.wake - 1) * p.wake)
    const [slow, fast] = MOTES.speed
    const c = Math.cos(SHIP_HEADING)
    const s = Math.sin(SHIP_HEADING)
    for (let k = 0; k < MOTES.count * left; k++) {
      const near = hash32(k, 1) * UNIT
      const speed = slow + (fast - slow) * near * near
      const lane = p.h * (0.08 + 0.46 * (hash32(k, 2) * UNIT))
      const at = (hash32(k, 3) * UNIT * p.w * 1.3 - this.run * speed) % (p.w * 1.3)
      const x = p.cx - p.w * 0.65 + (at < 0 ? at + p.w * 1.3 : at)
      const tail = 1 + Math.round(near * near * (2 + 5 * p.wake))
      const ink = MOTES.inks[Math.floor(near * MOTES.inks.length)]
      for (let t = 0; t < tail; t++) {
        fb.set(x + t * c, p.cy + lane + (x - p.cx) * s * 0.5 + t * s, ink)
      }
    }
  }
}
