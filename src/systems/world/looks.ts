import type { Country, WorldState } from './types'

/* What the page needs of a country to paint and name it once the sim's country table is gone (LB-132 slice B): its id, its palette slot, the name roots (its own and a union's partner), its form and whether it was open. One short row of small integers per country; the rows are kept on a world cut down to its log and pictures and shipped with the look-back answer. A name's size words come from the snapshot (how many regions the country held then), so the table holds no counts. */
export const LOOK_NAMES = ['id', 'colour', 'root', 'partner', 'form', 'open'] as const satisfies readonly (keyof Country)[]
export const LOOK_COLUMNS = LOOK_NAMES.length

export function lookOf(c: Country): number[] {
  return [c.id, c.colour, c.root, c.partner, c.form, c.open >= 0.5 ? 1 : 0]
}

/* The rows of a world: the kept ones once it was cut down (compactWorld), else read from its countries. */
export function looksOf(world: Pick<WorldState, 'countries' | 'looks'>): number[][] {
  return world.looks ?? world.countries.map(lookOf)
}

/* A country as the page paints and names it from a row: the fields a row does not hold stand at neutral values, and `regions` is the caller's (a snapshot's count). */
export function countryOfLook(row: readonly number[], regions: number): Country {
  const [id, colour, root, partner, form, open] = row
  return { id, parent: -1, founded: -1, ended: -1, cause: 0, root, aggr: 0, open, capital: -1, colour, strength: 0, regions, form, partner }
}
