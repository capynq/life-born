import { workWithin } from '../render/relief/bakeBudget'
import { stillMoment, starTime } from '../render/starTime'
import { PICTURE_LINES, REST_TURN } from '../render/touching.constants'
import { drawTouching } from '../render/touchingDraw'
import { touchLookOf } from '../render/touchingLook'
import { areTouching, emptyTouchBody, levelOf, touchBodyInto } from '../render/touchingShape'
import { CoatBook } from '../render/touchingCoats'
import type { TouchLook } from '../render/touchingSkin'
import { contactDepth } from '../systems/contact'
import type { PairDisplay } from '../systems/pairDisplay'
import { trueShapeOf } from '../systems/pairOrbit'
import { PAIR_FRAME_MARGIN } from './pairPortrait.constants'
import { paintArt } from './starFace'

/* Two stars that share one skin on a card, a tile and a row: the one body of the map and the close-up (touchingDraw.ts). */
export interface TouchPicture {
  id: number
  look: TouchLook
  depth: number
  shareA: number
}

const DEPTH_STEPS = 100
/* Pictures change their skins at once, so they keep their own and leave the map's to come in slowly. */
const coats = new CoatBook()
const body = emptyTouchBody()

export function touchPictureOf(pair: PairDisplay, id: number, giant: boolean): TouchPicture | undefined {
  return areTouching(pair) ? { id, look: touchLookOf(pair, id, giant), depth: Math.round((contactDepth(pair) ?? 0) * DEPTH_STEPS) / DEPTH_STEPS, shareA: trueShapeOf(pair).shareA } : undefined
}

export const touchKey = ({ look, depth }: TouchPicture, way: number): string => `${look.kind}|${look.seeds[0]}|${look.spots}|${depth}|${way}`

/* Whether its skins are made: a slice of them each time it is asked, within what a frame has for all such work. */
export function touchReady({ id, look }: TouchPicture): boolean {
  const own = coats.of(id)
  if (!own.wears(look)) {
    workWithin(() => !own.make(look, PICTURE_LINES))
  }
  return own.wears(look)
}

/* As large as fits `half` whatever its turn, its common middle in the middle of the picture; `way` is the turn, side on where none is known. */
export function paintTouchPicture(touch: TouchPicture, rA: number, rB: number, way: number | undefined, px: Uint8ClampedArray, art: number, half: number): void {
  const { id, look, depth, shareA } = touch
  const d = (1 - depth) * (rA + rB)
  const s = half / Math.max(d * shareA + rA, d * (1 - shareA) + rB)
  const turn = way ?? REST_TURN
  const [dx, dy] = [Math.cos(turn) * d * s, Math.sin(turn) * d * s * levelOf(1)]
  const at = (v: number, share: number): number => art / 2 + v * share
  touchBodyInto(body, { ax: at(dx, -shareA), ay: at(dy, -shareA), bx: at(dx, 1 - shareA), by: at(dy, 1 - shareA), ra: rA * s, rb: rB * s, shareA, depth, joined: 1, viewLon: 0 })
  const own = coats.of(id)
  /* One drawn a single time, not through touchReady, is made whole here. */
  while (!own.wears(look)) {
    own.make(look)
  }
  const { now } = own
  if (now !== null) {
    paintArt(px, art, (fb) => drawTouching(fb, body, now, { time: starTime(stillMoment()), seed: id }))
  }
}

/* The half width a lone picture leaves it. */
export const touchRoom = (art: number, k: number): number => art / 2 - PAIR_FRAME_MARGIN * k
