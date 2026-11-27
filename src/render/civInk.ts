/* The civ inks (LB-9 C4, LB-124): CIV_HUES hues kept out of the stars' band (the star palette runs from deep red at 0 degrees through orange and yellow to pale at 48, and the blue stars are near white), so a civ never melts into a core: HUE_DEG, map6, green through teal, sky, blue and violet to magenta, about 30 degrees apart, few enough that a galaxy's civs can be told apart by hue. The globe's three muted inks per hue come first (tint, shade, line); the map's four bold inks per hue follow (fill, wash, edge, route), then the shared map inks (MAP_INK). All sit after the art palette (from INK_BASE), so the colour searches over PALETTE_SIZE never pick them. */
export const INK_BASE = 49
export const CIV_HUES = 8
const INKS_PER_HUE = 3
const HUE_DEG = [125, 152, 176, 198, 220, 248, 280, 315] as const

const TINT = { s: 0.3, l: 0.34 }
const SHADE = { s: 0.26, l: 0.44 }
const LINE = { s: 0.32, l: 0.58 }

function channel(p: number, q: number, t: number): number {
  const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t
  if (u < 1 / 6) {
    return p + (q - p) * 6 * u
  }
  if (u < 1 / 2) {
    return q
  }
  if (u < 2 / 3) {
    return p + (q - p) * (2 / 3 - u) * 6
  }
  return p
}

function hex(h: number, s: number, l: number): string {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const byte = (v: number): string => Math.round(v * 255).toString(16).padStart(2, '0')
  return `#${byte(channel(p, q, h + 1 / 3))}${byte(channel(p, q, h))}${byte(channel(p, q, h - 1 / 3))}`
}

const MAP = { s: 0.62, l: 0.58 }
const WASH = { s: 0.5, l: 0.16 }
const EDGE = { s: 0.75, l: 0.8 }
const ROUTE = { s: 0.66, l: 0.68 }
const MAP_INKS_PER_HUE = 4
/* Each hue's map inks sit darker or lighter by MAP_LIFT (HUE_LIFT, chosen to keep every pair of fills and every fill and a star colour far apart as the eye sees them). */
const MAP_LIFT = 0.16
const HUE_LIFT = [-1, -1, -1, -1, -1, -1, 1, -1] as const

const hueOfIndex = (k: number): number => HUE_DEG[k] / 360

/* The shared map inks: the contact front's alarm and hatch, an ended civ's grey and its dotted edge, the capital crown's two golds, a ship's white, and shared ground's fill, edge and wash (a cool grey, so it reads as no one civ's). */
const SHARED_HEX = ['#ff7a6b', '#ffecdc', '#4a4d5c', '#9a9cab', '#ffd27a', '#ff9f43', '#f2f6ff', '#76819e', '#cfd6e6', '#161a26'] as const

function inks(): string[] {
  const out: string[] = []
  for (let k = 0; k < CIV_HUES; k++) {
    const h = hueOfIndex(k)
    out.push(hex(h, TINT.s, TINT.l), hex(h, SHADE.s, SHADE.l), hex(h, LINE.s, LINE.l))
  }
  for (let k = 0; k < CIV_HUES; k++) {
    const h = hueOfIndex(k)
    const lift = HUE_LIFT[k] * MAP_LIFT
    out.push(hex(h, MAP.s, MAP.l + lift), hex(h, WASH.s, WASH.l), hex(h, EDGE.s, EDGE.l + lift * 0.6), hex(h, ROUTE.s, ROUTE.l + lift * 0.8))
  }
  out.push(...SHARED_HEX)
  return out
}

export const CIV_INK_HEX: readonly string[] = inks()
export const INK_COUNT = CIV_INK_HEX.length
export const MAP_BASE = INK_BASE + CIV_HUES * INKS_PER_HUE
const SHARED_BASE = MAP_BASE + CIV_HUES * MAP_INKS_PER_HUE
export const MAP_INK = { front: SHARED_BASE, hatch: SHARED_BASE + 1, ended: SHARED_BASE + 2, endedEdge: SHARED_BASE + 3, crown: SHARED_BASE + 4, crownDark: SHARED_BASE + 5, ship: SHARED_BASE + 6, shared: SHARED_BASE + 7, sharedEdge: SHARED_BASE + 8, sharedWash: SHARED_BASE + 9 } as const

export function fillInk(hue: number): number {
  return MAP_BASE + hue * MAP_INKS_PER_HUE
}

export function washInk(hue: number): number {
  return MAP_BASE + hue * MAP_INKS_PER_HUE + 1
}

export function edgeInk(hue: number): number {
  return MAP_BASE + hue * MAP_INKS_PER_HUE + 2
}

export function routeInk(hue: number): number {
  return MAP_BASE + hue * MAP_INKS_PER_HUE + 3
}

/* A hue's map colour as CSS hex, for the banners and the rail. */
export function hueHex(hue: number): string {
  return CIV_INK_HEX[fillInk(hue) - INK_BASE]
}

export function hueEdgeHex(hue: number): string {
  return CIV_INK_HEX[edgeInk(hue) - INK_BASE]
}

export const ENDED_HEX = SHARED_HEX[3]
export const SHARED_GROUND_HEX = SHARED_HEX[8]

export function tintInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE
}

export function shadeInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE + 1
}

export function lineInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE + 2
}

/* The order free hues are handed out in: bit-reversed, so the first few civs on screen sit far apart on the wheel. */
export const HUE_ORDER: readonly number[] = [0, 4, 2, 6, 1, 5, 3, 7]
