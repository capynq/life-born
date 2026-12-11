import type { CloudLayer } from './cloudLayer'
import { drawDiscHalf } from './closeDisc'
import { bandShare } from './closeHole'
import type { SelfRigs } from './closeSelfRigs'
import type { SelfFocus, SelfScene } from './closeSelfTypes'
import { BEAM_REACH_FRACTION, drawNeutronClose, whiteDwarfLook } from './closeRemnant'
import { starSurfaceLook } from './closeStarLook'
import { drawDarkSphere, drawTransits, drawVeil, isDarkSphere, swarmSurface, type DiscSwarm } from './swarmDisc'
import type { Framebuffer } from './framebuffer'

const WD_GLOW = 0.9

/* The bent background stars appear with the hole's size: the lens bends the starfield from BEND_BAND[0] and the decorative star layer around it thickens to full by BEND_BAND[1]. */
export const BEND_BAND: readonly [number, number] = [8, 16]

export function holeStarShare(s: SelfScene): number {
  return bandShare(s.r, BEND_BAND)
}

/* Before the starfield is drawn: a hole must know where it is so the stars can be bent around it. */
export function prepareSelf(s: SelfScene): void {
  if (s.focus.kind === 'hole' && s.r >= BEND_BAND[0]) {
    s.rigs.hole.view({ cx: s.cx, cy: s.cy, shadowPx: s.r })
  }
}

/* Entering the close-up: build what is costly once, ahead of the glide, so no frame of it pays for the table or the surface map. */
export function warmSelf(rigs: SelfRigs, focus: SelfFocus): void {
  if (focus.kind === 'hole') {
    rigs.hole.ladder.wantAll()
  } else if (focus.kind === 'star') {
    rigs.star.prepare(starSurfaceLook({ id: focus.id, mass: focus.mass, giant: focus.giant, omega: focus.omega }))
  } else if (focus.kind === 'whiteDwarf') {
    rigs.star.prepare(whiteDwarfLook(focus.id, focus.age))
  }
}

export function holeBends(s: SelfScene | undefined): s is SelfScene {
  return s !== undefined && s.focus.kind === 'hole' && s.r >= BEND_BAND[0]
}

function drawStarSelf(fb: Framebuffer, s: SelfScene, swarm: DiscSwarm | null): void {
  const { focus, rigs } = s
  rigs.advance(s.realTime, focus.omega, focus.periodS, false, false, false)
  const look = swarmSurface(starSurfaceLook({ id: focus.id, mass: focus.mass, giant: focus.giant, omega: focus.omega }), swarm?.swarm ?? 0)
  const disc = s.r >= 4 ? focus.disc : null
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, false, s.realTime)
  }
  if (swarm !== null && isDarkSphere(swarm.swarm)) {
    drawDarkSphere(fb, s.cx, s.cy, s.r, swarm)
  } else {
    rigs.star.draw(fb, s.cx, s.cy, s.r, look, rigs.phase + s.viewLon)
    if (swarm !== null) {
      drawVeil(fb, s.cx, s.cy, s.r, swarm)
      drawTransits(fb, s.cx, s.cy, s.r, swarm)
    }
  }
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, true, s.realTime)
  }
}

function drawHoleSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null): void {
  const { focus, rigs } = s
  rigs.settleHole(focus.id, focus.jet)
  rigs.advance(s.realTime, 0, Infinity, false, focus.jet, focus.wind)
  rigs.hole.draw(fb, haze, { cx: s.cx, cy: s.cy, shadowPx: s.r, lambda: focus.lambda, time: s.realTime, axis: focus.axis, jet: rigs.jet, wind: rigs.wind })
}

export function drawSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null, swarm: DiscSwarm | null = null): void {
  switch (s.focus.kind) {
    case 'star':
      drawStarSelf(fb, s, swarm)
      return
    case 'whiteDwarf':
      s.rigs.advance(s.realTime, s.focus.omega, s.focus.periodS, false, false, false)
      s.rigs.star.draw(fb, s.cx, s.cy, s.r, whiteDwarfLook(s.focus.id, s.focus.age), s.rigs.phase + s.viewLon, WD_GLOW)
      return
    case 'neutron':
      s.rigs.advance(s.realTime, s.focus.omega, s.focus.periodS, true, false, false)
      drawNeutronClose(fb, haze, s.cx, s.cy, s.r, { pulsar: s.focus.pulsar, angle: s.rigs.phase, reach: Math.max(fb.width, fb.height) * BEAM_REACH_FRACTION, strength: s.focus.beam })
      return
    case 'hole':
      drawHoleSelf(fb, s, haze)
      return
    default:
  }
}
