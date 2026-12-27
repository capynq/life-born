import type { Cell } from '../../land/here'
import { isPasture, stands, type Land } from './footing'
import type { Herd } from './herd'
import { pathOf, type Trail } from './trail'
import { letGo } from './ways'

/* All that is a herd's own on the ground: where they stand, where they live and where its fruit grows. */
export const placesOf = ({ all, root, home, fruit }: Herd): Cell[] => [...all, root ?? home, ...[...fruit.values()].filter((k) => k !== null)]

/* The ways it is on or looks for. */
export const trailsOf = ({ road, beasts }: Herd): Trail[] => [road, ...beasts.map((k) => k.trail)].filter((k) => k !== null)

/* The same place of the world is another of the ground under it now: whatever they are at goes on. `live`: what goes its own way there, however they look at it. */
export function carry(herd: Herd, by: Cell, live: readonly (Cell | null)[] = []): void {
  const { all, home, place, flight, next, road } = herd
  const maybe = [flight?.from, next?.place, ...all.flatMap((k) => [k.goal, k.refuge])]
  const paths = [road, ...all.map((k) => k.trail)].flatMap(pathOf)
  const own = new Set<Cell>([...placesOf(herd), home, place, ...paths, ...maybe.filter((k) => k !== null && k !== undefined)])
  own.forEach((cell) => {
    cell.col -= by.col
    cell.row -= by.row
  })
  for (const who of all) {
    if (who.heeds !== null && !own.has(who.heeds) && !live.includes(who.heeds)) {
      who.heeds = { col: who.heeds.col - by.col, row: who.heeds.row - by.row }
    }
  }
}

/* No way it knew or looked for holds. */
export function halts(herd: Herd): void {
  herd.next = null
  herd.road = null
  letGo(herd.beasts)
}

/* On a ground its home does not lie on it lives where it is, till it can go home. */
export function roots(herd: Herd, land: Land): void {
  if (herd.beasts.length === 0) {
    return
  }
  const own = herd.root ?? herd.home
  const goes = herd.place === herd.home
  const isHome = isPasture(land, own)
  herd.home = isHome ? own : herd.about(land)
  herd.root = isHome ? null : own
  if (goes || !stands(land, herd.place)) {
    herd.place = herd.home
    herd.drinks = false
  }
}
