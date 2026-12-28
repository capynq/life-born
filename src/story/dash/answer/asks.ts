import type { Need, Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import type { Load } from '../../hands/things/load'
import { ANSWER } from './answer.constants'
import { fills } from './fills'

export type Told = Need | 'clock'

/* What is asked about: a gauge, and of her hull one part. */
export interface Asked {
  of: Told
  part: Part | null
  /* A plate lies set on the part: it is the welding that helps. */
  weld?: boolean
}

/* Whether it needs what would help it. */
export const wantsOf = (n: Needs, need: Need): boolean => (need === 'hull' ? PARTS.some((k) => n.hurt(k)) : n[need] < ANSWER.low)

/* All one can ask her about, one after the other: her gauges, and each part that is hurt; not what he `bears` the help for. */
const asksOf = (n: Needs, bears: Load | null): Asked[] => {
  const hurt = PARTS.filter((k) => n.hurt(k))
  return [{ of: 'fuel' as const, part: null }, ...(hurt.length === 0 ? [null] : hurt).map((part) => ({ of: 'hull' as const, part })), { of: 'air' as const, part: null }, { of: 'clock' as const, part: null }].filter(({ of }) => of === 'clock' || !(wantsOf(n, of) && fills(bears, of)))
}

/* The next to ask about after `now`; after the last there is none. */
export function nextOf(n: Needs, now: Asked | null, bears: Load | null = null): Asked | null {
  const all = asksOf(n, bears)
  const at = now === null ? -1 : all.findIndex((k) => k.of === now.of && k.part === now.part)
  return all.at(at + 1) ?? null
}

/* What the key opens first: the tank that is lowest, then a part that is hurt, else the first of all. */
export function firstOf(n: Needs, bears: Load | null = null): Asked {
  const [first, ...rest] = asksOf(n, bears)
  const level = ({ of }: Asked): number => (of === 'clock' || !wantsOf(n, of) ? 2 : of === 'hull' ? 1 : n[of])
  return rest.reduce((k, next) => (level(next) < level(k) ? next : k), first)
}
