import type { Item } from '../../hands/things/load'
import { KEPT } from './roles.constants'

/* What a gift makes of the one who takes it: iron a smith, water one who carries it, green things a gardener. */
export type Role = 'smith' | 'carrier' | 'gardener'

/* Who of a village is what, by their `id` there. It stays in the family: whoever is born to that place in later ages is the same. */
export type Kin = Readonly<Record<string, Role>>

/* A gift, whom it was given to and what it made of them. */
export interface Kept {
  item: Item
  by: number
  role: Role
}

export const countOf = (kin: Kin, role: Role): number => Object.values(kin).filter((k) => k === role).length

/* So many of each has a village of so many houses. */
export const roomFor = (huts: number): number => 1 + Math.floor(huts / KEPT.huts)

const MAKES: Partial<Record<Item['kind'], readonly Role[]>> = { iron: ['smith'], water: ['carrier'], green: ['carrier', 'gardener'] }

/* Whether they have any use for such a thing. */
export const isGift = ({ kind }: Pick<Item, 'kind'>): boolean => MAKES[kind] !== undefined

/* What a thing would make of someone there; `count` tells how many of each live there. Where people live there is life in all water, so nobody can bring them any without it: that makes one of both, whichever they have fewer of. */
export function roleFor(kind: Item['kind'], count: (role: Role) => number, huts: number): Role | null {
  let least = roomFor(huts)
  let best: Role | null = null
  for (const role of MAKES[kind] ?? []) {
    const n = count(role)
    if (n < least) {
      best = role
      least = n
    }
  }
  return best
}
