import { C } from '../render/palette'

/* The letters of every drawn icon, bar and windows alike, each one tone of the game palette: whites and greys (w m h S d n k), waters and skies (i B c s b t u), greens (l g f j), golds and fires (p y o P r e R), woods and soils (a D O C), stones (z x) and violets (q v V). The light falls from the upper left in every icon. */
export const ICON_TONES: Readonly<Record<string, number>> = {
  w: C.white, m: C.mist, h: C.haze, S: C.steel, d: C.slate, n: C.navy, k: C.void,
  i: C.ice, B: C.starBlue, c: C.cyan, s: C.oceanShallow, b: C.ocean, t: C.teal, u: C.oceanDeep,
  l: C.sulfur, g: C.grass, f: C.forest, j: C.jungle,
  p: C.starPale, y: C.starYellow, o: C.starOrange, P: C.peach, r: C.starRed, e: C.ember, R: C.starDeepRed,
  a: C.sand, D: C.desert, O: C.ochre, C: C.crust,
  z: C.rock, x: C.darkRock,
  q: C.orchid, v: C.violet, V: C.plum,
}
