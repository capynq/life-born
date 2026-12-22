import { FOCUS_S, LIT_ABOVE } from './glass.constants'

/* How far each people stands out on the glass while one is chosen (LB-133): 1 the chosen people, -1 every other, 0 while none is. Each eases to its place, and lands there at once under reduced motion and in stills. */
export class Focus {
  private rest = 0
  private readonly own = new Map<number, number>()
  private at = Number.NaN

  update(chosen: number, at: number, eased: boolean): void {
    const span = at - this.at
    const step = eased && span >= 0 ? span / FOCUS_S : Infinity
    this.at = at
    const others = chosen >= 0 ? -1 : 0
    if (chosen >= 0 && !this.own.has(chosen)) {
      this.own.set(chosen, this.rest)
    }
    this.rest = toward(this.rest, others, step)
    for (const [civ, was] of this.own) {
      const now = toward(was, civ === chosen ? 1 : others, step)
      if (civ !== chosen && now === this.rest) {
        this.own.delete(civ)
      } else {
        this.own.set(civ, now)
      }
    }
  }

  of(civ: number): number {
    return this.own.get(civ) ?? this.rest
  }

  /* Whether a people still has its colour. */
  lit(civ: number): boolean {
    return this.of(civ) > LIT_ABOVE
  }
}

function toward(from: number, to: number, step: number): number {
  return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step
}
