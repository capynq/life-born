import { emptyPlaces } from '../systems/pairOrbit'
import type { Offset } from '../systems/types'
import { bodyRadiusPx, type CloseFrame } from './closeup'
import type { SelfScene, SelfSuns } from './closeSelfTypes'
import { drawSun, surfaceShare } from './closeSun'
import type { Framebuffer } from './framebuffer'
import { drawPairEnvelope } from './pairEnvelope'
import { drawPairFlow } from './pairGas'
import { firstOf } from './pairDraw'
import { GLOW_PX, GLOW_RADII } from './pairPlace.constants'
import { newPairNow, placeDiscs, type PairNow } from './pairNow'
import { drawPairSoot } from './rare/starMarks'
import { onScreen } from './starSize'
import { starTime } from './starTime'
import { pairDiscsAt, type PairFacts } from './sunFacts'
import { drawTouchingPair, touchingShare } from './touchingPair'
import type { SkinSheet } from './smallSkin'
import type { TouchLook } from './touchingSkin'

/* Both stars of a pair in the close-up of either (LB-137): each once, with its own surface, where the map has it. */

const places = emptyPlaces()
const reach = { a: 0, b: 0 }

/* Places the pair for a zoom and gives the way from the middle of its worlds' paths to the star the view is on, in world units; of two that join, to their common middle. */
export function sunOffsetInto(out: Offset, facts: PairFacts, starId: number, now: PairNow | undefined, zoom: number, time: number): PairNow {
  const held = now ?? newPairNow(starId, facts.pair, time, true)
  placeDiscs(held, zoom, pairDiscsAt(facts), reach, places)
  const lone = 1 - held.motion.joined
  out.dx = (facts.sun === 0 ? places.ax : places.bx) * lone - places.cx
  out.dy = (facts.sun === 0 ? places.ay : places.by) * lone - places.cy
  return held
}

/* Where both are on screen, right after sunOffsetInto. */
export function sunsOnScreen(facts: PairFacts, now: PairNow, frame: CloseFrame): SelfSuns {
  const { zoom, viewCx, viewCy } = frame
  const { sunk, joined, depth, shape } = now.motion
  const lone = 1 - joined
  const [x, y] = facts.sun === 0 ? [places.ax * lone, places.ay * lone] : [places.bx * lone, places.by * lone]
  const across = (v: number): number => viewCx + (v - x) * zoom
  const down = (v: number): number => viewCy + (v - y) * zoom
  return {
    facts,
    at: { ax: across(places.ax), ay: down(places.ay), bx: across(places.bx), by: down(places.by) },
    r: [bodyRadiusPx(facts.suns[0].base, zoom), bodyRadiusPx(facts.suns[1].base, zoom)],
    reach: { ...reach },
    sunk,
    touch: { joined, depth, shareA: shape.shareA },
  }
}

function drawOne(fb: Framebuffer, s: SelfScene, suns: SelfSuns, k: 0 | 1, glow: number): void {
  const { at, facts } = suns
  const [x, y] = k === 0 ? [at.ax, at.ay] : [at.bx, at.by]
  const r = suns.r[k]
  const out = r * GLOW_RADII + GLOW_PX
  if (k !== facts.sun && (x + out < 0 || y + out < 0 || x - out > fb.width || y - out > fb.height)) {
    return
  }
  /* The far star of a mid or wide pair stands outside the plates round A. */
  const lit = k === 1 && facts.pair.regime !== 'close' ? 1 : glow
  drawSun(fb, s.rigs.suns[k], { ...facts.suns[k], x, y, r }, s.rigs.phaseOf(k) + s.viewLon, s.realTime, lit)
}

/* The one body of two that touch. Their surfaces are made anew in the heat they share, and until that is done the map's own small ones stand in. */
function drawShared(fb: Framebuffer, s: SelfScene, { facts, at, r, reach: disc, touch }: SelfSuns, share: number, glow: number): void {
  const [a, b] = facts.suns
  const fine = (look: TouchLook): readonly [SkinSheet, SkinSheet] | null => {
    if (share < 1) {
      return null
    }
    const sheets = s.rigs.suns.map((rig, k) => {
      rig.step({ kind: look.kind, spots: look.spots, oblate: 0, seed: look.seeds[k] })
      return rig.sheetOf(look.kind)
    })
    return sheets[0] !== null && sheets[1] !== null ? [sheets[0], sheets[1]] : null
  }
  const halo = 1 - surfaceShare(r[0] / a.base)
  drawTouchingPair(fb, { id: a.id, pair: facts.pair, giant: a.giant || b.giant, share, form: touch, at, reach: disc, realTime: s.realTime, dim: 1, glow, halo, viewLon: s.viewLon, fine })
}

/* As on the map: the one lower on the screen in front, gas falling from B to A between the two, a shared envelope over both. */
export function drawPairSuns(fb: Framebuffer, s: SelfScene, suns: SelfSuns, glow: number): void {
  const { at, facts } = suns
  const time = starTime(s.realTime)
  const fed = facts.pair.stage === 'accreting'
  const { joined } = suns.touch
  const [a, b] = facts.suns
  const one = touchingShare({ id: a.id, pair: facts.pair, giant: a.giant || b.giant }, joined, facts.suns)
  if (one >= 1) {
    drawShared(fb, s, suns, one, glow)
    drawPairEnvelope(fb, at, suns.reach, time, suns.sunk)
    return
  }
  const first = firstOf(at, fed, joined)
  if (glow >= 1) {
    drawPairSoot(fb, at, [a.id, b.id], [onScreen(suns.r[0], a.giant), onScreen(suns.r[1], b.giant)], s.realTime, 1 - one)
  }
  drawOne(fb, s, suns, first, glow)
  if (fed) {
    drawPairFlow(fb, at, suns.reach, time)
  }
  drawOne(fb, s, suns, first === 0 ? 1 : 0, glow)
  if (one > 0) {
    drawShared(fb, s, suns, one, glow)
  }
  drawPairEnvelope(fb, at, suns.reach, time, suns.sunk)
}
