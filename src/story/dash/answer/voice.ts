import type { Screen } from '../../base/screen'
import type { Flight } from '../../flight/flight'
import type { Input } from '../../flight/input'
import type { Finds } from '../../hands/finds'
import { FRAME, SHEET } from '../../hints/film/film.constants'
import { placeOf } from '../../hints/film/reel'
import type { Body } from '../../hints/near/clear'
import { moored } from '../../system/anchor'
import { Card } from '../card/card'
import { PLACES, SILL } from '../dash.constants'
import { ASK } from './answer.constants'
import { Answers, gaugeAt, type Told } from './answers'
import { lookKey, type Guide } from './guide'
import { Marks } from './marks'
import { paintLit, paintMarks, paintStir } from './paintAnswer'

/* All that her gauges tell while she flies. */
export class Voice {
  readonly answers: Answers
  readonly marks: Marks
  readonly guide: Guide
  readonly card: Card
  private of: Told = 'fuel'
  private t = 0

  constructor(private readonly flight: Flight, private readonly input: Input, finds: Finds, private readonly chart: { readonly over: boolean }, calm = false) {
    this.answers = new Answers(flight.needs, finds.lore)
    this.marks = new Marks(flight.system, flight.needs, finds)
    this.guide = { key: () => (this.idle ? null : lookKey(input, true)), where: (by) => this.marks.where(by, flight.ship) }
    this.card = new Card(flight.needs, this.guide, calm)
  }

  /* Her light is of no use now: where she is moored a press casts her off, and with the whole system in view only a held button brings her back to look. */
  private get idle(): boolean {
    const { system, whole } = this.flight
    return moored(system.anchors) || (whole.open && !this.input.byMouse)
  }

  /* A press on a gauge is not a place to fly to. */
  press(): void {
    const { input, flight: { lens } } = this
    if (gaugeAt(input, lens.w, lens.h) !== null) {
      input.click()
    }
  }

  private foot({ w, h }: Pick<Screen, 'w' | 'h'>): { x: number; y: number } {
    return { x: Math.round(w / 2) + PLACES[this.of], y: h - SILL.high }
  }

  /* While a gauge tells something: where its card stands, for what else is shown to keep clear of. */
  get stands(): Body | null {
    if (this.answers.of === null) {
      return null
    }
    const { lens } = this.flight
    const { x, y } = placeOf(lens, this.foot(lens))
    const half = SHEET.w / 2 + FRAME.tail
    return { x: x + SHEET.w / 2, y: y + SHEET.h + FRAME.tail, half, high: SHEET.h + FRAME.tail * 2 }
  }

  /* She says nothing by herself while something else is told. */
  hush(on: boolean): void {
    this.answers.hushed = on
  }

  /* She is not before him now, and comes back silent. */
  rest(): void {
    this.answers.rest()
    this.card.rest()
  }

  step(dt: number, w: number, h: number): void {
    const { answers, card, input } = this
    this.t += dt
    if (input.took(ASK)) {
      answers.next(input)
    }
    /* The button beside her gauges tells its key where a card would stand. */
    if (this.chart.over) {
      answers.hush()
    }
    answers.step(dt, input, w, h)
    card.step(dt, answers.answer)
    this.of = card.of ?? this.of
  }

  paint(p: Screen): void {
    const { answers, flight, card } = this
    const { over, calls } = answers
    const asked = over === 'clock' ? null : over
    const marks = this.marks.all(flight.lens, flight.far, asked)
    if (asked !== null) {
      paintLit(p, marks.filter((k) => k.need === asked), this.t, card.open)
    }
    paintMarks(p, marks)
    if (calls !== null) {
      paintStir(p, calls, card.open)
    }
    card.paint(p, this.foot(p))
  }
}
