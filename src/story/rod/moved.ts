import type { Cell } from '../land/here'

/* The same place on the ground that lies `by` from the one before. */
export const beyond = ({ col, row }: Cell, by: Cell): Cell => ({ col: col - by.col, row: row - by.row })

export function moved(at: Cell, by: Cell): void {
  Object.assign(at, beyond(at, by))
}
