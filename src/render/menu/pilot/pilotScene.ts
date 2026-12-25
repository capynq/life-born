import type { Framebuffer } from '../../framebuffer'
import type { ScenePose } from '../menuTypes'
import { DeepSky } from './deepSky'
import { drawMenuShip, type MenuShipPose } from './menuShip'
import { Passing } from './passing'
import { HOLE_AT, SHIP_AT, SHIP_BURN, SHIP_HEADING, SHIP_SWAY } from './pilotScene.constants'

const TAU = Math.PI * 2

/* The middle of the hole in a card. */
export const holeAt = (p: Pick<ScenePose, 'cx' | 'cy' | 'w' | 'h'>): { x: number; y: number } => ({ x: Math.round(p.cx + p.w * HOLE_AT.x), y: Math.round(p.cy + p.h * HOLE_AT.y) })

/* Where she floats in a card, lit from the hole. */
export function shipIn(p: ScenePose, light: { x: number; y: number }): MenuShipPose {
  const phase = (p.time / SHIP_SWAY.periodS) * TAU
  const x = p.cx + p.w * SHIP_AT.x + Math.sin(phase) * SHIP_SWAY.x + p.wake * SHIP_SWAY.ahead
  const y = p.cy + p.h * SHIP_AT.y + Math.sin(phase * 1.6 + 1) * SHIP_SWAY.y - p.wake * SHIP_SWAY.ahead * 0.3
  return {
    x,
    y,
    heading: SHIP_HEADING + Math.sin(phase * 1.6 + 2.4) * SHIP_SWAY.turn,
    length: Math.max(SHIP_AT.shortest, Math.min(SHIP_AT.longest, p.h * SHIP_AT.length)),
    light: Math.atan2(light.y - y, light.x - x),
    burn: SHIP_BURN.rest + (SHIP_BURN.wake - SHIP_BURN.rest) * p.wake,
    time: p.time,
  }
}

/* The Story card: a pilot in a small mended ship, passing under a hole that fills the sky. */
export class PilotScene {
  readonly deep = new DeepSky()
  readonly passing = new Passing()

  /* The hole and the gas of a card so large. */
  fit(p: Pick<ScenePose, 'w' | 'h'>): void {
    this.deep.fit(p.w, p.h, Math.round(p.h * HOLE_AT.shadow))
  }

  draw(fb: Framebuffer, p: ScenePose): void {
    const { x, y } = holeAt(p)
    this.fit(p)
    this.deep.draw(fb, { gasX: p.cx, gasY: p.cy, x, y, time: p.time, wake: p.wake, gas: 1, size: 1, gather: 0 }, false)
    this.passing.draw(fb, p)
    drawMenuShip(fb, shipIn(p, { x, y }))
  }
}
