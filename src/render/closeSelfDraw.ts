import type { CloudLayer } from './cloudLayer'
import { drawDiscHalf } from './closeDisc'
import { HOLE_SHADOW_PX } from './closeSelfSize'
import type { SelfRigs } from './closeSelfRigs'
import type { SelfFocus, SelfScene } from './closeSelfTypes'
import { BEAM_REACH_FRACTION, drawNeutronClose, whiteDwarfLook } from './closeRemnant'
import { starSurfaceLook } from './closeStarLook'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { circle, fillCircle } from './raster'

const WD_GLOW = 0.9
const HOLE_FULL_FROM_PX = HOLE_SHADOW_PX - 1

/* Before the starfield is drawn: a hole must know where it is so the stars can be bent around it. */
export function prepareSelf(s: SelfScene): void {
  if (s.focus.kind === 'hole' && s.r >= HOLE_FULL_FROM_PX) {
    s.rigs.hole.view({ cx: s.cx, cy: s.cy, shadowPx: HOLE_SHADOW_PX })
  }
}

/* Entering the close-up: build what is costly once, ahead of the glide, so no frame of it pays for the table or the surface map. */
export function warmSelf(rigs: SelfRigs, focus: SelfFocus): void {
  if (focus.kind === 'hole') {
    rigs.hole.view({ cx: 0, cy: 0, shadowPx: HOLE_SHADOW_PX })
  } else if (focus.kind === 'star') {
    rigs.star.prepare(starSurfaceLook({ id: focus.id, mass: focus.mass, giant: focus.giant, omega: focus.omega }))
  } else if (focus.kind === 'whiteDwarf') {
    rigs.star.prepare(whiteDwarfLook(focus.id, focus.age))
  }
}

export function holeBends(s: SelfScene | undefined): s is SelfScene {
  return s !== undefined && s.focus.kind === 'hole' && s.r >= HOLE_FULL_FROM_PX
}

function drawStarSelf(fb: Framebuffer, s: SelfScene): void {
  const { focus, rigs } = s
  rigs.advance(s.realTime, focus.omega, focus.periodS, false, false, false)
  const look = starSurfaceLook({ id: focus.id, mass: focus.mass, giant: focus.giant, omega: focus.omega })
  const disc = s.r >= 4 ? focus.disc : null
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, false, s.realTime)
  }
  rigs.star.draw(fb, s.cx, s.cy, s.r, look, rigs.phase + s.viewLon)
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, true, s.realTime)
  }
}

function drawHoleSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null): void {
  const { focus, rigs } = s
  rigs.advance(s.realTime, 0, Infinity, false, focus.jet, focus.wind)
  if (s.r < HOLE_FULL_FROM_PX) {
    fillCircle(fb, s.cx, s.cy, s.r, C.void)
    circle(fb, s.cx, s.cy, s.r + 1, C.maroon)
    return
  }
  rigs.hole.draw(fb, haze, { cx: s.cx, cy: s.cy, shadowPx: HOLE_SHADOW_PX, lambda: focus.lambda, time: s.realTime, axis: focus.axis, jet: rigs.jet, wind: rigs.wind })
}

export function drawSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null): void {
  switch (s.focus.kind) {
    case 'star':
      drawStarSelf(fb, s)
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
