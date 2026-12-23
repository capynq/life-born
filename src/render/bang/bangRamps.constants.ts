import { C } from '../palette'

/* The colours of cooling plasma from cold to hot. All go from deep red through gold and white to blue; they differ in how the cold half leans. */
export type LeanName = 'gold' | 'ember' | 'copper' | 'rose' | 'plum'

export const LEANS: Readonly<Record<LeanName, readonly number[]>> = {
  gold: [C.crust, C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white, C.starWhiteBlue, C.starBlue],
  ember: [C.crust, C.starDeepRed, C.starDeepRed, C.starRed, C.lava, C.starOrange, C.starYellow, C.starPale, C.white, C.starWhiteBlue],
  copper: [C.crust, C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale, C.white, C.starWhiteBlue, C.starBlue],
  rose: [C.maroon, C.plum, C.rust, C.ember, C.peach, C.starYellow, C.starPale, C.white, C.starWhiteBlue, C.starBlue],
  plum: [C.crust, C.maroon, C.plum, C.ember, C.peach, C.starYellow, C.starPale, C.white, C.starWhiteBlue, C.starBlue],
}

/* The main lean and the second one that shows in patches. */
export const LEAN_PAIRS: readonly (readonly [LeanName, LeanName])[] = [
  ['gold', 'ember'],
  ['gold', 'rose'],
  ['ember', 'gold'],
  ['copper', 'gold'],
  ['gold', 'plum'],
  ['ember', 'rose'],
]
