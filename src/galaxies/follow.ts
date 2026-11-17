import type { Galaxy } from './tracker'

export const HEIR_SHARE = 0.5

export function followHeir(previous: ReadonlySet<number>, galaxies: readonly Galaxy[]): Galaxy | undefined {
  if (previous.size === 0) {
    return undefined
  }
  let best: Galaxy | undefined
  let bestShared = 0
  for (const g of galaxies) {
    let shared = 0
    for (const id of previous) {
      if (g.members.has(id)) {
        shared++
      }
    }
    if (shared > bestShared) {
      best = g
      bestShared = shared
    }
  }
  return best !== undefined && bestShared >= HEIR_SHARE * previous.size ? best : undefined
}
