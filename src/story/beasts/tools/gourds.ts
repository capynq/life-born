import { hash, TAU } from '../../base/math'
import type { Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../../village/lay/lie'
import type { Beasts } from '../beasts'
import { isPasture } from '../herd/footing'
import type { Kept } from './kept'
import { GOURDS, KEPT } from './tools.constants'

const isOurs = (id: number): boolean => id >= KEPT.gourd && id < KEPT.dug

/* The fruit that grows round the pasture of each herd. `ripe`: so many years went by that what was taken has grown again; not what he still bears or has laid down there, or there would be two of it. */
export function grows({ yard, finds }: Bench, { herds, land }: Beasts, kept: Kept, { ripe, bears }: { ripe: boolean; bears: number | null }): void {
  const { things, key } = yard
  if (key === null) {
    return
  }
  yard.things = things.filter((k) => !isOurs(k.id) || k.laid === true)
  const clear = (at: Cell): boolean => isPasture(land, at) && yard.things.every((k) => apart(k, at) > GOURDS.clear)
  for (const herd of herds) {
    for (let k = 0; k < GOURDS.many; k++) {
      const id = kept.idOf(KEPT.gourd, herd, k)
      if (id === bears || yard.things.some((q) => q.id === id)) {
        continue
      }
      if (ripe) {
        finds.back(key, id)
      }
      if (finds.gone(key, id)) {
        continue
      }
      for (let n = 0; n < GOURDS.tries; n++) {
        const s = herd.kind.seed + k * 97 + n * 13
        const a = hash(s, 241) * TAU
        const far = GOURDS.near + hash(s, 242) * (GOURDS.far - GOURDS.near)
        const at = offBy(herd.home, Math.cos(a) * far, Math.sin(a) * far)
        if (clear(at)) {
          yard.things.push({ kind: 'gourd', shape: 0, id, col: Math.round(at.col), row: Math.round(at.row), air: null })
          break
        }
      }
    }
  }
}
