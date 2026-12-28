import { hash, mix } from '../../base/math'
import { CHORES, LASTS, type Chore, type Home, type Slot } from './homes.constants'
import { GUARDS } from './keeper.constants'

/* A chore of its round, where, and how long it is at it. */
export interface Task extends Omit<Slot, 'is'> { is: Chore; s: number }

/* What it does by the seed of its station, one thing at each place, always in the same order. */
export function tasksOf(home: Home, seed: number): Task[] {
  const { slots, most } = home
  if (most !== undefined) {
    return someOf(slots, most, seed)
  }
  const left: Chore[] = [...CHORES]
  return slots.map((slot, k) => {
    const is = left.splice(Math.floor(hash(seed, GUARDS.round + k) * left.length), 1)[0]
    return { ...slot, is, s: LASTS[is] }
  })
}

/* In a large house some of its places, one in each room at least; now and then it does a farther one first, and it is not equally long at each. */
function someOf(slots: readonly Slot[], most: number, seed: number): Task[] {
  const by = (k: Slot, salt: number): number => hash(seed + k.x, salt)
  const own = [...slots]
  for (const k of [...slots].sort((a, b) => by(a, GUARDS.round) - by(b, GUARDS.round))) {
    if (own.length > most && own.filter((q) => q.room === k.room).length > 1) {
      own.splice(own.indexOf(k), 1)
    }
  }
  for (let k = 1; k < own.length; k++) {
    if (by(own[k], GUARDS.order) < 0.4) {
      own.splice(k - 1, 2, own[k], own[k - 1])
      k++
    }
  }
  return own.map((slot) => {
    const all = slot.is ?? CHORES
    const is = all[Math.floor(by(slot, GUARDS.order + 1) * all.length)]
    return { ...slot, is, s: LASTS[is] * mix(0.8, 1.4, by(slot, GUARDS.lasts)) }
  })
}

/* Its round: from one place to the next and back again, so that one can read it. */
export class Round {
  readonly tasks: readonly Task[]
  private n: number
  /* So long it has been at what it does, or null on the way there. */
  doesS: number | null = null

  constructor(home: Home, seed: number) {
    this.tasks = tasksOf(home, seed)
    /* In a large house it is at the far end as he comes in. */
    this.n = home.most === undefined ? 0 : this.tasks.length - 1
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
    return (next.stands === now.stands ? next.x < next.stands : next.stands < now.stands) === left ? now.s - doesS : Infinity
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
    if (this.doesS < this.now.s) {
      return true
    }
    this.doesS = null
    this.n++
    return false
  }

  /* How much of it is done, 0 to 1. */
  get share(): number {
    return (this.doesS ?? 0) / this.now.s
  }

  /* It was called away, and begins this one anew when it comes back. */
  leaves(): void {
    this.doesS = null
  }
}
