import type { CloudLayer } from './cloudLayer'
import { drawDiscHalf } from './closeDisc'
import type { HoleLook } from './closeHole'
import type { SelfRigs } from './closeSelfRigs'
import { selfTarget, STAR_BASE_PX } from './closeSelfSize'
import type { SelfFocus, SelfScene, SelfTwin } from './closeSelfTypes'
import { drawSun, type Sun } from './closeSun'
import { COMPANION_SALT, drawPairStream } from './pairs'
import { aimPlates, drawFarPlates, drawNearPlates, type PlateLook } from './plateShell'
import { PLATE_TURN } from './plates.constants'
import { neutronAxis, neutronPhase, drawNeutronStar } from './neutronStar'
import { remnantBook } from './remnantBook'
import { motionTime } from './stars'
import { starTime } from './starTime'
import { swarmTone } from './swarmSize'
import { CLOSE_GLOW_CUT, CORE_SHARE } from './swarmSize.constants'
import type { Framebuffer } from './framebuffer'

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

/* Entering the close-up: ask at once for all a hole's tables; a star's surface comes in slices as it is drawn (closeStar.ts). */
export function warmSelf(rigs: SelfRigs, focus: SelfFocus): void {
  if (focus.kind === 'hole') {
    rigs.hole.ladder.wantAll()
  }
}

export function holeBends(s: SelfScene | undefined): s is SelfScene {
  return s !== undefined && s.focus.kind === 'hole' && s.r >= BEND_FROM_PX
}

function ownSun(s: SelfScene): Sun {
  const { focus, twin } = s
  return { ...focus, dwarf: focus.kind === 'whiteDwarf', x: twin?.ax ?? s.cx, y: twin?.ay ?? s.cy, r: s.r, base: selfTarget(focus).basePx }
}

function twinSun(s: SelfScene, twin: SelfTwin): Sun {
  const dead = s.focus.kind === 'whiteDwarf'
  return { id: s.focus.id ^ COMPANION_SALT, mass: twin.mass, age: dead ? Infinity : s.focus.age, giant: dead && s.focus.giant, dwarf: false, omega: s.focus.omega, x: twin.bx, y: twin.by, r: twin.r, base: STAR_BASE_PX }
}

/* The star or white dwarf itself, with its companion when both stand inside one swarm, at `glow` of its light. */
function drawSuns(fb: Framebuffer, s: SelfScene, glow: number): void {
  const { rigs, twin } = s
  if (twin?.accreting === true) {
    drawPairStream(fb, twin, 1)
  }
  const phase = rigs.phase + s.viewLon
  drawSun(fb, rigs.star, ownSun(s), phase, s.realTime, glow)
  if (twin !== undefined) {
    drawSun(fb, rigs.twin, twinSun(s, twin), phase, s.realTime, glow)
  }
}

/* A star or white dwarf close up; a swarmed one between the far wall of its plates and the near ones, which turn with the view as it does. */
function drawPlated(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null): void {
  if (swarm === null) {
    drawSuns(fb, s, 1)
    return
  }
  const { focus, twin } = s
  const tone = swarmTone(focus.kind === 'whiteDwarf', focus.giant, focus.mass)
  aimPlates({ ...swarm, tone, spin: swarm.spin + s.viewLon / PLATE_TURN }, s.plates ?? s.r / CORE_SHARE, s.r, 1, twin === undefined ? null : { ax: twin.ax - s.cx, ay: twin.ay - s.cy, bx: twin.bx - s.cx, by: twin.by - s.cy, r: twin.r })
  drawFarPlates(fb, s.cx, s.cy)
  drawSuns(fb, s, 1 - CLOSE_GLOW_CUT * Math.min(1, swarm.swarm))
  drawNearPlates(fb, s.cx, s.cy)
}

function drawStarSelf(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null): void {
  const { focus, rigs } = s
  rigs.advance(s.realTime, focus.omega, focus.periodS)
  const disc = s.r >= 4 ? focus.disc : null
  const time = starTime(s.realTime)
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, false, time)
  }
  drawPlated(fb, s, swarm)
  if (disc !== null) {
    drawDiscHalf(fb, s.cx, s.cy, s.r, disc, true, time)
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
      drawPlated(fb, s, swarm)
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
