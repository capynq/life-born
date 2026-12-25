import { GROWTHS } from './grow.constants'

/* A part of her that is not there from the start. */
export type Limb = keyof typeof GROWTHS
/* What has to be found and welded on for it. */
export type Piece = (typeof GROWTHS)[Limb]['piece']

/* As a save keeps it. */
export interface GrownState {
  limbs: Limb[]
  /* The pieces she carries and does not wear yet. */
  pieces: Piece[]
}

const LIMBS = Object.keys(GROWTHS) as Limb[]

export const isLimb = (k: string): k is Limb => k in GROWTHS
export const isPiece = (k: string): k is Piece => LIMBS.some((limb) => GROWTHS[limb].piece === k)
export const limbOf = (piece: Piece): Limb => LIMBS.find((k) => GROWTHS[k].piece === piece) ?? LIMBS[0]

/* What she has grown, and what lies in her hold for it. */
export class Grown {
  readonly pieces: Piece[] = []
  private readonly limbs = new Set<Limb>()

  get state(): GrownState {
    return { limbs: [...this.limbs], pieces: [...this.pieces] }
  }

  restore({ limbs, pieces }: GrownState): void {
    this.limbs.clear()
    limbs.filter(isLimb).forEach((k) => this.limbs.add(k))
    this.pieces.splice(0, Infinity, ...pieces.filter(isPiece))
  }

  has(limb: Limb): boolean {
    return this.limbs.has(limb)
  }

  /* She carries it or wears it. */
  owns(piece: Piece): boolean {
    return this.pieces.includes(piece) || this.has(limbOf(piece))
  }

  grow(limb: Limb): void {
    this.limbs.add(limb)
  }

  /* Enough was found out for it, and it is not there yet. */
  ripe(limb: Limb, finds: number): boolean {
    return !this.has(limb) && finds >= GROWTHS[limb].finds
  }

  /* What she grows next. */
  get next(): Limb | null {
    return LIMBS.find((k) => !this.has(k)) ?? null
  }
}
