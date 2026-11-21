import { Flag, Kind } from '../sim/bodies'

export interface CensusSource {
  count: number
  kind: ArrayLike<number>
  flags?: ArrayLike<number>
  id?: ArrayLike<number>
  x?: ArrayLike<number>
  y?: ArrayLike<number>
}

export interface Census {
  stars: number
  remnants: number
  giant: boolean
  giantAt?: { starId: number; x: number; y: number }
}

export function takeCensus(source: CensusSource | null): Census {
  const census: Census = { stars: 0, remnants: 0, giant: false }
  if (!source) {
    return census
  }
  for (let i = 0; i < source.count; i++) {
    const kind = source.kind[i]
    if (kind === Kind.Star) {
      census.stars++
      if (source.flags && (source.flags[i] & Flag.Giant) !== 0) {
        census.giant = true
        if (census.giantAt === undefined && source.id && source.x && source.y) {
          census.giantAt = { starId: source.id[i], x: source.x[i], y: source.y[i] }
        }
      }
    } else if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
      census.remnants++
    }
  }
  return census
}
