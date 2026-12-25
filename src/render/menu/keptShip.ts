import type { Framebuffer } from '../framebuffer'
import { KEPT_SHIP } from './keptScene.constants'
import type { KeptPose } from './keptScene'
import type { ScenePose } from './menuTypes'
import { drawMenuShip } from './pilot/menuShip'

/* The sign of a Story on its Continue card: her ship over her own universe. She comes to the middle as the card opens. */
export function drawKeptShip(fb: Framebuffer, p: ScenePose, { aside, back }: KeptPose): void {
  const length = Math.max(KEPT_SHIP.shortest, Math.min(KEPT_SHIP.longest, p.h * KEPT_SHIP.share))
  const sway = Math.sin((p.time / KEPT_SHIP.swayS) * Math.PI * 2) * KEPT_SHIP.sway * (1 - back)
  drawMenuShip(fb, {
    x: p.cx + (aside + KEPT_SHIP.right * (1 - back)) * p.w,
    y: p.cy + sway * p.h,
    heading: KEPT_SHIP.heading,
    length,
    light: KEPT_SHIP.light,
    burn: KEPT_SHIP.rest + (KEPT_SHIP.wake - KEPT_SHIP.rest) * p.wake,
    time: p.time,
  })
}
