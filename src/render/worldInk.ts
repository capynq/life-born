import { CIV_INK_HEX, INK_BASE } from './civInk'

/* The home world's inks (LB-124 W4): the countries' bold colours, then the marks the Countries and Cities views stamp. They sit after the civ inks, so the colour searches over PALETTE_SIZE never pick them. Fourteen country colours spread round the wheel (the lab's, which the owner picked, but for the sand, which read as desert on a globe and is a light lavender since the LB-130 smoke), each in five steps: its night side, dusk, day, full light and its border line. */
export const WORLD_INK_BASE = INK_BASE + CIV_INK_HEX.length
export const COUNTRY_COLOURS = 14
export const COUNTRY_STEPS = 5
export const COUNTRY_STEP = { night: 0, dusk: 1, day: 2, light: 3, edge: 4 } as const

export const COUNTRY_HEX = ['#e8553f', '#f0a030', '#e6cf48', '#8fd14f', '#3dbd6c', '#35c7b6', '#4aa8f0', '#7a82f5', '#a967ea', '#e05fc0', '#f29a8c', '#c79bff', '#a6dccf', '#ff7b9c'] as const

const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const hexOf = (rgb: readonly number[]): string => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`

function steps(hex: string): string[] {
  const [r, g, b] = rgbOf(hex)
  const scale = (k: number, lift = 0): string => hexOf([r * k + lift, g * k + lift, b * k + lift * 1.4])
  return [scale(0.3, 6), scale(0.56), scale(0.8), scale(1), hexOf([r * 0.5 + 150, g * 0.5 + 150, b * 0.5 + 150])]
}

/* The shared marks: a war's front, the flame of a burning town, a scar of devastation, a ruin, a town by day, the two night lights (to the space age, then after), the dark outline under every glyph, the crown's gold and shadow, a cart's dust and a boat's wake, the dim grey of unclaimed land, then the city glyphs' colours by era (camps and villages, kingdoms to early modern, industrial, the space ages), then four greys for unclaimed land by its light, then the traffic marks (LB-133): a cart on a road, a boat on a sea lane, a moving light on the night side, an aircraft or a launch, and the dark outline round a mark; last the battle mark's disc and the embers of a fire, and the quiet roads and sea lanes by day and by night (LB-133: the network stays under the towns and the traffic). */
const MARK_HEX = ['#f03428', '#ff7a4a', '#2e2420', '#968c80', '#f4f0e4', '#ffc460', '#e6eeff', '#0a0c14', '#ffd27a', '#b8742c', '#c98a3c', '#7fb8d8', '#6a6a64', '#d8b27a', '#ece4d2', '#ffb27a', '#c8dcff', '#24262a', '#3c3e40', '#545450', '#7c7a74', '#fff0b8', '#d8fbff', '#ffcf70', '#bcd0f0', '#14110f', '#b81c1c', '#e8402c', '#75654f', '#544a44', '#41708f', '#20344c'] as const

/* The red of a war's front, for the legend. */
export const FRONT_HEX = MARK_HEX[0]

export const WORLD_INK_HEX: readonly string[] = [...COUNTRY_HEX.flatMap(steps), ...MARK_HEX]

const MARK_BASE = WORLD_INK_BASE + COUNTRY_COLOURS * COUNTRY_STEPS

export const WORLD_MARK = {
  front: MARK_BASE,
  frontHot: MARK_BASE + 1,
  scar: MARK_BASE + 2,
  ruin: MARK_BASE + 3,
  town: MARK_BASE + 4,
  night: MARK_BASE + 5,
  nightLate: MARK_BASE + 6,
  outline: MARK_BASE + 7,
  crown: MARK_BASE + 8,
  crownDark: MARK_BASE + 9,
  trafficDust: MARK_BASE + 10,
  trafficWake: MARK_BASE + 11,
  unclaimed: MARK_BASE + 12,
  traffic: MARK_BASE + 21,
  trafficSea: MARK_BASE + 22,
  trafficNight: MARK_BASE + 23,
  trafficAir: MARK_BASE + 24,
  trafficTail: MARK_BASE + 25,
  battle: MARK_BASE + 26,
  battleHot: MARK_BASE + 27,
  road: MARK_BASE + 28,
  roadNight: MARK_BASE + 29,
  lane: MARK_BASE + 30,
  laneNight: MARK_BASE + 31,
} as const

/* Unclaimed land in the Countries view, darkest to lightest: the ground's own brightness picks the step, so the relief and the night side still read under the grey. */
export const UNCLAIMED_INK = [MARK_BASE + 17, MARK_BASE + 18, MARK_BASE + 19, MARK_BASE + 12, MARK_BASE + 20] as const

/* A city glyph's colour by era group: camps and villages in thatch, kingdoms to the early modern age in stone, the industrial age in brick, the space ages in steel. */
export const ERA_INK = [MARK_BASE + 13, MARK_BASE + 13, MARK_BASE + 14, MARK_BASE + 14, MARK_BASE + 15, MARK_BASE + 16, MARK_BASE + 16, MARK_BASE + 16] as const

export function countryInk(colour: number, step: number): number {
  return WORLD_INK_BASE + (((colour % COUNTRY_COLOURS) + COUNTRY_COLOURS) % COUNTRY_COLOURS) * COUNTRY_STEPS + step
}

/* A country colour as CSS, for the card's pictograms and tips. */
export function countryHex(colour: number): string {
  return COUNTRY_HEX[((colour % COUNTRY_COLOURS) + COUNTRY_COLOURS) % COUNTRY_COLOURS]
}

/* Dev: what painting a home world's view costs, per globe kind (the close-up sprite, the card portrait). */
export interface PaintCost {
  paints: number
  ms: number
  max: number
  radius: number
}

export const WORLD_PAINT_COST: { close: PaintCost; portrait: PaintCost } = {
  close: { paints: 0, ms: 0, max: 0, radius: 0 },
  portrait: { paints: 0, ms: 0, max: 0, radius: 0 },
}

export function notePaintCost(cost: PaintCost, ms: number, radius: number): void {
  cost.paints++
  cost.ms += ms
  cost.max = Math.max(cost.max, ms)
  cost.radius = radius
}
