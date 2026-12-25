/* The shapes a house can take; build/raise.ts knows how each is raised. */
export const SHAPE = {
  tent: 0, roundHut: 1, longhouse: 2, cottage: 3, townhouse: 4, cube: 5, dome: 6, windTower: 7, stave: 8, turf: 9, stilt: 10, raft: 11, shell: 12, courtyard: 13,
  row: 14, works: 15, slab: 16, tower: 17, terraces: 18, sail: 19, crystal: 20, spire: 21, park: 22, bubble: 23, needle: 24, canopy: 25,
  warehouse: 26, stacks: 27, tanks: 28, villa: 29, steep: 30, pods: 31, glasshouse: 32,
} as const

/* How a people builds in one of its ages: what its walls and roofs are made of (one of each drawn per house), and the shapes its houses take: how often, and from what height of the skyline to what (0 the edge and the old town, 1 the middle of the new one). */
export interface Fashion {
  walls: readonly number[]
  roofs: readonly number[]
  shapes: readonly (readonly [shape: number, share: number, from?: number, to?: number])[]
  /* The ground between its houses. */
  yard: readonly number[]
}
