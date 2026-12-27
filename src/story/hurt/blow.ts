import { clamp, mix } from '../base/math'
import type { Hands } from '../hands/hands'
import type { Thing } from '../hands/things/load'
import { felled } from '../rod/felled'
import { DASH, HARD, type Cause } from './hurt.constants'

/* The one place every blow to him on a ground comes through, whatever struck him. `fell`: what it has knocked out of his arms. */
export function blow(hands: Hands, cause: Cause, much: number, fell: Thing | null = null): void {
  if (hands.bench.needs.hurts.struck(cause, much) || fell !== null) {
    hands.fell = fell
  }
}

/* Lightning, or a spark that leapt on to him, goes through him. */
export function struckBy(hands: Hands, much: number): void {
  const fell = felled(hands, much)
  blow(hands, 'bolt', mix(HARD.spark, HARD.bolt, clamp(much)), fell)
}

/* On the line he comes against the ground or a wall so fast: hard enough, and it leaves a mark. */
export function dashes(hands: Hands, cause: 'fall' | 'wall', fast: number): void {
  const from = cause === 'wall' ? DASH.wall : DASH.lands
  if (fast >= from) {
    blow(hands, cause, mix(DASH.least, DASH.hard, clamp((fast - from) / (DASH.most - from))))
  }
}
