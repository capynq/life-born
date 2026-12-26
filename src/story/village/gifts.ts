import type { Kept, Kin } from './roles/role'
import type { Hamlet, People } from './village'

/* Who became what in the villages that ever had anything of him before the last sleep, by `keyOf`. A record is never changed, only put in the place of another. */
export type Given = Readonly<Record<string, Kin>>

export const NOTHING: Given = {}

export const keyOf = ({ seed }: Pick<People, 'seed'>, { id }: Pick<Hamlet, 'id'>): string => `${seed}:${id}`

/* What was given since the last sleep, by `keyOf`: each of these can still be asked for. */
export type Fresh = Readonly<Record<string, readonly Kept[]>>

/* How many times a village has thanked him since the last sleep. */
export interface Tally {
  brought: number
}

const copyOf = (all: readonly Kept[]): Kept[] => all.map((k) => ({ ...k, item: { ...k.item } }))
const kinOf = (all: readonly Kept[]): Kin => Object.fromEntries(all.map((k) => [k.by, k.role]))

export const withKin = (given: Given, key: string, more: Kin): Given => ({ ...given, [key]: { ...given[key], ...more } })

/* All that villages were given: who has long been what, and who has become it since the last sleep. It counts from the moment one of them takes it. */
export class Giftbook {
  given: Given
  private readonly fresh: Map<string, Kept[]>
  private readonly thanks: Map<string, Tally>

  constructor(given: Given = NOTHING, fresh: Fresh = {}, thanked: Readonly<Record<string, number>> = {}) {
    this.given = given
    this.fresh = new Map(Object.entries(fresh).map(([key, all]) => [key, copyOf(all)]))
    this.thanks = new Map(Object.entries(thanked).map(([key, brought]) => [key, { brought }]))
  }

  /* What a village had of him since he last slept, the oldest first. The village itself adds to it and takes away. */
  freshOf(key: string): Kept[] {
    const known = this.fresh.get(key) ?? []
    this.fresh.set(key, known)
    return known
  }

  /* The village itself counts on in it. */
  tallyOf(key: string): Tally {
    const known = this.thanks.get(key) ?? { brought: 0 }
    this.thanks.set(key, known)
    return known
  }

  /* Who is what there today. */
  kin(key: string): Kin {
    return { ...this.given[key], ...kinOf(this.fresh.get(key) ?? []) }
  }

  /* What a save keeps of it: nothing where there is nothing. */
  get state(): { given?: Given; fresh?: Fresh; thanked?: Readonly<Record<string, number>> } {
    const some = [...this.fresh].filter(([, all]) => all.length > 0)
    const thanked = [...this.thanks].filter(([, { brought }]) => brought > 0)
    return {
      ...(this.given === NOTHING ? {} : { given: this.given }),
      ...(some.length === 0 ? {} : { fresh: Object.fromEntries(some.map(([key, all]) => [key, copyOf(all)])) }),
      ...(thanked.length === 0 ? {} : { thanked: Object.fromEntries(thanked.map(([key, { brought }]) => [key, brought])) }),
    }
  }

  /* Ages go by: what they became is in the family, and the places show it. */
  age(): void {
    for (const [key, all] of this.fresh) {
      this.given = all.length === 0 ? this.given : withKin(this.given, key, kinOf(all))
      all.length = 0
    }
    for (const tally of this.thanks.values()) {
      tally.brought = 0
    }
  }
}
