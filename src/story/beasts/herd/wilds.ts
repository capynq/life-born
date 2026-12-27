import type { Cell } from '../../land/here'
import { FRAME } from '../../land/ground/ground.constants'
import { placeOn } from '../../land/edge/spots'
import type { Herd } from './herd'
import { RIMS } from './herd.constants'
import { carry, halts, placesOf } from './moved'

/* Whether a place is on the ground, or so near beside it. */
const isNear = ({ col, row }: Cell, beside: number): boolean => col > -beside && row > -beside && col < FRAME.w + beside && row < FRAME.h + beside

/* The herds of this world that are on another ground than the one under her. There they stand as he saw them last, till she flies over them again. */
export class Wilds {
  private afar: { readonly herd: Herd; readonly spot: number }[] = []
  /* Where herds were looked for already: there live no others. */
  private readonly been = new Set<number>()

  clear(): void {
    this.afar = []
    this.been.clear()
  }

  /* True the first time. */
  comes(spot: number): boolean {
    const isNew = !this.been.has(spot)
    this.been.add(spot)
    return isNew
  }

  /* Whether nobody has seen yet that no herd lives there. */
  isNew(spot: number, at: Cell): boolean {
    return [...this.been].every((k) => k === spot || !isNear(placeOn(spot, at, k), RIMS.fresh))
  }

  /* Those that have nothing on the ground `to` stay behind, as they lie on it now; those that others left there are back. One seen only from beyond a pole is not. */
  parts(herds: readonly Herd[], to: number): Herd[] {
    const isOn = (herd: Herd): boolean => placesOf(herd).some((k) => isNear(k, RIMS.leaves))
    const back = new Set<Herd>()
    for (const { herd, spot } of this.afar) {
      for (const at of placesOf(herd)) {
        const there = placeOn(spot, at, to)
        if (!there.over && isNear(there, RIMS.leaves)) {
          carry(herd, { col: at.col - there.col, row: at.row - there.row })
          back.add(herd)
          break
        }
      }
    }
    const gone = herds.filter((k) => !isOn(k))
    gone.forEach(halts)
    this.afar = [...this.afar.filter((k) => !back.has(k.herd)), ...gone.map((herd) => ({ herd, spot: to }))]
    return [...herds.filter(isOn), ...back]
  }
}
