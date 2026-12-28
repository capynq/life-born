import type { RigPrep } from '../../render/closeBodyRig'
import type { PlanetClass } from '../../systems/types'
import type { GlobeClient } from '../globes/globeClient'
import { rungOf } from '../land/ground/groundWorld'
import { TELL } from '../scan/space/space.constants'
import { tellOf, WET } from '../scan/space/tells'
import type { World } from '../system/storySystem'
import type { Told } from './told'

/* One sees from afar that there is nothing to find out. */
const PLAIN: ReadonlySet<PlanetClass> = new Set(['lava', 'greenhouse', 'barren'])

/* A world he may find something on: a planet with a ground that is neither burnt nor bare. */
export const isWorthy = (gas: number, cls: PlanetClass): boolean => gas === 0 && !PLAIN.has(cls)
export const isWorth = (w: Pick<World, 'gas' | 'cls' | 'moon'>): boolean => w.moon < 0 && isWorthy(w.gas, w.cls)

type Sort = Pick<World, 'gas' | 'cls' | 'moon'>

/* The open water on the map of a world, null while that is still to come. */
export const lakesOf = (globes: Pick<GlobeClient, 'placesOn' | 'turnOf'>, id: number): boolean | null => (globes.turnOf(id) === null ? null : globes.placesOn(id).some((k) => k.kind === 'water'))

/* Whether a world has open water: the one answer of her light, of the star map and of his wish. Seas are blue from afar; any other may still have `lakes`, which are only known from its own map (`lakesOf`), and what lives there may live under ice. Null: nobody can know yet. */
export function waterOf({ gas, cls, moon }: Sort, lakes: boolean | null): boolean | null {
  if (gas > 0) {
    return false
  }
  return (moon < 0 && WET.has(cls)) || (lakes ?? (moon < 0 && !PLAIN.has(cls) ? null : false))
}

/* What her light tells of a world. `house`: people live there. */
export function toldOf(w: Sort, prep: RigPrep, house: boolean, lakes: boolean | null): Told {
  const tell = tellOf(w, prep)
  return { water: waterOf(w, lakes), leaf: tell === TELL.life || (house && rungOf(prep) > 0), house, more: tell === TELL.gas ? 'gas' : tell === TELL.iron ? 'iron' : null }
}
