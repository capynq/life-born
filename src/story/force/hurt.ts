import type { Blow, By } from './force'
import { HURT } from './force.constants'

/* What a blow left on a living one. It heals with time. */
export interface Hurt {
  /* Seconds before he gets up. */
  down: number
  /* 0 whole to 1 the worst. */
  pain: number
  /* Who did it: once anybody but the world had a part in it, he. */
  by: By
  /* He struck by hand: more than what a blow that was sent on did. */
  meant?: true
}

/* By hand, by one who is not the world: a wind-up went before it. */
export const isMeant = ({ by, hop }: Blow): boolean => by !== 'world' && hop === undefined

/* A push and a shock knock over and no more; heat burns. */
export function hurtBy(was: Hurt | undefined, blow: Blow, dt: number): Hurt {
  const { force, strength, by } = blow
  const hurt = was ?? { down: 0, pain: 0, by }
  if (force === 'push' || force === 'shock') {
    hurt.down = HURT.down
  } else {
    hurt.pain = Math.min(1, hurt.pain + strength * HURT.burn * dt)
  }
  hurt.by = by === 'world' ? hurt.by : by
  if (isMeant(blow)) {
    hurt.meant = true
  }
  return hurt
}

/* Undefined: he is whole again. */
export function healed(hurt: Hurt, dt: number): Hurt | undefined {
  hurt.down = Math.max(0, hurt.down - dt)
  hurt.pain = Math.max(0, hurt.pain - dt / HURT.heals)
  return hurt.down > 0 || hurt.pain > 0 ? hurt : undefined
}
