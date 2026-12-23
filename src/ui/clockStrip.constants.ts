import { C } from '../render/palette'

/* The clock's track as a strip of four small pictures, in art pixels: its full width and the least it keeps beside an open card, where every picture is cropped and never squeezed. */
export const STRIP_W = 112
export const STRIP_MIN_W = 56
export const STRIP_H = 14
/* The first stop sits this far in from the left edge and the last as far from the right one. */
export const STOP_INSET = 2
/* The pictures' rows; the row of stops lies under them. */
export const PICTURE_TOP = 1
export const PICTURE_BOTTOM = 11
export const STOP_ROW = STRIP_H - 1
/* How much of its colour a band keeps that the clock is not in, at rest and while it is pointed at, and the blue its shadow takes. */
export const REST_SHARE = 0.55
export const OVER_SHARE = 0.8
export const REST_BLUE = 6

export const STRIP_INK = {
  frame: C.slate,
  current: C.cyan,
  over: C.ice,
  stop: C.haze,
  usual: C.white,
  picked: C.starYellow,
  knob: C.white,
  knobEdge: C.starYellow,
  knobHeld: C.haze,
  knobHeldEdge: C.steel,
  held: C.starYellow,
  heldEdge: C.starOrange,
  lag: C.starYellow,
} as const
