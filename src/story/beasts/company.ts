import type { Danger } from '../danger/danger'
import type { Cell } from '../land/here'
import type { Guests } from '../village/folk/day/day'

/* Who else is on the ground: he on foot, her place and whether she is in the air, and where it burns. */
export interface Company {
  readonly pilot: Cell | null
  readonly ship: Cell
  readonly aloft: boolean
  readonly fires: readonly Cell[]
}

export const companyOf = ({ pilot, ship, aloft }: Guests, { fire, rock }: Danger): Company => ({ pilot, ship, aloft, fires: [...fire.burning.map((k) => k.hut), ...(rock === null ? [] : [rock])] })
