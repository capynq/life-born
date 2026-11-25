/* The mock's hue slots (8, as the C2 event file) and the one-line captions a pattern start would show on a card (design 2.3). The names stand in for the invented names C3 will draw. */

export const HUE_RGB: readonly (readonly [number, number, number])[] = [
  [226, 148, 52],
  [60, 182, 172],
  [196, 88, 176],
  [84, 190, 100],
  [92, 124, 226],
  [222, 90, 82],
  [150, 112, 222],
  [186, 192, 66],
]

const HUE_NAME = ['AMBERS', 'TEALS', 'MAGENTAS', 'GREENS', 'BLUES', 'REDS', 'VIOLETS', 'LIMES']

export function nameOf(hue: number): string {
  return HUE_NAME[((hue % HUE_NAME.length) + HUE_NAME.length) % HUE_NAME.length]
}

export function rgbOf(hue: number): readonly [number, number, number] {
  return HUE_RGB[((hue % HUE_RGB.length) + HUE_RGB.length) % HUE_RGB.length]
}

const STAR_START: Record<string, string> = {
  expansion: 'THE {C} ARE SPREADING',
  overreach: 'THE {C} HAVE OVERREACHED',
  breakaway: 'A COLONY OF THE {C} BREAKS AWAY',
  civilWar: 'CIVIL WAR AMONG THE {C}',
  stagnation: 'THE {C} HAVE GONE QUIET',
  tradeBoom: 'TRADE IS BOOMING FOR THE {C}',
  darkAge: 'A DARK AGE FOR THE {C}',
  golden: 'A GOLDEN AGE FOR THE {C}',
}

const STAR_PHASE: Record<string, string> = {
  overreach: 'THE {C} ARE PULLING BACK',
  tradeBoom: 'SHORTAGES SPREAD AMONG THE {C}',
  darkAge: 'THE {C} RECOVER',
}

const STAR_END: Record<string, string> = {
  civilWar: 'THE {C} ARE ONE AGAIN',
}

const HOME_START: Record<string, string> = {
  famine: 'A FAMINE GRIPS THE {C}',
  plague: 'PLAGUE SPREADS AMONG THE {C}',
  war: 'THE {C} ARE AT WAR',
  uprising: 'AN UPRISING AMONG THE {C}',
  golden: 'A GOLDEN AGE FOR THE {C}',
  stagnation: 'LITTLE CHANGES FOR THE {C}',
  boom: 'A BOOM FOR THE {C}',
  fall: 'THE {C} FALL',
}

export function patternLine(name: string, kind: string, star: boolean, hue: number): string | null {
  const table = star ? (kind === 'patternStart' ? STAR_START : kind === 'patternPhase' ? STAR_PHASE : STAR_END) : kind === 'patternStart' ? HOME_START : {}
  const line = table[name]
  return line === undefined ? null : line.replace('{C}', nameOf(hue))
}

export const TINT_LEVEL: Record<string, readonly [number, number]> = {
  expansion: [0.8, 0.8],
  overreach: [0.72, 0.45],
  breakaway: [0.6, 0.6],
  civilWar: [0.7, 0.7],
  stagnation: [0.42, 0.42],
  tradeBoom: [0.82, 0.55],
  darkAge: [0.16, 0.5],
  golden: [1, 1],
}

export const BASE_LEVEL = 0.6
