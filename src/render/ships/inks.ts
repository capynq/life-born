import { edgeInk, fillInk, washInk } from '../civInk'
import { C } from '../palette'

/* What a part is made of: four tones from the lit edge to the shaded one. */
export const ROLE = { hull: 0, trim: 1, dark: 2, glass: 3, cargoA: 4, cargoB: 5, panel: 6, lamp: 7, ore: 8, green: 9, gun: 10, engine: 11, plain: 12 } as const

export const METAL: readonly (readonly number[])[] = [
  [C.white, C.mist, C.haze, C.steel],
  [C.starPale, C.sand, C.desert, C.ochre],
  [C.mist, C.steel, C.slate, C.navy],
  [C.sand, C.peach, C.ember, C.rust],
  [C.white, C.ice, C.cyan, C.teal],
]

const FIXED: Partial<Record<number, readonly number[]>> = {
  [ROLE.dark]: [C.haze, C.steel, C.slate, C.navy],
  [ROLE.glass]: [C.white, C.ice, C.cyan, C.teal],
  [ROLE.cargoA]: [C.sand, C.desert, C.ochre, C.darkRock],
  [ROLE.cargoB]: [C.haze, C.steel, C.slate, C.slate],
  [ROLE.panel]: [C.oceanShallow, C.ocean, C.oceanMid, C.oceanMid],
  [ROLE.lamp]: [C.starPale, C.starYellow, C.starYellow, C.starYellow],
  [ROLE.ore]: [C.rock, C.rock, C.darkRock, C.maroon],
  [ROLE.green]: [C.grass, C.forest, C.jungle, C.taiga],
  [ROLE.gun]: [C.ember, C.rust, C.maroon, C.maroon],
  [ROLE.engine]: [C.steel, C.slate, C.navy, C.navy],
}

export function tonesOf(role: number, metal: number, hue: number): readonly number[] {
  if (role === ROLE.trim) {
    return [edgeInk(hue), edgeInk(hue), fillInk(hue), washInk(hue)]
  }
  return FIXED[role] ?? METAL[role === ROLE.plain ? 0 : metal]
}

/* The burn of an engine, from its throat outward. */
export const GLOW: readonly (readonly number[])[] = [
  [C.starPale, C.starYellow, C.starOrange],
  [C.white, C.ice, C.cyan],
  [C.white, C.orchid, C.violet],
  [C.starPale, C.starBlue, C.starBlue],
]
