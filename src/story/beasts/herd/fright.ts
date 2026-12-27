import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import type { Kind } from '../body/kind'
import type { Beast } from './beast'
import { hash } from '../../base/math'
import { WARY, WINS } from './herd.constants'

/* What a herd may take fright at: where it is, how fast it goes, and how far off it is minded beside one who walks. */
export interface Threat {
  readonly at: Cell
  readonly speed: number
  readonly much: number
  /* The way it goes, over the ground: what goes away is minded no more than what stands. */
  readonly way?: { readonly x: number; readonly y: number }
  /* It is he: one that knows him does not mind. */
  readonly him?: true
  /* It hunts them: they draw together, and one that knows him stands its ground. */
  readonly foe?: true
}

/* From how far this kind minds a thing: bold ones less than others, wary ones more. */
export function nerveOf({ quirk, seed }: Kind): number {
  const own = 1 + (hash(seed, 211) * 2 - 1) * WARY.varies
  return own * (quirk === 'bold' ? WARY.bold : quirk === 'keen' ? WARY.keen : 1)
}

/* How much a threat weighs on one who stands there: 1 and more sends it running, from `sees` on it looks up. */
export function dreadOf({ at, speed, much, him, foe, way }: Threat, who: Beast, nerve: number): number {
  if (who.led !== null || ((him === true || foe === true) && who.tame)) {
    return 0
  }
  const leaves = way !== undefined && way.x * (who.col - at.col) + (way.y * (who.row - at.row)) / FORE < 0
  const pace = leaves ? WARY.still : speed > 28 ? WARY.runs : speed < 4 ? WARY.still : 1
  return (WARY.flees * pace * nerve * much) / Math.max(1, apart(at, who))
}

/* Straight away from it. */
export const wayOff = (from: Cell, who: Cell): number => Math.atan2((who.row - from.row) / FORE, who.col - from.col)

/* How used a herd is to him for good, by those he fed. */
export const trustOf = (beasts: readonly Beast[]): number => Math.min(1, beasts.reduce((a, k) => a + k.fed, 0) * WINS.each)
