import type { PairDisplay } from '../systems/pairDisplay'
import { STAR_KINDS } from './closeStar.constants'
import type { Framebuffer } from './framebuffer'
import type { PairMotion, PairReach } from './pairMotion'
import type { PairPoints } from './pairs'
import { HALO } from './star.constants'
import { emitHalo } from './starGlow'
import { starTime } from './starTime'
import { LIGHT_STEP, TWIN_LIGHT } from './touching.constants'
import { drawTouching } from './touchingDraw'
import { touchLookOf } from './touchingLook'
import { bodyShare, emptyTouchBody, touchBodyInto, type TouchPose } from './touchingShape'
import type { SkinSheet } from './smallSkin'
import { CoatBook } from './touchingCoats'
import type { TouchCoat, TouchLook } from './touchingSkin'

/* A touching pair as the map, the system view, a swarm and the close-up draw it: one body that comes in over the two stars it is made of. */

export type TouchForm = Pick<PairMotion, 'joined' | 'depth'> & { shareA: number }

/* What its skins hang on. */
interface TouchingStars {
  id: number
  pair: PairDisplay
  giant: boolean
}

export interface TouchingPicture extends TouchingStars {
  form: TouchForm
  /* The share of it over the two stars (touchingShare). */
  share: number
  at: PairPoints
  /* The radii on screen. */
  reach: PairReach
  realTime: number
  dim: number
  /* The share of its light that gets out, and that of the light round it as on the map, which a close-up has none of. */
  glow: number
  halo: number
  viewLon?: number
  /* Both skins as finely as a close-up has them, once they are made. */
  fine?: (look: TouchLook) => readonly [SkinSheet, SkinSheet] | null
}

/* One coat a pair for the map and the close-up alike. */
const book = new CoatBook()
const body = emptyTouchBody()

/* The share of the one body that shows, asked once a drawn frame before the two stars under it: they stay until its skins are made, which starts as soon as they near. A dead star is never part of one. */
export function touchingShare({ id, pair, giant }: TouchingStars, joined: number, suns: readonly { dwarf: boolean }[]): number {
  if (joined <= 0 || suns.some((sun) => sun.dwarf)) {
    return 0
  }
  const coats = book.of(id)
  coats.step(touchLookOf(pair, id, giant))
  return bodyShare(joined) * coats.shown
}

export function drawTouchingPair(fb: Framebuffer, p: TouchingPicture): void {
  const { id, pair, form, at, reach, dim, glow } = p
  const share = p.share * dim
  const look = touchLookOf(pair, id, p.giant)
  const coats = book.of(id)
  if (share <= 0 || coats.now === null) {
    return
  }
  const pose: TouchPose = { ...at, ra: reach.a, rb: reach.b, viewLon: p.viewLon ?? 0, ...form }
  touchBodyInto(body, pose)
  const view = { time: starTime(p.realTime), seed: id, glow }
  const over = coats.next === null ? 0 : coats.share
  const paint = (coat: TouchCoat, part: number, light: number): void => drawTouching(fb, body, coat, { ...view, glow: light, share: part })
  const skins = coats.next === null ? (p.fine?.(look) ?? null) : null
  paint(skins === null ? coats.now : { kind: look.kind, skins }, share, glow * (1 - over))
  if (coats.next !== null && over > 0) {
    paint(coats.next, share * over, glow)
  }
  if (p.halo > 0) {
    const ink = STAR_KINDS[look.kind].ramp[LIGHT_STEP]
    const ball = (x: number, y: number, r: number, mass: number): void =>
      emitHalo(fb, x, y, HALO.base + HALO.perPx * Math.min(r, HALO.full) + Math.max(0, r - HALO.full), ink, (HALO.massBase + HALO.massGain * Math.log10(1 + mass)) * TWIN_LIGHT * share * glow * p.halo)
    ball(body.ax, body.ay, body.ra, pair.mA)
    ball(body.bx, body.by, body.rb, pair.mB)
  }
}
