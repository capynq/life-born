import { hash } from '../../base/math'
import type { Plate } from '../../station/look/plate'
import { CRUMB, ORE } from '../belt.constants'
import { rimAt, widest, type Form } from './rim'
import { STONE } from './look.constants'

/* A piece of it: dark stone with broken bright faces. */
function lay(p: Plate, x: number, y: number, most: number, far: (way: number) => number): void {
  const r = Math.ceil(most) + 1
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const at = far(Math.atan2(j, i))
      const d = Math.hypot(i, j) / at
      if (d > 1) {
        continue
      }
      const face = Math.floor((i * 0.8 + j * 0.45 + 40) / 5) * 31 + Math.floor((j * 0.9 - i * 0.4 + 40) / 5)
      const lx = i / at + (hash(face, 3) - 0.5) * 0.9
      const ly = j / at + (hash(face, 4) - 0.5) * 0.9
      const bright = hash(face, 5) > 0.44
      const grain = hash(i * 17 + j * 131, 6)
      p.put(x + i, y + j, bright ? (grain > 0.74 ? ORE.light : ORE.mid) : grain > 0.9 ? ORE.mid : STONE, lx, ly, Math.sqrt(1 - d * d) + 0.35)
    }
  }
}

/* What a lump breaks into. */
export const layOre = (p: Plate, x: number, y: number): void => lay(p, x, y, CRUMB * 1.17, (a) => CRUMB * (0.86 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5 + 2.2)))

/* A whole one, in the form it had in the stone. */
export const layLump = (p: Plate, x: number, y: number, form: Form): void => lay(p, x, y, widest(form), (a) => rimAt(form, a))

/* Which form a load's name says; null for all that is no lump. */
export const lumpOf = (name: string): Form | null => (name.startsWith('lump') ? (Number(name.slice(4)) as Form) : null)
