import { BIOME } from '../../../surface/biomes'
import type { MatName } from '../mats.constants'

/* The colour of every material before light, for a temperate world; the globe's own palette where the globe shows the same thing. */
export const MAT_HEX: Readonly<Record<MatName, string>> = {
  deep: '#1c4f8c', sea: '#2a72ad', shallow: '#4f9fc4', river: '#3f86b8', foam: '#dcecf2', seaIce: '#c4dcea', glint: '#cfeaf5',
  wetSand: '#b0935c', sand: '#dcc68c', sandDark: '#c9a964', grassA: '#8bb257', grassB: '#7aa64c', grassC: '#649542', meadow: '#9dbb5e', dry: '#b9ac62', moss: '#5f8248', mud: '#7d6a4a', path: '#b39a6c', cobble: '#a69c8c', paving: '#c2b8a4', asphalt: '#5b5d68', roadLine: '#d9d2b0', ballast: '#7a7068', rail: '#4a4650', tramBed: '#7e8a60',
  rockA: '#a09488', rockB: '#877b70', rockC: '#6c625c', snow: '#eef4f8', snowDark: '#cfdfea',
  cropA: '#d9bd58', cropB: '#a9b84a', cropC: '#7f9f44', cropD: '#c79a52', furrow: '#96764a', hedge: '#47713a', reed: '#9aa352',
  leafA: '#5c9440', leafB: '#4a8038', leafC: '#3a6b34', conifer: '#35603c', coniferDark: '#28502f', blossom: '#e3a9b8', trunk: '#5d4632', palm: '#6f9a3e', coralA: '#e0826a', coralB: '#d8a0a8', kelp: '#4d7a58',
  timber: '#9a7348', timberDark: '#6a4b30', wattle: '#b8a274', plasterA: '#ece2c8', plasterB: '#e0cba4', plasterC: '#d6b48c', stoneA: '#bdb3a2', stoneB: '#a0968a', stoneDark: '#77706c', brickA: '#b0614a', brickB: '#954f42', adobeA: '#dcb684', adobeB: '#c89a66', concreteA: '#c4c4c2', concreteB: '#a4a6aa', steelA: '#b4c0cc', steelB: '#7c8a9c', glassA: '#7fb0cc', glassB: '#5f90b4', glassC: '#a4d0e0', iceWall: '#cfe6f2', iceDark: '#9cc4dc', shell: '#efe0d2',
  thatch: '#c4a35c', thatchDark: '#a3834a', tileA: '#c8694a', tileB: '#b2583f', tileC: '#d98a5c', slate: '#6b7488', slateDark: '#545c70', shingle: '#8a6a4c', turf: '#71934c', copper: '#6cae98', flatA: '#b4ada2', flatB: '#948f8a', garden: '#6d9c4a', solar: '#34507e', metalA: '#d2dae2', metalB: '#98a6b6', gold: '#e6bd55',
  peopleA: '#c0504a', peopleB: '#8c3a3c', peopleC: '#eed2c8', canvas: '#efe6d0', canvasDark: '#cdbf9f',
  pane: '#4c5a70', door: '#5a4030', dark: '#3a3440', lit: '#ffd27a', litCool: '#e4efff', fire: '#ff9a3c', ember: '#c8402f', glow: '#7fe3ff', glowSoft: '#5aa8c8', lamp: '#fff1b8', beacon: '#ff5a4a',
  scaffold: '#caa66a', crane: '#e0a83c', rubble: '#988c80', char: '#3c3438', ash: '#6c6668', bone: '#e4dcc8', hide: '#b08a62',
}

type Tones = Partial<Record<MatName, string>>

/* What the open ground looks like, by biome, in the globe's own tones. */
export const BIOME_HEX: Readonly<Record<number, Tones>> = {
  [BIOME.tundra]: { grassA: '#8f9a72', grassB: '#7d8d68', grassC: '#6e7f60', meadow: '#a39a74', dry: '#a8987a' },
  [BIOME.taiga]: { grassA: '#7d9a5c', grassB: '#6b8c52', grassC: '#5a7c4a', meadow: '#91a066' },
  [BIOME.temperateForest]: {},
  [BIOME.grassland]: { grassA: '#a3b85a', grassB: '#93ae52', grassC: '#7f9f48', meadow: '#b6bd62' },
  [BIOME.shrubland]: { grassA: '#a8a85a', grassB: '#979c52', grassC: '#83904a', meadow: '#b8ad66' },
  [BIOME.savanna]: { grassA: '#bfae5c', grassB: '#b09f50', grassC: '#97924a', meadow: '#cdb96c' },
  [BIOME.rainforest]: { grassA: '#5f9e48', grassB: '#4d8c40', grassC: '#3d7a3a', meadow: '#76ab4c', leafA: '#4a9240', leafB: '#377c38', leafC: '#2a6634' },
  [BIOME.wetland]: { grassA: '#7a9e58', grassB: '#688e54', grassC: '#567e50', meadow: '#92a45c' },
  [BIOME.hotDesert]: { grassA: '#a6a858', grassB: '#93a052', grassC: '#7f944a', meadow: '#b9ae66', leafA: '#7a9444', leafB: '#6a843c' },
}

/* How much the year changes a land (0 in the tropics), and how much of its winter lies under snow. */
export const CLIMATE: Readonly<Record<number, { turns: number; snow: number }>> = {
  [BIOME.iceSheet]: { turns: 0.4, snow: 1 },
  [BIOME.tundra]: { turns: 1, snow: 1 },
  [BIOME.taiga]: { turns: 1, snow: 0.95 },
  [BIOME.temperateForest]: { turns: 1, snow: 0.6 },
  [BIOME.grassland]: { turns: 0.85, snow: 0.45 },
  [BIOME.shrubland]: { turns: 0.5, snow: 0 },
  [BIOME.wetland]: { turns: 0.6, snow: 0.2 },
  [BIOME.savanna]: { turns: 0.25, snow: 0 },
}

/* What snow lies on: open ground and roofs well, trees and trodden ground less. */
export const SNOWED: Readonly<Partial<Record<MatName, number>>> = {
  grassA: 0.95, grassB: 0.95, grassC: 0.9, meadow: 0.95, dry: 0.9, moss: 0.8, mud: 0.5, sand: 0.4, sandDark: 0.4, path: 0.45, cobble: 0.35, paving: 0.3, tramBed: 0.5, ballast: 0.3,
  cropA: 0.95, cropB: 0.95, cropC: 0.95, cropD: 0.9, furrow: 0.6, hedge: 0.45, reed: 0.4, rockA: 0.6, rockB: 0.45, rockC: 0.25,
  leafA: 0.4, leafB: 0.35, leafC: 0.3, conifer: 0.35, coniferDark: 0.2, blossom: 0.4,
  thatch: 0.85, thatchDark: 0.8, tileA: 0.8, tileB: 0.75, tileC: 0.8, slate: 0.8, slateDark: 0.75, shingle: 0.8, turf: 0.85, copper: 0.6, flatA: 0.85, flatB: 0.8, garden: 0.8, solar: 0.25, metalA: 0.5, metalB: 0.5, gold: 0.1,
}

/* The year's turn over what grows: spring, high summer, autumn, winter. */
export const SEASON_HEX: readonly Tones[] = [
  { leafA: '#86b04e', leafB: '#6f9e46', blossom: '#f0b4c4', cropA: '#8fb44e', cropB: '#86a848', cropC: '#7a9e44', cropD: '#8f7348' },
  {},
  { leafA: '#d08a3a', leafB: '#b5602f', leafC: '#8f7a36', blossom: '#c8743a', cropA: '#c9a860', cropB: '#b09a58', cropC: '#96764a', cropD: '#a8804c', grassA: '#a5a458', grassB: '#96994f', meadow: '#b5a55e' },
  { leafA: '#8a7a6a', leafB: '#7a6c60', leafC: '#6c6258', blossom: '#8a7a6a', cropA: '#a3946e', cropB: '#94886a', cropC: '#8a7a5c', cropD: '#8c7450', grassA: '#99a072', grassB: '#8a936a', grassC: '#7a8560', meadow: '#a39f78' },
]

/* How much of the world's rock shows in the bare ground: rock and sand all of it, trodden earth and the grass on it little. */
export const BARE: Readonly<Partial<Record<MatName, number>>> = {
  rockA: 1, rockB: 1, rockC: 1, sand: 0.9, sandDark: 0.9, wetSand: 0.8, mud: 0.7, path: 0.6, dry: 0.6, furrow: 0.5, stoneA: 0.5, stoneB: 0.5, stoneDark: 0.5, adobeA: 0.6, adobeB: 0.6, meadow: 0.2, grassA: 0.12,
}
