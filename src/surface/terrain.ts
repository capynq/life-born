import { C } from '../render/palette'

export const TERRAIN = {
  deepWater: 0,
  shallowWater: 1,
  beach: 2,
  lowland: 3,
  highland: 4,
  mountain: 5,
  snow: 6,
  lava: 7,
  crust: 8,
  dune: 9,
  ice: 10,
  basin: 11,
  tundra: 12,
  gasDark: 13,
  gasMid: 14,
  gasLight: 15,
  gasStorm: 16,
  iceDark: 17,
  iceMid: 18,
  iceLight: 19,
  iceStorm: 20,
  scar: 21,
  regolith: 22,
  deckLight: 23,
  deckDark: 24,
  sulphur: 25,
  gasDeep: 26,
  gasPale: 27,
  ejecta: 28,
} as const

export const TERRAIN_COUNT = 29

export const TERRAIN_RAMP: readonly (readonly [number, number, number, number])[] = [
  [C.oceanDeep, C.oceanDeep, C.oceanMid, C.ocean],
  [C.oceanMid, C.ocean, C.oceanShallow, C.cyan],
  [C.ochre, C.sand, C.sand, C.sand],
  [C.forest, C.grass, C.grass, C.grass],
  [C.taiga, C.taiga, C.tundra, C.rock],
  [C.darkRock, C.darkRock, C.rock, C.snow],
  [C.snow, C.snow, C.snow, C.white],
  [C.crust, C.lava, C.lava, C.lava],
  [C.darkRock, C.crust, C.crust, C.rock],
  [C.ochre, C.desert, C.desert, C.sand],
  [C.glacier, C.glacier, C.ice, C.snow],
  [C.ochre, C.desert, C.sand, C.sand],
  [C.taiga, C.tundra, C.tundra, C.rock],
  [C.rust, C.rust, C.ember, C.peach],
  [C.ember, C.peach, C.peach, C.sand],
  [C.peach, C.sand, C.sand, C.white],
  [C.ember, C.peach, C.lavaBright, C.sulfur],
  [C.indigo, C.indigo, C.teal, C.cyan],
  [C.teal, C.cyan, C.cyan, C.ice],
  [C.cyan, C.ice, C.ice, C.white],
  [C.teal, C.cyan, C.ice, C.white],
  [C.crust, C.darkRock, C.darkRock, C.rock],
  [C.darkRock, C.darkRock, C.rock, C.rock],
  [C.sand, C.sand, C.white, C.white],
  [C.desert, C.desert, C.sand, C.sand],
  [C.ochre, C.sulfur, C.sand, C.sand],
  [C.plum, C.maroon, C.rust, C.ember],
  [C.white, C.sand, C.sand, C.white],
  [C.darkRock, C.rock, C.rock, C.rock],
]

export const TERRAIN_NIGHT: Uint8Array = Uint8Array.from([
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.crust,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
  C.deep,
])

export const TERRAIN_RAMP_FLAT: Uint8Array = (() => {
  const out = new Uint8Array(TERRAIN_COUNT * 4)
  for (let code = 0; code < TERRAIN_COUNT; code++) {
    for (let k = 0; k < 4; k++) {
      out[code * 4 + k] = TERRAIN_RAMP[code][k]
    }
  }
  return out
})()

export type TerrainCode = (typeof TERRAIN)[keyof typeof TERRAIN]
