import type { Item, Thing } from '../../src/story/hands/things/load'
import type { Neighbours } from '../../src/story/hands/bench'
import type { Guests } from '../../src/story/village/folk/day/day'
import type { Kept, Kin, Role } from '../../src/story/village/roles/role'

/* Ground where no one lives. */
export const noFolk = (): Neighbours => ({ at: () => null, owed: () => null, ask: () => undefined, refuse: () => undefined, among: () => false, beside: () => false, owedBy: () => null, waiting: () => null, take: () => null, flying: () => [] })

/* So many of each craft, `from` the first of them on. */
export function kinOf(some: Partial<Record<Role, number>>, from = 0): Kin {
  let id = from
  const kin: Record<string, Role> = {}
  for (const role of ['smith', 'carrier', 'gardener'] as const) {
    for (let k = 0; k < (some[role] ?? 0); k++) {
      kin[id++] = role
    }
  }
  return kin
}

const THING: Record<Role, Item['kind']> = { smith: 'iron', carrier: 'water', gardener: 'green' }
export const keptOf = (role: Role, by: number, id = -1): Kept => ({ item: { kind: THING[role], shape: 0, id }, by, role })

/* What lies about, and what they lay before him. */
export function tableOf(laid: Thing[] = []) {
  const given: Item[] = []
  const table: Guests['table'] = { laid, take: (k) => laid.splice(laid.indexOf(k), 1)[0], give: (item) => void given.push(item), forget: () => void laid.splice(0) }
  return { given, table }
}

/* No one has come, and she stands `ship`. */
export const guestsOf = (ship: Guests['ship'], more: Partial<Guests> = {}): Guests => ({ ship, aloft: false, pilot: null, table: tableOf().table, bears: null, aims: null, ...more })
