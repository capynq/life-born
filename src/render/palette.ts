import { CIV_INK_HEX } from './civInk'
import { GLASS_HEX } from './glass/glassPalette'
import { WORLD_INK_HEX } from './worldInk'

export const C = {
  void: 0,
  abyss: 1,
  deep: 2,
  navy: 3,
  slate: 4,
  steel: 5,
  haze: 6,
  mist: 7,
  white: 8,
  maroon: 9,
  rust: 10,
  ember: 11,
  peach: 12,
  indigo: 13,
  teal: 14,
  cyan: 15,
  ice: 16,
  plum: 17,
  violet: 18,
  orchid: 19,
  starDeepRed: 20,
  starRed: 21,
  starOrange: 22,
  starYellow: 23,
  starPale: 24,
  starWhiteBlue: 25,
  starBlue: 26,
  oceanDeep: 27,
  oceanMid: 28,
  ocean: 29,
  oceanShallow: 30,
  sand: 31,
  desert: 32,
  ochre: 33,
  grass: 34,
  forest: 35,
  jungle: 36,
  taiga: 37,
  tundra: 38,
  rock: 39,
  darkRock: 40,
  snow: 41,
  glacier: 42,
  crust: 43,
  lava: 44,
  lavaBright: 45,
  sulfur: 46,
  toxic: 47,
  rockyDust: 48,
} as const

export const PALETTE_HEX: readonly string[] = [
  '#05060b',
  '#0b0e1a',
  '#141a2e',
  '#232c48',
  '#3a4466',
  '#5a6888',
  '#8b9bb4',
  '#c0cbdc',
  '#f4f6ff',
  '#3b1f2b',
  '#6b2f3a',
  '#b0504a',
  '#e8875b',
  '#1d2f4f',
  '#2e5a7a',
  '#4f9bb3',
  '#9fe0e6',
  '#3d1747',
  '#7a2e74',
  '#c55fa6',
  '#7a1f1f',
  '#c8402f',
  '#f07a2c',
  '#ffc65c',
  '#fff1b8',
  '#cfe4ff',
  '#8ab4ff',
  '#0c1b3a',
  '#14386b',
  '#1f5f9e',
  '#3f93c9',
  '#e8d49a',
  '#c9a35e',
  '#9b7a43',
  '#7fae4c',
  '#4f8a3a',
  '#2f5e34',
  '#1e3d2a',
  '#6e8a6a',
  '#8a7f72',
  '#5e5650',
  '#d9e6ee',
  '#a9c7e0',
  '#3a1410',
  '#ff5a1f',
  '#ffd23f',
  '#a8b84a',
  '#6d7a2a',
  '#7d7062',
]

export const PALETTE_SIZE = 49

/* The art palette, then the civ inks (civInk.ts) from index PALETTE_SIZE, then the home world's inks (worldInk.ts), then the glass of the civilisation map (glass/glassPalette.ts): every pixel reader maps through these arrays, while colour searches stay within PALETTE_SIZE. */
const ALL_HEX: readonly string[] = [...PALETTE_HEX, ...CIV_INK_HEX, ...WORLD_INK_HEX, ...GLASS_HEX]

export const PALETTE_RGB = new Uint8Array(ALL_HEX.length * 3)
export const PALETTE_ABGR = new Uint32Array(ALL_HEX.length)

for (let i = 0; i < ALL_HEX.length; i++) {
  const hex = ALL_HEX[i]
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  PALETTE_RGB[i * 3] = r
  PALETTE_RGB[i * 3 + 1] = g
  PALETTE_RGB[i * 3 + 2] = b
  PALETTE_ABGR[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
}

export const RAMP = {
  space: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  dust: [13, 14, 15, 16, 7, 8],
  rockyDust: [40, 48, 39],
  warm: [9, 10, 11, 12],
  cool: [13, 14, 15, 16],
  magenta: [17, 18, 19],
  star: [20, 21, 22, 23, 24, 25, 26],
  ocean: [27, 28, 29, 30],
  lava: [43, 44, 45],
} as const

/* The palette colour closest to an RGB triple (0 to 255). */
export function nearestColour(r: number, g: number, b: number): number {
  let best = 0
  let bestD = Infinity
  for (let c = 0; c < PALETTE_SIZE; c++) {
    const dr = PALETTE_RGB[c * 3] - r
    const dg = PALETTE_RGB[c * 3 + 1] - g
    const db = PALETTE_RGB[c * 3 + 2] - b
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}
