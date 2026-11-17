import { Kind } from '../sim/bodies'
import { systemOfStar } from './seed'

export interface StarSource {
  count: number
  kind: ArrayLike<number>
  id: ArrayLike<number>
}

export function countPlanets(source: StarSource, worldSeed: number): number {
  let total = 0
  for (let i = 0; i < source.count; i++) {
    if (source.kind[i] === Kind.Star) {
      total += systemOfStar(worldSeed, source.id[i]).planets.length
    }
  }
  return total
}

export function planetLostMessage(name: string): string {
  return `${name} was lost with its star`
}

export function hostIsStar(kind: number): boolean {
  return kind === Kind.Star
}
