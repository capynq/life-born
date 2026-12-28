import { hash } from '../../base/math'
import { CHORES, LASTS, type Chore, type Home, type Slot } from './homes.constants'
import { GUARDS } from './keeper.constants'

/* A chore of its round, and where. */
export interface Task extends Slot { is: Chore }

/* What it does by the seed of its station, one thing at each place, always in the same order. */
export function tasksOf({ slots }: Home, seed: number): Task[] {
  const left: Chore[] = [...CHORES]
  return slots.map((slot, k) => ({ ...slot, is: left.splice(Math.floor(hash(seed, GUARDS.round + k) * left.length), 1)[0] }))
}

/* Its round: from one place to the next and back again, so that one can read it. */
export class Round {
  readonly tasks: readonly Task[]
  private n = 0
  /* So long it has been at what it does, or null on the way there. */
  doesS: number | null = null

  constructor(home: Home, seed: number) {
    this.tasks = tasksOf(home, seed)
  }

  /* There and back: the first and the last are done once each time. */
  get now(): Task {
    return this.nth(this.n)
  }

  /* So long until it turns to that side of itself, as far as one can tell: at once, at its next place, or not for long. `x`: where it is. */
  turnsTo(left: boolean, x: number, pace: number): number {
    const { now, doesS, n } = this
    if (doesS === null) {
      return now.x < now.stands === left ? Math.abs(now.stands - x) / pace : Infinity
    }
    const next = this.nth(n + 1)
    return (next.stands === now.stands ? next.x < next.stands : next.stands < now.stands) === left ? LASTS[now.is] - doesS : Infinity
  }

  private nth(n: number): Task {
    const { tasks } = this
    const turn = tasks.length * 2 - 2
    const k = n % turn
    return tasks[k < tasks.length ? k : turn - k]
  }

  /* It is at the place. True while it does it still. */
  does(dt: number): boolean {
    this.doesS = (this.doesS ?? 0) + dt
    if (this.doesS < LASTS[this.now.is]) {
      return true
    }
    this.doesS = null
    this.n++
    return false
  }

  /* How much of it is done, 0 to 1. */
  get share(): number {
    return (this.doesS ?? 0) / LASTS[this.now.is]
  }

  /* It was called away, and begins this one anew when it comes back. */
  leaves(): void {
    this.doesS = null
  }
}
