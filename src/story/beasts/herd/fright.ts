import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import type { Kind } from '../body/kind'
import { hash } from '../../base/math'
import { WARY } from './herd.constants'

/* What a herd may take fright at: where it is, how fast it goes, and how far off it is minded beside one who walks. */
export interface Threat {
  readonly at: Cell
  readonly speed: number
  readonly much: number
}

/* From how far this kind minds a thing: bold ones less than others, wary ones more. */
export function nerveOf({ quirk, seed }: Kind): number {
  const own = 1 + (hash(seed, 211) * 2 - 1) * WARY.varies
  return own * (quirk === 'bold' ? WARY.bold : quirk === 'keen' ? WARY.keen : 1)
}

/* How much a threat weighs on one who stands there: 1 and more sends it running, from `sees` on it looks up. */
export function dreadOf({ at, speed, much }: Threat, who: Cell, nerve: number): number {
  const pace = speed > 28 ? WARY.runs : speed < 4 ? WARY.still : 1
  return (WARY.flees * pace * nerve * much) / Math.max(1, apart(at, who))
}

/* Straight away from it. */
export const wayOff = (from: Cell, who: Cell): number => Math.atan2((who.row - from.row) / FORE, who.col - from.col)
