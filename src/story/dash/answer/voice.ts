import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Flight } from '../../flight/flight'
import type { Input } from '../../flight/input'
import type { Finds } from '../../hands/finds'
import { Letters } from '../../scan/letters'
import { ANSWER } from './answer.constants'
import { Answers, type Answer } from './answers'
import { Marks } from './marks'
import { paintAnswer, paintMarks, paintStir } from './paintAnswer'

/* All that her gauges tell while she flies. */
export class Voice {
  readonly answers: Answers
  readonly marks: Marks
  private readonly letters = new Letters()
  private readonly share = new Soft(0, ANSWER.eager)
  private said: Answer | null = null

  constructor(private readonly flight: Flight, private readonly input: Input, finds: Finds) {
    this.answers = new Answers(flight.needs, finds.lore)
    this.marks = new Marks(flight.system, flight.needs, finds)
  }

  /* A press on a gauge is not a place to fly to. */
  press(): void {
    if (this.answers.over !== null) {
      this.input.click()
    }
  }

  step(dt: number, w: number, h: number): void {
    const { answers } = this
    answers.step(dt, this.input, w, h)
    const now = answers.answer
    const share = this.share.step(now !== null && (this.said === null || now.of === this.said.of) ? 1 : 0, dt)
    if (now !== null && (now.of === this.said?.of || share < 0.06)) {
      this.said = now
    } else if (share < 0.06) {
      this.said = null
    }
  }

  paint(p: Screen): void {
    const { said, answers, flight } = this
    const { over, calls } = answers
    paintMarks(p, this.marks.all(flight.lens, flight.far.all, over === 'clock' ? null : over))
    if (said !== null && this.share.x > 0.03) {
      if (calls !== null) {
        paintStir(p, calls, this.share.x)
      }
      paintAnswer(p, this.letters, said, this.share.x)
    }
  }
}
