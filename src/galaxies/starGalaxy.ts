export const STAR_GALAXY_HOLD_MS = 2000

export interface GalaxyRef {
  uid: number
  name: string
  count: number
}

export interface GalaxyHold {
  uid: number
  name: string
  missingSince: number | null
}

function strongest(containing: readonly GalaxyRef[]): GalaxyRef {
  let best = containing[0]
  for (const galaxy of containing) {
    if (galaxy.count > best.count || (galaxy.count === best.count && galaxy.uid < best.uid)) {
      best = galaxy
    }
  }
  return best
}

export function settleStarGalaxy(containing: readonly GalaxyRef[], held: GalaxyHold | null, now: number): GalaxyHold | null {
  if (containing.length > 0) {
    const kept = held === null ? undefined : containing.find((galaxy) => galaxy.uid === held.uid)
    const chosen = kept ?? strongest(containing)
    return { uid: chosen.uid, name: chosen.name, missingSince: null }
  }
  if (held === null) {
    return null
  }
  const missingSince = held.missingSince ?? now
  if (now - missingSince >= STAR_GALAXY_HOLD_MS) {
    return null
  }
  return { uid: held.uid, name: held.name, missingSince }
}
