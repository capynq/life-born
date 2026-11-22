import { Flag, Kind } from '../sim/bodies'

export type SelfKind = 'star' | 'whiteDwarf' | 'neutron' | 'hole' | 'rogue'

/* Dragging turns a star, white dwarf or rogue planet; a hole and a neutron star have nothing to turn. */
export function turnsOnDrag(kind: SelfKind): boolean {
  return kind !== 'hole' && kind !== 'neutron'
}

/* Which bodies have a close-up of their own: stars (giants and protostars included), white dwarfs, neutron stars, black holes and rogue planets. Planets and moons of a system have theirs through the planet path. */
export function selfKindOf(kind: number, flags: number): SelfKind | null {
  switch (kind) {
    case Kind.Star:
      return 'star'
    case Kind.WhiteDwarf:
      return 'whiteDwarf'
    case Kind.NeutronStar:
      return 'neutron'
    case Kind.BlackHole:
      return 'hole'
    case Kind.Planet:
      return (flags & Flag.Rogue) !== 0 ? 'rogue' : null
    default:
      return null
  }
}

export type PairRole = 'star' | 'whiteDwarf'

/* What each component of a pair is, from the stage the card reads ("white dwarf and star"): the sim kills the primary, A, first, so in the white-dwarf and accreting stages A is the dwarf and B the star; before that both are stars. */
export function pairRoles(stage: string): { a: PairRole; b: PairRole } {
  return stage === 'wdStar' || stage === 'accreting' ? { a: 'whiteDwarf', b: 'star' } : { a: 'star', b: 'star' }
}
