import { emptyPlaces } from '../systems/pairOrbit'
import type { Offset } from '../systems/types'
import { bodyRadiusPx, type CloseFrame } from './closeup'
import type { CloseStar } from './closeStar'
import type { SelfScene, SelfSuns } from './closeSelfTypes'
import { drawSun } from './closeSun'
import type { Framebuffer } from './framebuffer'
import { drawPairEnvelope } from './pairEnvelope'
import { drawPairFlow } from './pairGas'
import { GLOW_PX, GLOW_RADII } from './pairPlace.constants'
import { newPairNow, placeDiscs, type PairNow } from './pairNow'
import { drawPairSoot } from './rare/starMarks'
import { onScreen } from './starSize'
import { starTime } from './starTime'
import { pairDiscsAt, type PairFacts } from './sunFacts'

/* Both stars of a pair in the close-up of either (LB-137): each once, with its own surface, where the map has it. */

const places = emptyPlaces()
const reach = { a: 0, b: 0 }

/* Places the pair for a zoom and gives the way from the middle of its worlds' paths to the star the view is on, in world units. */
export function sunOffsetInto(out: Offset, facts: PairFacts, starId: number, now: PairNow | undefined, zoom: number, time: number): PairNow {
  const held = now ?? newPairNow(starId, facts.pair, time, true)
  placeDiscs(held, zoom, pairDiscsAt(facts), reach, places)
  out.dx = (facts.sun === 0 ? places.ax : places.bx) - places.cx
  out.dy = (facts.sun === 0 ? places.ay : places.by) - places.cy
  return held
}

/* Where both are on screen, right after sunOffsetInto. */
export function sunsOnScreen(facts: PairFacts, now: PairNow, frame: CloseFrame): SelfSuns {
  const { zoom, viewCx, viewCy } = frame
  const [x, y] = facts.sun === 0 ? [places.ax, places.ay] : [places.bx, places.by]
  const across = (v: number): number => viewCx + (v - x) * zoom
  const down = (v: number): number => viewCy + (v - y) * zoom
  return {
    facts,
    at: { ax: across(places.ax), ay: down(places.ay), bx: across(places.bx), by: down(places.by) },
    r: [bodyRadiusPx(facts.suns[0].base, zoom), bodyRadiusPx(facts.suns[1].base, zoom)],
    reach: { ...reach },
    sunk: now.motion.sunk,
  }
}

function drawOne(fb: Framebuffer, s: SelfScene, suns: SelfSuns, k: 0 | 1, rig: CloseStar, glow: number): void {
  const { at, facts } = suns
  const [x, y] = k === 0 ? [at.ax, at.ay] : [at.bx, at.by]
  const r = suns.r[k]
  const out = r * GLOW_RADII + GLOW_PX
  if (k !== facts.sun && (x + out < 0 || y + out < 0 || x - out > fb.width || y - out > fb.height)) {
    return
  }
  /* The far star of a mid or wide pair stands outside the plates round A. */
  const lit = k === 1 && facts.pair.regime !== 'close' ? 1 : glow
  drawSun(fb, rig, { ...facts.suns[k], x, y, r }, s.rigs.phaseOf(k) + s.viewLon, s.realTime, lit)
}

/* As on the map: the one lower on the screen in front, gas falling from B to A between the two, a shared envelope over both. */
export function drawPairSuns(fb: Framebuffer, s: SelfScene, suns: SelfSuns, glow: number): void {
  const { at, facts } = suns
  const time = starTime(s.realTime)
  const fed = facts.pair.stage === 'accreting'
  const first = fed || at.by < at.ay ? 1 : 0
  if (glow >= 1) {
    const [a, b] = facts.suns
    drawPairSoot(fb, at, [a.id, b.id], [onScreen(suns.r[0], a.giant), onScreen(suns.r[1], b.giant)], s.realTime)
  }
  drawOne(fb, s, suns, first, s.rigs.suns[first], glow)
  if (fed) {
    drawPairFlow(fb, at, suns.reach, time)
  }
  const second = first === 0 ? 1 : 0
  drawOne(fb, s, suns, second, s.rigs.suns[second], glow)
  drawPairEnvelope(fb, at, suns.reach, time, suns.sunk)
}
