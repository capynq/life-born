import type { CloudLayer } from './cloudLayer'
import { drawDiscHalf } from './closeDisc'
import type { HoleLook } from './closeHole'
import type { SelfRigs } from './closeSelfRigs'
import { selfTarget } from './closeSelfSize'
import type { SelfFocus, SelfScene, SelfSuns } from './closeSelfTypes'
import { drawSelfGhosts, ownRig } from './closeGhosts'
import { drawSun } from './closeSun'
import { drawPairSuns } from './closeSuns'
import { aimPlates, drawFarPlates, drawNearPlates, type PlateLook } from './plateShell'
import { PLATE_TURN } from './plates.constants'
import { neutronAxis, neutronPhase, drawNeutronStar } from './neutronStar'
import { remnantBook } from './remnantBook'
import { motionTime } from './stars'
import { starMarks } from './rare/markBook'
import { drawSoot, placeAt } from './rare/starMarks'
import { onScreen } from './starSize'
import { starTime } from './starTime'
import { swarmTone } from './swarmSize'
import { CLOSE_GLOW_CUT, CORE_SHARE } from './swarmSize.constants'
import type { Framebuffer } from './framebuffer'

/* The lens bends the starfield from this shadow radius. */
export const BEND_FROM_PX = 8
const STILL = { omega: 0, periodS: Infinity }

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

/* The star or white dwarf itself, or both stars of a pair, at `glow` of their light. */
function drawSuns(fb: Framebuffer, s: SelfScene, glow: number): void {
  const { focus, rigs, suns } = s
  if (suns !== undefined) {
    drawPairSuns(fb, s, suns, glow)
    return
  }
  const rig = ownRig(s.ghosts)
  if (glow >= 1 && focus.giant) {
    drawSoot(fb, placeAt(s.cx, s.cy, onScreen(s.r, true), focus.id), starMarks.of(focus.id), s.realTime)
  }
  drawSun(fb, rigs.suns[rig], { ...focus, dwarf: focus.kind === 'whiteDwarf', x: s.cx, y: s.cy, r: s.r, base: selfTarget(focus).basePx }, rigs.phaseOf(rig) + s.viewLon, s.realTime, glow)
}

/* Whether what stands round the middle of a pair's worlds holds both its stars, or A alone. */
const holdsBoth = (suns: SelfSuns): boolean => suns.facts.pair.regime === 'close'

/* A star or white dwarf close up; a swarmed one between the far wall of its plates and the near ones, which turn with the view as it does. */
function drawPlated(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null): void {
  if (swarm === null) {
    drawSuns(fb, s, 1)
    return
  }
  const { focus, suns } = s
  const { x, y } = s.heart ?? { x: s.cx, y: s.cy }
  const held = suns?.facts.suns[0]
  const tone = held === undefined ? swarmTone(focus.kind === 'whiteDwarf', focus.giant, focus.mass) : swarmTone(held.dwarf, held.giant, held.mass)
  const core = suns?.r[0] ?? s.r
  const twin = suns !== undefined && holdsBoth(suns) ? { ax: suns.at.ax - x, ay: suns.at.ay - y, bx: suns.at.bx - x, by: suns.at.by - y, r: suns.r[1] } : null
  aimPlates({ ...swarm, tone, spin: swarm.spin + s.viewLon / PLATE_TURN }, s.plates ?? core / CORE_SHARE, core, 1, twin)
  drawFarPlates(fb, x, y)
  drawSuns(fb, s, 1 - CLOSE_GLOW_CUT * Math.min(1, swarm.swarm))
  drawNearPlates(fb, x, y)
}

/* The radius a forming disc is laid round: the star's, A's, or that of both stars of a close pair as they go round. */
function discCorePx(s: SelfScene): number {
  const { suns, heart } = s
  if (suns === undefined || heart === undefined) {
    return s.r
  }
  const { at, r } = suns
  return holdsBoth(suns) ? Math.max(Math.hypot(at.ax - heart.x, at.ay - heart.y) + r[0], Math.hypot(at.bx - heart.x, at.by - heart.y) + r[1]) : r[0]
}

function drawStarSelf(fb: Framebuffer, s: SelfScene, swarm: PlateLook | null): void {
  const core = discCorePx(s)
  const { x, y } = s.heart ?? { x: s.cx, y: s.cy }
  const disc = core >= 4 ? s.focus.disc : null
  const time = starTime(s.realTime)
  s.rigs.advance(s.realTime, s.suns?.facts.suns ?? (ownRig(s.ghosts) === 0 ? [s.focus] : [STILL, s.focus]))
  if (disc !== null) {
    drawDiscHalf(fb, x, y, core, disc, false, time)
  }
  drawPlated(fb, s, swarm)
  if (disc !== null) {
    drawDiscHalf(fb, x, y, core, disc, true, time)
  }
}

function drawNeutronSelf(fb: Framebuffer, s: SelfScene): void {
  const { focus } = s
  const facts = { mass: focus.mass, age: focus.age, progenitor: focus.progenitor ?? 0, pulsar: focus.pulsar, beam: focus.beam, periodS: focus.periodS, sense: focus.omega < 0 ? -1 : 1 }
  drawNeutronStar(fb, s.cx, s.cy, s.r, neutronAxis(focus.id), remnantBook.neutron(focus.id, facts, s.realTime, neutronPhase(focus.id)), motionTime(s.realTime))
}

export function drawSelf(fb: Framebuffer, s: SelfScene, haze: CloudLayer | null, swarm: PlateLook | null = null): void {
  drawSelfGhosts(fb, s)
  switch (s.focus.kind) {
    case 'star':
    case 'whiteDwarf':
      drawStarSelf(fb, s, swarm)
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
