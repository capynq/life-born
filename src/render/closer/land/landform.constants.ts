import { BIOME, BIOME_COUNT } from '../../../surface/biomes'

/* Ground units to one cell of the world around a town. */
export const CELL = 52
/* The coarse grid the slow shapes of the land are kept on: units to a step, and how far it reaches past the core at the sides, behind it and in front of it (a card over the lower part of the view lifts the town, so most of the land is in front). */
export const GRID = 4
export const REACH_X = 196
export const REACH_Y = 100
export const REACH_FRONT = 228
/* Where the reading of open water turns to land, how far past it the water stays shallow, and how far up the beach goes. */
export const SHORE = 0.5
export const SHELF = 0.16
export const DEEP = 0.34
export const BEACH = 0.045
/* Half the width of a river in ground units, near its source and at its mouth, and the length (in steps of 2 units) over which a spring grows to a river. */
export const RIVER_HALF = [3.4, 5.6] as const
export const SPRING = 45
/* How far the edges of the world's cells are bent, so a coast or a range is no row of squares. */
export const BEND = 118
/* The ground kept dry and fairly level round the middle of a town. */
export const KEEP = 46
export const LEVEL = [55, 170] as const
/* The same where the land goes on into the next one: it ends before that one is seen. */
export const LEVEL_PLACED = [40, 90] as const

/* How much of the ground its trees cover, by biome. */
export const WOODED: Readonly<Float32Array> = (() => {
  const t = new Float32Array(BIOME_COUNT)
  t[BIOME.tundra] = 0.06
  t[BIOME.taiga] = 0.62
  t[BIOME.temperateForest] = 0.55
  t[BIOME.grassland] = 0.2
  t[BIOME.shrubland] = 0.2
  t[BIOME.savanna] = 0.16
  t[BIOME.rainforest] = 0.82
  t[BIOME.wetland] = 0.4
  t[BIOME.alpine] = 0.3
  t[BIOME.hotDesert] = 0.015
  t[BIOME.beach] = 0.12
  return t
})()

/* How bare and sandy the ground is, by biome. */
export const SANDY: Readonly<Float32Array> = (() => {
  const t = new Float32Array(BIOME_COUNT)
  t[BIOME.hotDesert] = 1
  t[BIOME.saltFlat] = 1
  t[BIOME.beach] = 0.34
  t[BIOME.shrubland] = 0.42
  t[BIOME.savanna] = 0.3
  return t
})()
/* How thick the weed stands on the floor of a sea under ice. */
export const WEEDS = 0.3
/* In so many cells the land of a whole world passes over into where its round began. */
export const PASSES = 5
