import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { drawBeams, drawFan } from './neutronBeams'
import { drawFieldLoops, drawFieldWings } from './neutronField'
import { nsFrameOf, SMALL_PX } from './neutronFrame'
import { drawNeutronBall } from './neutronBall'
import { drawEmberRing, drawNebula } from './neutronWind'
import { NS_REACH } from './remnant.constants'
import { neutronBoundPx, neutronReachPx } from './remnantLook'
import type { NeutronShown } from './remnantBook'
import { TAU } from './remnantPaint'

/* One neutron star renderer for the map, the close-up and the card: a turning ball in space with its magnetic poles, and round it whatever its age, spin and past give it, each part at its own strength (remnantLook), the half behind the star first. R is the ball's radius in px; at a pixel on the map the light round it keeps a readable length. */

const AXIS_SALT = 0x6e73
const PHASE_SALT = 0x6e74
const AXIS_SPREAD = 1.5

/* Which way its spin axis leans on the screen, and where its turn starts: from its id, since the sim keeps neither. */
export function neutronAxis(id: number): number {
  return -Math.PI / 2 + (hash32(id, AXIS_SALT) / 4294967296 - 0.5) * AXIS_SPREAD
}

export function neutronPhase(id: number): number {
  return (hash32(id, PHASE_SALT) / 4294967296) * TAU
}

export function drawNeutronStar(fb: Framebuffer, cx: number, cy: number, R: number, axis: number, p: NeutronShown, time: number): void {
  const bound = neutronBoundPx(R, p)
  if (cx < -bound || cy < -bound || cx > fb.width + bound || cy > fb.height + bound) {
    return
  }
  const f = nsFrameOf(cx, cy, R, axis, p.phase, time, p.wings)
  for (const near of [false, true]) {
    if (near && R >= SMALL_PX) {
      drawNeutronBall(fb, f, p)
    }
    if (p.nebula > 0) {
      drawNebula(fb, f, neutronReachPx(R, NS_REACH.nebula), p.nebula, near)
    }
    if (p.ring > 0) {
      drawEmberRing(fb, f, p.ring, near)
    }
    if (p.loops > 0) {
      drawFieldLoops(fb, f, p.loops, near)
    }
    if (p.wings > 0) {
      drawFieldWings(fb, f, p.wings, near)
    }
    if (p.fan > 0) {
      drawFan(fb, f, neutronReachPx(R, NS_REACH.fan), p.fan, near)
    }
    if (p.beam > 0) {
      drawBeams(fb, f, neutronReachPx(R, NS_REACH.beam), p.beam, near)
    }
  }
  if (R < SMALL_PX) {
    drawNeutronBall(fb, f, p)
  }
}
