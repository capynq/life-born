import type { Force, Target } from '../force/force'
import { Suit, type SuitState } from '../suit/suit'
import { Habit } from './habit'
import { PIECES, PILOT_PLACES, ROW, SHIP_PLACES, STAGES, type GearRow, type Place } from './pieces.constants'

/* As a save keeps it. */
export interface GearState {
  worn: Partial<Record<Place, string>>
  /* 1 where nothing is said. */
  stage: Record<string, number>
  /* What hangs in her open hatch. */
  hatch: string[]
  /* The place of what he has in hand; the first where nothing is said. */
  inHand?: Place
  suit?: SuitState
}

export interface Picked {
  use: { piece: string; force: Force }
  target: Target
}

/* The nearest thing that answers a force; `spare`: of those that do not live; `reach`: of the piece that asks. */
export type Aim = (force: Force, spare: boolean, reach: number) => Target | null

/* What pilot and ship wear, at which stage, and what hangs in the hatch. */
export class Gear {
  private worn: Partial<Record<Place, string>> = {}
  private stages: Record<string, number> = {}
  private hatch: string[] = []
  private taken: Place = ROW[0]
  /* Whether the signs show him the mouse or the key for the work of his hands. */
  readonly habit = new Habit()
  /* The pieces of the suit: worn, or lying where he left them. */
  readonly suit = new Suit()
  private changed = false

  constructor(readonly table: Readonly<Record<string, GearRow>> = PIECES) {
    this.dress()
  }

  private dress(): void {
    for (const [name, { always }] of Object.entries(this.table)) {
      if (always !== undefined) {
        this.worn[always] = name
      }
    }
  }

  at(place: Place): string | null {
    return this.worn[place] ?? null
  }

  /* Whether it is on him or on her. */
  wears(piece: string): boolean {
    return Object.values(this.worn).includes(piece)
  }

  stageOf(piece: string): number {
    return this.stages[piece] ?? 1
  }

  get hung(): readonly string[] {
    return this.hatch
  }

  /* What he has in hand: always something, once he has anything, over worlds, sleep and stations. */
  get chosen(): string | null {
    return this.at(this.taken)
  }

  /* By its number in the row. */
  choose(n: number): void {
    const place = ROW[n]
    if (place !== undefined && this.at(place) !== null) {
      this.taken = place
    }
  }

  /* What would be so with that one of the row in his hand; undefined where there is none. */
  trying<T>(n: number, ask: () => T): T | undefined {
    const [was, place] = [this.taken, ROW[n]]
    if (place === undefined || this.at(place) === null) {
      return undefined
    }
    this.taken = place
    const out = ask()
    this.taken = was
    return out
  }

  /* On to a place, from the hatch or from another place, and what is new there goes into his hand; what was there hangs in the hatch. False: it cannot be. */
  wear(piece: string, place: Place): boolean {
    const row = this.table[piece]
    const there = this.at(place)
    if (row === undefined || row.load === true || row.always !== undefined || (there !== null && this.table[there].always !== undefined)) {
      return false
    }
    for (const k of Object.keys(this.worn) as Place[]) {
      if (this.worn[k] === piece) {
        delete this.worn[k]
      }
    }
    this.hatch = this.hatch.filter((k) => k !== piece)
    if (there !== null && there !== piece) {
      this.hatch.push(there)
    }
    if (there !== piece && ROW.includes(place)) {
      this.taken = place
    }
    this.worn[place] = piece
    if (this.at(this.taken) === null) {
      this.taken = ROW[0]
    }
    this.changed = true
    return true
  }

  /* One stage on: each is a new thing one can do. */
  advance(piece: string): void {
    this.stages[piece] = Math.min(STAGES, this.stageOf(piece) + 1)
    this.changed = true
  }

  /* Which worn piece answers the thing pressed: the one in hand if it does, else the one with the nearest thing that answers. Only the one in hand is aimed at the living. */
  pick(aim: Aim): Picked | null {
    const chosen = this.chosen
    const first = chosen === null ? null : this.answer(chosen, aim)
    if (first !== null) {
      return first
    }
    let best: Picked | null = null
    for (const place of PILOT_PLACES) {
      const piece = this.at(place)
      const got = piece === null ? null : this.answer(piece, aim)
      if (got !== null && (best === null || got.target.off < best.target.off)) {
        best = got
      }
    }
    return best
  }

  /* What her piece at a place answers. None of hers is ever in hand, so it passes the living by. */
  pickAt(place: (typeof SHIP_PLACES)[number], aim: Aim): Picked | null {
    const piece = this.at(place)
    return piece === null ? null : this.answer(piece, aim)
  }

  private answer(piece: string, aim: Aim): Picked | null {
    const { forces, spares, reach } = this.table[piece]
    let best: Picked | null = null
    for (const force of forces) {
      const target = aim(force, spares === true || piece !== this.chosen, reach)
      if (target !== null && (best === null || target.off < best.target.off)) {
        best = { use: { piece, force }, target }
      }
    }
    return best
  }

  /* Undefined while he wears only what he began with. What is built into her is in the table, not in the save. */
  get state(): GearState | undefined {
    const suit = this.suit.state
    if (!this.changed && suit === undefined) {
      return undefined
    }
    const worn = { ...this.worn }
    for (const place of SHIP_PLACES) {
      const piece = worn[place]
      if (piece !== undefined && this.table[piece]?.always === place) {
        delete worn[place]
      }
    }
    return { worn, stage: { ...this.stages }, hatch: [...this.hatch], ...(this.taken === ROW[0] ? {} : { inHand: this.taken }), ...(suit === undefined ? {} : { suit }) }
  }

  restore(kept: GearState | undefined): void {
    this.changed = kept !== undefined
    this.worn = { ...kept?.worn }
    this.stages = { ...kept?.stage }
    this.hatch = [...(kept?.hatch ?? [])]
    this.suit.restore(kept?.suit)
    this.dress()
    const { inHand } = kept ?? {}
    this.taken = inHand !== undefined && this.at(inHand) !== null ? inHand : ROW[0]
  }
}
