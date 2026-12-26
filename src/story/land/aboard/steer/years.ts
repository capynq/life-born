import { clamp } from '../../../base/math'
import { COUNT } from './steer.constants'
import { ONE, UNITS } from './years.constants'

/* A number and its word, as the game says years elsewhere. */
export interface Told {
  figures: string
  word: string
}

/* 12 years, 3 400 years, 1.2 million years. */
export function yearsTold(years: number): Told {
  const { of, word } = UNITS.find((u) => years >= u.from) ?? UNITS[UNITS.length - 1]
  if (of > 1) {
    const n = years / of
    return { figures: n < 10 ? (Math.floor(n * 10) / 10).toFixed(1) : String(Math.floor(n)), word }
  }
  const step = years < 1000 ? 1 : years < 10_000 ? 10 : 100
  const n = Math.floor(years / step) * step
  return { figures: String(n).replace(/\B(?=(\d{3})+$)/g, ' '), word: n === 1 ? ONE : word }
}

/* The years of this sleep. They run between two words of the simulation and never ahead of it. */
export class Years {
  shown = 0
  /* How much of them is seen. */
  share = 0
  private from = 0
  private to = 0
  private left = 0
  /* Seconds in which the last of them may still be told. */
  private late = 0

  begin(year: number): void {
    this.from = this.to = year
    this.shown = 0
    this.left = COUNT.stays
  }

  step(dt: number, year: number, runs: boolean): void {
    if (runs) {
      this.left = COUNT.stays
      this.late = COUNT.late
    } else {
      this.left = Math.max(0, this.left - dt)
    }
    if (this.late > 0) {
      this.to = Math.max(this.to, year)
    }
    this.late -= runs ? 0 : dt
    const gone = this.to - this.from
    this.shown = gone - this.shown < 0.5 ? gone : this.shown + (gone - this.shown) * (1 - Math.exp(-dt * COUNT.eager))
    this.share = clamp(this.share + (this.left > 0 ? dt : -dt) / COUNT.fades)
  }

  /* Nobody is there any more whom they are told: they fade. */
  leave(): void {
    this.left = this.late = 0
  }

  drop(): void {
    this.leave()
    this.share = 0
  }
}
