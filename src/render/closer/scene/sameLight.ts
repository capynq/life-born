import type { Light } from '../bake/ask'

/* Steps a light moves in: the star's way round and height, and the turn of the year. */
const SIDE_STEP = Math.PI / 60
const UP_STEP = 0.02
const YEAR_STEP = 1 / 24

const near = (a: number, b: number, step: number): boolean => Math.abs(a - b) < step

export function sameLight(a: Light, b: Light): boolean {
  return a.ink === b.ink && a.rock === b.rock && a.tint === b.tint && near(Math.cos(a.side), Math.cos(b.side), SIDE_STEP) && near(Math.sin(a.side), Math.sin(b.side), SIDE_STEP) && near(a.up, b.up, UP_STEP) && near(a.season, b.season, YEAR_STEP) && near(a.turns, b.turns, YEAR_STEP)
}
