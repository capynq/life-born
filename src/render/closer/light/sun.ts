import { clamp, mix, smoothstep } from '../land/noise'

/* Where the light comes from, in ground axes (x right, y toward the viewer, z up), and what colour it and the sky have. */
export interface Sun {
  x: number
  y: number
  z: number
  /* The colour of the light itself, and of the sky in the shade: on what lies flat, and on what stands. */
  beam: readonly [number, number, number]
  sky: readonly [number, number, number]
  /* How far the lamps are lit, 0 by day to 1 at night, and the colour of their light. */
  lamps: number
  lamp: Rgb
}

export type Rgb = readonly [number, number, number]

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/* The day's course by the height of the star (the sine of its angle): its light goes from white to gold to red, the sky's from pale to blue, and at night starlight from high on the same side keeps the shapes. */
const NOON: Rgb = [0.52, 0.48, 0.4]
const GOLD: Rgb = [0.8, 0.54, 0.28]
const RED: Rgb = [0.66, 0.33, 0.2]
const STARS: Rgb = [0.115, 0.155, 0.25]
const SKY_NOON: Rgb = [0.55, 0.59, 0.68]
const SKY_GOLD: Rgb = [0.47, 0.45, 0.55]
const SKY_RED: Rgb = [0.31, 0.28, 0.44]
const SKY_NIGHT: Rgb = [0.135, 0.172, 0.305]
/* A lamp's light on what it falls on, at full night. */
const LAMP: Rgb = [0.68, 0.45, 0.2]

/* The lowest the light is ever drawn from: below it shadows would run right across the picture. */
const LOWEST = 0.2

/* A light from beyond the town would leave every wall we see in the shade: only so much of its way over the ground may point from there. Left and right stay as they are. */
const BEHIND = 0.12

/* `side` is the way the star lies over the ground (radians, 0 right, a quarter turn toward the viewer), `up` the sine of its height: below 0 it has set. `tint` is the star's own colour. */
export function sunAt(side: number, up: number, tint: Rgb = [1, 1, 1]): Sun {
  const night = 1 - smoothstep(-0.2, 0.02, up)
  const z = night > 0.5 ? 0.62 : clamp(up, LOWEST, 0.86)
  const flat = Math.sqrt(1 - z * z)
  const low = 1 - smoothstep(0.1, 0.52, up)
  const set = 1 - smoothstep(-0.05, 0.16, up)
  const day = blend(blend(NOON, GOLD, low), RED, set)
  const sky = blend(blend(blend(SKY_NOON, SKY_GOLD, low), SKY_RED, set), SKY_NIGHT, night)
  const beam = night > 0.5 ? blend([0, 0, 0], STARS, (night - 0.5) * 2) : blend(day, [0, 0, 0], night * 2)
  const y = Math.sin(side) < 0 ? Math.sin(side) * BEHIND : Math.sin(side) * 0.8
  const x = (Math.cos(side) < 0 ? -1 : 1) * Math.sqrt(1 - y * y)
  return { x: x * flat, y: y * flat, z, beam: [beam[0] * tint[0], beam[1] * tint[1], beam[2] * tint[2]], sky, lamp: LAMP, lamps: 1 - smoothstep(-0.12, 0.14, up) }
}
