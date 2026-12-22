import type { CloudLayer } from './cloudLayer'
import { drawDiscHalf } from './closeDisc'
import type { HoleLook } from './closeHole'
import type { SelfRigs } from './closeSelfRigs'
import { STAR_BASE_PX } from './closeSelfSize'
import type { SelfFocus, SelfScene, SelfTwin } from './closeSelfTypes'
import { whiteDwarfLook } from './closeRemnant'
import { starSurfaceLook, type StarSurfaceLook } from './closeStarLook'
import { COMPANION_SALT, drawPairStream } from './pairs'
import { aimPlates, drawFarPlates, drawNearPlates, type PlateLook } from './plateShell'
import { PLATE_TURN } from './plates.constants'
import { neutronAxis, neutronPhase, drawNeutronStar } from './neutronStar'
import { remnantBook } from './remnantBook'
import { drawStar, motionTime } from './stars'
import { swarmTone } from './swarmSize'
import { CLOSE_GLOW, CLOSE_GLOW_CUT, CORE_SHARE } from './swarmSize.constants'
import type { Framebuffer } from './framebuffer'

const WD_GLOW = 0.9
/* The lines of a companion's surface baked each frame, so that it never holds one up; it is a plain disc for the frames that takes. */
const TWIN_ROWS = 16

/* The lens bends the starfield from this shadow radius. */
export const BEND_FROM_PX = 8

function holeLookOf(s: SelfScene): HoleLook {
  const shown = remnantBook.hole(s.focus.id, s.focus, s.realTime)
  return { cx: s.cx, cy: s.cy, shadowPx: s.r, time: motionTime(s.realTime), ...shown }
}

/* After the starfield: the sky a quiet hole bends round itself, under everything else. */
export function drawSelfSky(fb: Framebuffer, s: SelfScene): void {
  if (s.focus.kind === 'hole') {
    s.rigs.hole.sky(fb, holeLookOf(s))
  }
}

/* Before the starfield is drawn: a hole must know where it is so the stars can be bent around it. */
export function prepareSelf(s: SelfScene): void {
  if (s.focus.kind === 'hole' && s.r >= BEND_FROM_PX) {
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
  return s !== undefined && s.focus.kind === 'hole' && s.r >= BEND_FROM_PX
}

function drawTwin(fb: Framebuffer, s: SelfScene, twin: SelfTwin, glow: number): void {
  const id = s.focus.id ^ COMPANION_SALT
  const look = starSurfaceLook({ id, mass: twin.mass, giant: false, omega: s.focus.omega })
  if (s.rigs.twin.bake(look, TWIN_ROWS)) {
    s.rigs.twin.draw(fb, twin.bx, twin.by, twin.r, look, s.rigs.phase + s.viewLon, glow)
  } else {
    drawStar(fb, twin.bx, twin.by, STAR_BASE_PX, twin.mass, s.realTime, id, 1, twin.mass, twin.r / STAR_BASE_PX, 1, 0, glow)
  }
}

/* The star or white dwarf itself, with its companion when both stand inside one swarm, at `glow` of its light. */
function drawSuns(fb: Framebuffer, s: SelfScene, look: StarSurfaceLook, glow: number | undefined): void {
  const { rigs, twin } = s
  if (twin?.accreting === true) {
    drawPairStream(fb, twin, 1)
  }
  rigs.star.draw(fb, twin?.ax ?? s.cx, twin?.ay ?? s.cy, s.r, look, rigs.phase + s.viewLon, glow)
  if (twin !== undefined) {
    drawTwin(fb, s, twin, glow ?? CLOSE_GLOW)
  }
}

/* A star or white dwarf close up; a swarmed one between the far wall of its plates and the near ones, which turn with the view as it does. */
function drawPlated(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null, look: StarSurfaceLook, glow?: number): void {
  if (swarm === null) {
    drawSuns(fb, s, look, glow)
    return
  }
  const { focus, twin } = s
  const tone = swarmTone(focus.kind === 'whiteDwarf', focus.giant, focus.mass)
  aimPlates({ ...swarm, tone, spin: swarm.spin + s.viewLon / PLATE_TURN }, s.plates ?? s.r / CORE_SHARE, s.r, 1, twin === undefined ? null : { ax: twin.ax - s.cx, ay: twin.ay - s.cy, bx: twin.bx - s.cx, by: twin.by - s.cy, r: twin.r })
  drawFarPlates(fb, s.cx, s.cy)
  drawSuns(fb, s, look, (glow ?? CLOSE_GLOW) * (1 - CLOSE_GLOW_CUT * Math.min(1, swarm.swarm)))
  drawNearPlates(fb, s.cx, s.cy)
}

function drawStarSelf(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null): void {
  const { focus, rigs } = s
  rigs.advance(s.realTime, focus.omega, focus.periodS)
  const look = starSurfaceLook({ id: focus.id, mass: focus.mass, giant: focus.giant, omega: focus.omega })
  const disc = s.r >= 4 ? focus.disc : null
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, false, s.realTime)
  }
  drawPlated(fb, s, swarm, look)
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, true, s.realTime)
  }
}

function drawNeutronSelf(fb: Framebuffer, s: SelfScene): void {
  const { focus } = s
  const facts = { mass: focus.mass, age: focus.age, progenitor: focus.progenitor ?? 0, pulsar: focus.pulsar, beam: focus.beam, periodS: focus.periodS, sense: focus.omega < 0 ? -1 : 1 }
  drawNeutronStar(fb, s.cx, s.cy, s.r, neutronAxis(focus.id), remnantBook.neutron(focus.id, facts, s.realTime, neutronPhase(focus.id)), motionTime(s.realTime))
}

export function drawSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null, swarm: PlateLook | null = null): void {
  switch (s.focus.kind) {
    case 'star':
      drawStarSelf(fb, s, swarm)
      return
    case 'whiteDwarf':
      s.rigs.advance(s.realTime, s.focus.omega, s.focus.periodS)
      drawPlated(fb, s, swarm, whiteDwarfLook(s.focus.id, s.focus.age), WD_GLOW)
      return
    case 'neutron':
      drawNeutronSelf(fb, s)
      return
    case 'hole':
      s.rigs.hole.draw(fb, haze, holeLookOf(s))
      return
    default:
  }
}
