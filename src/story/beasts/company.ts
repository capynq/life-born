import type { Threat } from './herd/fright'
import type { Danger } from '../danger/danger'
import type { Item } from '../hands/things/load'
import type { Cell } from '../land/here'
import type { Guests } from '../village/folk/day/day'

/* Who else is on the ground: he on foot, her place and whether she is in the air, and where it burns. */
export interface Company {
  readonly pilot: Cell | null
  readonly ship: Cell
  readonly aloft: boolean
  readonly fires: readonly Cell[]
  /* What he has in his arms, and whether his torch burns. */
  readonly bears?: Item | null
  readonly torch?: boolean
  /* What hunts the herds. */
  readonly foes?: readonly Threat[]
}

export const companyOf = ({ pilot, ship, aloft, bears }: Guests, { fire, rock }: Danger, torch: boolean, foes: readonly Threat[] = []): Company => ({ foes, pilot, ship, aloft, bears, torch, fires: [...fire.burning.map((k) => k.hut), ...(rock === null ? [] : [rock])] })
