import type { MatName } from '../mats.constants'

/* The sea floor under a shell of ice: silt, black stone, weed and coral. Where snow lies above there is silt here. */
export const DEEP_HEX: Readonly<Partial<Record<MatName, string>>> = {
  snow: '#8da0a4', snowDark: '#7a8f98', grassA: '#6f9a86', grassB: '#5d8c7c', grassC: '#4c7c72', meadow: '#7f9f90', dry: '#93a096', moss: '#4f7f6c', mud: '#6a7478', sand: '#a6aca2', sandDark: '#8e9a98', wetSand: '#7f8c8c',
  rockA: '#6b7078', rockB: '#565b66', rockC: '#444954', path: '#a7aea6', cobble: '#8f989c', paving: '#aab6b8', tramBed: '#5d8c7c', shallow: '#58d0c4', deep: '#1d3c58', sea: '#28506e', river: '#3a7f94',
  cropA: '#a86a76', cropB: '#5aa884', cropC: '#48967a', cropD: '#8aa65a', furrow: '#5f6c70', hedge: '#3f7a62', reed: '#7ca06a',
  leafA: '#4fa088', leafB: '#3f8c7a', leafC: '#34786c', blossom: '#e08aa8', coralA: '#f0846c', coralB: '#e6a6b4', kelp: '#5c9a5c', garden: '#4fa886',
  timber: '#c6bca8', timberDark: '#8c8478', wattle: '#b8b49c', thatch: '#86a060', stoneA: '#a4acb0', stoneB: '#868e98', stoneDark: '#626a78', brickA: '#b0705e', brickB: '#8e5c58', hide: '#b49c84', turf: '#5f9a6c',
  glowSoft: '#74d4e0', lit: '#ffdf9c', litCool: '#9ff2ff', lamp: '#c8fbff',
}

/* What light comes down through the ice, by day and by night, and the light the people make themselves. */
export const DEEP_LIGHT = {
  beam: [[0.05, 0.1, 0.15], [0.26, 0.46, 0.48]],
  sky: [[0.12, 0.2, 0.31], [0.2, 0.33, 0.43]],
  lamp: [0.34, 0.72, 0.74],
  /* How far their lamps outshine it: at night, and at noon. */
  lamps: [1, 0.62],
} as const
