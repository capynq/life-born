import type { Region } from '../../engine/region'

const stamps = new WeakMap<Region, number>()

/* Marks that some record's entry list was replaced (every write that changes a row of the table calls it; a write that only moves banked time does not), so the frame table knows its rows are out of date without scanning the hosts. */
export function touchLife(region: Region): void {
  stamps.set(region, (stamps.get(region) ?? 0) + 1)
}

export const lifeStampOf = (region: Region): number => stamps.get(region) ?? 0
