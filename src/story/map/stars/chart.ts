import type { Cradle } from '../../../features/acts/cradle'
import type { FindsState } from '../../hands/finds'

/* What she saw at a star, as it was when she was there. */
export interface Marks {
  /* Null: a world there may have lakes that nobody has seen. */
  water: boolean | null
  /* Life: what she sowed, and what her scanner read. */
  leaf: boolean
  wreck: boolean
  people: boolean
  dead: boolean
}

export interface StarNote {
  id: number
  /* The year of what is known. */
  year: number
  /* Its worlds from the innermost out, true for one of gas. */
  worlds: boolean[]
  /* The planets she has stood on, by their slots. */
  stood?: number[]
  marks: Marks
  /* All of it was looked at: what is not marked is not there. */
  sure?: boolean
  /* Only of a star she has been at: what makes it hers again when she comes back. */
  cradle?: Cradle
  /* The game's own time she first came there: her worlds are told from it. */
  since?: number
  /* The turn her first world there was given (globes/openSide.ts), so that it shows the same side again. */
  turn?: number | null
  finds?: FindsState
}

export const noMarks = (): Marks => ({ water: false, leaf: false, wreck: false, people: false, dead: false })

const copyOf = (n: StarNote): StarNote => ({ ...n, worlds: [...n.worlds], marks: { ...n.marks } })

/* The stars she has read from afar or been at. Nothing else of the universe is known to her. */
export class Chart {
  private readonly notes = new Map<number, StarNote>()
  /* Rises with every change, so that it is written down only then. */
  changes = 0

  of(id: number): StarNote | undefined {
    return this.notes.get(id)
  }

  /* The way to a star she has been at stays open, however far it is by now. */
  been(id: number): boolean {
    return this.notes.get(id)?.cradle !== undefined
  }

  /* She has been at another star than this one: she knows how to leap. */
  beenFrom(home: number): boolean {
    return [...this.notes.values()].some((n) => n.id !== home && n.cradle !== undefined)
  }

  /* Read from afar: how many worlds it has, and what is on them. What she saw there herself stays, but a people may have come since. */
  read(id: number, worlds: boolean[], year: number, marks: Marks = noMarks()): void {
    const was = this.notes.get(id)
    this.notes.set(id, was?.cradle === undefined ? { id, year, worlds, marks, sure: true } : { ...was, marks: { ...was.marks, people: was.marks.people || marks.people } })
    this.changes++
  }

  /* What others wrote down: it stands only where she knows nothing herself. True when there was something new in it. */
  learn(notes: readonly StarNote[]): boolean {
    const fresh = notes.filter((n) => !this.notes.has(n.id))
    for (const n of fresh) {
      this.notes.set(n.id, copyOf(n))
    }
    this.changes += fresh.length > 0 ? 1 : 0
    return fresh.length > 0
  }

  /* What is heard of them as they are now: only what she saw there herself stays. */
  hear(notes: readonly StarNote[]): void {
    for (const n of notes) {
      if (!this.been(n.id)) {
        this.notes.set(n.id, copyOf(n))
      }
    }
    this.changes++
  }

  keep(note: StarNote): void {
    this.notes.set(note.id, note)
    this.changes++
  }

  get state(): StarNote[] {
    return [...this.notes.values()].map(copyOf)
  }

  restore(kept: readonly StarNote[]): void {
    this.notes.clear()
    this.changes++
    for (const note of kept) {
      this.notes.set(note.id, copyOf(note))
    }
  }
}
