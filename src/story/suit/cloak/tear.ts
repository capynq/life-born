import type { Pilot } from '../../land/pilot/pilot'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { TEARS } from './cloak.constants'

/* He has come down, so fast: what is too hard for his knees is too hard for the cloth. */
export function landsHard({ suit }: Pilot, fell: number): void {
  if (suit !== null && suit.wears('cloak') && fell > TEARS.from) {
    suit.tear(TEARS.least + (fell - TEARS.from) * TEARS.per)
  }
}

/* By what burns it is singed. */
export function singes(dt: number, { suit, col, row, climb }: Pilot, fires: readonly Cell[]): void {
  if (suit !== null && suit.wears('cloak') && fires.some((k) => Math.hypot(k.col - col, (k.row - row) / FORE, climb) < TEARS.fire)) {
    suit.tear(dt * TEARS.burns)
  }
}
