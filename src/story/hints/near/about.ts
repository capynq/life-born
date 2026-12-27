import { ANSWER } from '../../dash/answer/answer.constants'
import type { Needs } from '../../flight/needs'
import type { Item, Load } from '../../hands/things/load'
import type { LandScene } from '../../land/landScene'
import type { Cell } from '../../land/here'
import type { Lore } from '../../lore/lore'
import { apart } from '../../village/lay/lie'
import type { Taker } from '../../village/meet/offer'
import { mendsFirst } from '../../wish/firstMending'
import type { Body } from './clear'
import { GROUND_CUE, NEEDY } from '../hints.constants'

/* Below this she has next to nothing left; while he mends her for the first time that is not before it is all but gone. */
export const needyOf = (lore: Pick<Lore, 'times'>, needs: Pick<Needs, 'hurt'>): number => (mendsFirst(lore, needs) ? ANSWER.last : NEEDY)

export const gasps = ({ ports: { needs, finds: { lore } } }: LandScene): boolean => needs.air < needyOf(lore, needs)

/* The nearest of those who live here, if one is near. */
export function villagerBy({ villages, afoot }: LandScene): Cell | null {
  const near = villages.folk.all.filter((k) => !k.hidden && apart(k, afoot.pilot) < GROUND_CUE.near)
  return near.reduce<Cell | null>((best, k) => (best === null || apart(k, afoot.pilot) < apart(best, afoot.pilot) ? k : best), null)
}

/* The one who waits for what he bears; from farther off the nearest it could make someone of. */
export const takerOf = ({ villages: { folk }, afoot: { pilot } }: LandScene, item: Item): Taker | null => folk.waits(item) ?? folk.wouldTake(item, pilot, GROUND_CUE.near)

/* He himself, and the one of the others he has to do with. */
export function bodiesOf(land: LandScene): Body[] {
  const { here, afoot: { pilot }, works: { hands: { held } } } = land
  const body = (at: Cell, half: number, high: number): Body => ({ x: here.x(at.col), y: here.y(at.row, at.col) + 2, half, high })
  const { half, high, laden } = GROUND_CUE.body
  const who = held.item === null ? villagerBy(land) : (takerOf(land, held.item)?.at ?? villagerBy(land))
  return [body(pilot, half, held.item === null ? high : laden), ...(who === null ? [] : [body(who, GROUND_CUE.other.half, GROUND_CUE.other.high)])]
}

/* It has just left his hands and falls to the ground, given to nobody. */
export function isLaid({ works }: LandScene, kind: Load): boolean {
  const last = works.bench.yard.things.at(-1)
  return last !== undefined && last.kind === kind && last.air !== null && last.given !== true
}

/* What lies about nearest to a place, but for what those who live here laid down. */
export function nearestThing({ works, villages }: LandScene, from: Cell, within: number = GROUND_CUE.near, fits: (k: Cell & { kind: Load }) => boolean = () => true): (Cell & { kind: Load }) | null {
  let best = within
  let out: (Cell & { kind: Load }) | null = null
  for (const k of works.bench.yard.things) {
    const d = apart(k, from)
    if (d < best && k.air === null && fits(k) && !(k.laid === true && villages.folk.among(k))) {
      best = d
      out = k
    }
  }
  return out
}
