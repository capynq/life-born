import { C } from '../render/palette'

/* The letters of the drawn icons, each one tone of the game palette: whites and greys (w m h d n k), waters (c i t b u s), greens (g f), golds and fires (p y o r e a) and violets (v q). The light falls from the upper left in every icon. */
export const ICON_TONES: Readonly<Record<string, number>> = {
  w: C.white, m: C.mist, h: C.haze, d: C.slate, n: C.navy, k: C.void,
  c: C.cyan, i: C.ice, t: C.teal, b: C.ocean, u: C.oceanDeep, s: C.oceanShallow,
  g: C.grass, f: C.forest,
  p: C.starPale, y: C.starYellow, o: C.starOrange, r: C.starRed, e: C.ember, a: C.sand,
  v: C.violet, q: C.orchid,
}
