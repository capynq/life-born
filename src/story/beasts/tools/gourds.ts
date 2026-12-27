import { hash, TAU } from '../../base/math'
import type { Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import { inHomes } from '../../village/homes'
import { apart, offBy } from '../../village/lay/lie'
import type { Beasts } from '../beasts'
import { isPasture } from '../herd/footing'
import type { Herd } from '../herd/herd'
import type { Kept } from './kept'
import { GOURDS, KEPT } from './tools.constants'

const isOurs = (id: number): boolean => id >= KEPT.gourd && id < KEPT.dug

/* Where one grows by the pasture of its herd: null where there is no room for it. */
function bed({ kind, home }: Herd, k: number, clear: (at: Cell) => boolean): Cell | null {
  for (let n = 0; n < GOURDS.tries; n++) {
    const s = kind.seed + k * 97 + n * 13
    const a = hash(s, 241) * TAU
    const far = GOURDS.near + hash(s, 242) * (GOURDS.far - GOURDS.near)
    const at = offBy(home, Math.cos(a) * far, Math.sin(a) * far)
    if (clear(at)) {
      return { col: Math.round(at.col), row: Math.round(at.row) }
    }
  }
  return null
}

/* The fruit that grows round the pasture of each herd. `ripe`: by the herds of these spots so many years went by that what was taken has grown again. `isKept`: he still bears it or has laid it down elsewhere, and there would be two of it. */
export function grows({ yard, finds, here }: Bench, { herds, land }: Beasts, kept: Kept, { ripe, isKept }: { ripe: ReadonlySet<number>; isKept: (id: number) => boolean }): void {
  const { things, key } = yard
  if (key === null) {
    return
  }
  yard.things = things.filter((k) => !isOurs(k.id) || k.laid === true)
  const clear = (at: Cell): boolean => isPasture(land, at) && yard.things.every((k) => apart(k, at) > GOURDS.clear)
  for (const herd of herds) {
    for (let k = 0; k < GOURDS.many; k++) {
      const id = kept.idOf(KEPT.gourd, herd, k)
      if (isKept(id) || yard.things.some((q) => q.id === id)) {
        continue
      }
      if (ripe.has(herd.spot)) {
        finds.frees(key, id)
      }
      if (finds.gone(key, id)) {
        continue
      }
      const was = herd.fruit.get(k)
      if (was === null || (was !== undefined && here.at(was.col, was.row) < 0)) {
        continue
      }
      const at = was !== undefined && here.wet(was.col, was.row) === 0 && !inHomes(here.ground?.hamlets ?? [], was) ? was : bed(herd, k, clear)
      herd.fruit.set(k, at)
      if (at !== null) {
        yard.things.push({ kind: 'gourd', shape: 0, id, ...at, air: null })
      }
    }
  }
}
