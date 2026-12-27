import type { Cell } from '../../land/here'
import type { GroundKey } from '../finds'
import type { Thing } from './load'
import { lieOn } from './lieOn'

/* From this number on a piece of iron is one and the same on its whole world: what fell near a village, and the stones of the scars. */
export const STREWN_ID = 1000

/* From here on the numbers of the beasts and their fruit: one on their world like all from `STREWN_ID` on, but no iron. */
export const BEASTLY = 1e13

export const isWorldly = (id: number): boolean => id >= STREWN_ID
export const isStrewn = (id: number): boolean => isWorldly(id) && id < BEASTLY

/* Past all other numbers: the loose lumps of a ground, so many numbers for each spot. */
const LOOSE = { from: 1e12, each: 16 } as const
export const looseId = (spot: number, k: number): number => LOOSE.from + spot * LOOSE.each + k
export const isLoose = (id: number): boolean => id >= LOOSE.from && id < BEASTLY

/* Where such a piece lies: its place on the ground it was laid on. */
export interface Lying extends GroundKey, Cell {
  id: number
  shape: number
  laid?: true
  whole?: true
}

type World = Pick<GroundKey, 'sysId' | 'slot' | 'moon'>

const isOf = (k: World, { sysId, slot, moon }: World): boolean => k.sysId === sysId && k.slot === slot && k.moon === moon

/* One place on its world for each of them, whichever ground it is seen from, until he takes it. */
export class Strewn {
  private readonly list: Lying[]

  constructor(kept: readonly Lying[] = []) {
    this.list = kept.map((k) => ({ ...k }))
  }

  /* Undefined while there is none. A loose lump he never moved is found again where it was. */
  get state(): Lying[] | undefined {
    const kept = this.list.filter((k) => !isLoose(k.id) || k.laid === true || k.whole === true)
    return kept.length === 0 ? undefined : kept.map((k) => ({ ...k }))
  }

  has(world: World, id: number): boolean {
    return this.list.some((k) => k.id === id && isOf(k, world))
  }

  put({ sysId, slot, moon, spot }: GroundKey, { id, shape, col, row, laid, whole }: Thing): void {
    this.drop({ sysId, slot, moon }, id)
    this.list.push({ sysId, slot, moon, spot, id, shape, col, row, ...(laid === true ? { laid } : {}), ...(whole === true ? { whole } : {}) })
  }

  drop(world: World, id: number): void {
    const n = this.list.findIndex((k) => k.id === id && isOf(k, world))
    if (n >= 0) {
      this.list.splice(n, 1)
    }
  }

  /* Those that lie on a ground. */
  on(key: GroundKey): Thing[] {
    return this.list.filter((k) => isOf(k, key)).flatMap(({ id, shape, laid, whole, spot, ...at }) => {
      const here = lieOn(spot, at, key.spot)
      return here === null ? [] : [{ kind: 'iron' as const, ...here, id, shape, air: null, ...(laid === undefined ? {} : { laid }), ...(whole === undefined ? {} : { whole }) }]
    })
  }
}
