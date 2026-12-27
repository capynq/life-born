import type { Ground } from '../ground/ground'
import { rootedOf } from '../../village/lay/stands'
import type { Rooted } from '../../village/village'
import { rootedBy } from './moved'
import { shiftOf } from './spots'
import { lotsOf, type Lot } from './lots'
import type { YonderAsk } from '../../yonder/yonder'
import { OVER } from './edge.constants'

/* A ground of this world that is ready, and what it was made from. */
export interface Piece {
  ground: Ground
  looks: string
  yonder: YonderAsk | undefined
}

/* The grounds about her that are made already, and those she has left: the few that were wanted last. */
export class Pieces {
  private readonly kept = new Map<number, Piece>()
  /* Every place of this world she has been over on this visit. */
  readonly been = new Set<number>()
  /* What lies on one of them only, for every place that was made. */
  readonly lots = new Map<number, readonly Lot[]>()
  /* What is being made, and how the world looked then. */
  due: { spot: number; looks: string } | null = null

  /* Those that could not be made, and how the world looked then. */
  readonly lost = new Map<number, string>()

  /* The one that is being made cannot be, as things are: it is asked for again when the world has changed. */
  fail(): void {
    if (this.due !== null) {
      this.lost.set(this.due.spot, this.due.looks)
      this.due = null
    }
  }

  of(spot: number): Piece | undefined {
    return this.kept.get(spot)
  }

  /* The same for one she may come to now: it is the last to be given up. */
  wants(spot: number): Piece | undefined {
    const piece = this.kept.get(spot)
    if (piece !== undefined) {
      this.kept.delete(spot)
      this.kept.set(spot, piece)
    }
    return piece
  }

  /* The villages as they stand on this ground now, then all she has seen elsewhere, then those of the grounds that lie ready. A town that fell bears its number still. */
  homes(now: Ground, known: readonly Rooted[]): Rooted[] {
    const own = ({ hamlets, ruins }: Ground): Rooted[] => [...hamlets, ...ruins].map(rootedOf)
    const further = [known, ...[...this.kept.values()].map(({ ground }) => own(ground).map((k) => rootedBy(k, shiftOf(ground.spot, now.spot))))]
    return further.reduce<Rooted[]>((out, more) => [...out, ...more.filter((k) => out.every((q) => q.id !== k.id))], own(now))
  }

  keep(piece: Piece): void {
    const { spot } = piece.ground
    this.lots.set(spot, lotsOf(piece.ground))
    this.kept.delete(spot)
    this.kept.set(spot, piece)
    for (const old of this.kept.keys()) {
      if (this.kept.size <= OVER.kept) {
        return
      }
      this.kept.delete(old)
    }
  }

  take(spot: number): Piece | undefined {
    const piece = this.kept.get(spot)
    this.kept.delete(spot)
    return piece
  }

  clear(): void {
    this.kept.clear()
    this.been.clear()
    this.lost.clear()
    this.lots.clear()
    this.due = null
  }
}
