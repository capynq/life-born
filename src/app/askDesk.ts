import { civWord } from '../names/civNames'
import type { AskItemView, AskOtherView, AskView } from '../ui/ask.types'
import { ASK_SENT_MS } from '../ui/askCard.constants'
import { AskSign } from '../ui/askSign'
import { ASK_TEXT, LET_THEM_DECIDE, sentText } from '../ui/askText'
import type { CivTabView } from '../ui/civTab'
import { tpQuestion, TP_TITLE, yearsLeftText } from '../ui/civText'
import { capitalise } from '../ui/sentence'
import type { FrameData } from '../worker/protocol'
import { TP_ICON } from './civCard'
import type { CivWatch, OpenAsk } from './civWatch'

export interface AskDeskDeps {
  seed: number
  ui: HTMLElement
  watch: Pick<CivWatch, 'asks' | 'sentOf' | 'decidedOf' | 'optionsOf' | 'choose'>
  peopleOf(civ: number, frame: FrameData): CivTabView
  hueOf(civ: number): string
  emblemOf(civ: number): string
  /* The whole UI is hidden: a question shows as a small sign and takes no answer. */
  hidden(): boolean
  showUi(): void
  now(): number
}

const keyOf = (ask: OpenAsk): string => `${ask.civ}:${ask.tp}`

/* Which question the people's card asks (LB-9 C5, LB-147): the oldest one not yet answered, or the one the player brought up. One that was answered, or that the people decided at its time limit, stays a moment as it was with the answer pressed, since the sim closes it on its next frame; then the next comes or the card goes back to how the people are. */
export class AskDesk {
  private readonly sign: AskSign
  private picked: string | null = null
  /* The open question on the card, and one that is over but still shown. */
  private last: { ask: OpenAsk; view: AskView } | null = null
  private held: { ask: OpenAsk; view: AskView; until: number } | null = null
  private current: AskView | null = null

  constructor(private readonly d: AskDeskDeps) {
    this.sign = new AskSign(d.ui, () => d.showUi())
  }

  /* The question as of the last tick, or null. */
  get view(): AskView | null {
    return this.current
  }

  /* The player turned to this people: its question comes up, if it has one. */
  turnTo(civ: number): void {
    const ask = this.d.watch.asks.find((open) => open.civ === civ)
    if (ask !== undefined) {
      this.picked = keyOf(ask)
    }
  }

  /* One of the other shields was pressed. */
  pick(key: string): void {
    this.picked = key
    this.last = null
    this.held = null
  }

  tick(frame: FrameData | null): AskView | null {
    this.current = frame === null ? null : this.viewOf(frame.worldYear)
    const signed = this.current !== null && !this.current.item.over && this.d.hidden() ? this.current : null
    const people = signed === null || frame === null ? null : this.d.peopleOf(signed.civ, frame)
    this.sign.render(signed?.item ?? null, people, signed === null ? '' : this.d.emblemOf(signed.civ))
    return this.current
  }

  private viewOf(year: number): AskView | null {
    const { watch, now } = this.d
    if (this.held !== null && now() >= this.held.until) {
      this.held = null
    }
    if (this.held === null && this.last !== null && this.decided(this.last.ask, year)) {
      this.hold(this.last.ask, { ...this.last.view, item: { ...this.last.view.item, over: true, said: ASK_TEXT.decided, left: '' } })
    }
    const open = watch.asks.filter((ask) => watch.sentOf(ask, year) === null)
    if (this.held !== null) {
      const { ask, view } = this.held
      return { ...view, item: { ...view.item, sent: view.item.sent ?? watch.decidedOf(ask) }, others: this.othersOf(open, ask, year) }
    }
    const ask = open.find((one) => keyOf(one) === this.picked) ?? open[0]
    if (ask === undefined) {
      this.last = null
      return null
    }
    const view: AskView = { civ: ask.civ, item: this.itemOf(ask, year), others: this.othersOf(open, ask, year) }
    this.last = { ask, view }
    return view
  }

  /* Its time ran out and they chose for themselves; a people that ended while it asked takes its question along. */
  private decided(ask: OpenAsk, year: number): boolean {
    const { watch } = this.d
    return !watch.asks.some((one) => keyOf(one) === keyOf(ask)) && (watch.decidedOf(ask) !== null || year >= ask.deadline)
  }

  private hold(ask: OpenAsk, view: AskView): void {
    this.held = { ask, view, until: this.d.now() + ASK_SENT_MS }
    this.last = null
  }

  /* Every open question as a shield, for a card that shows something else. */
  waiting(year: number): AskOtherView[] {
    return this.othersOf(this.d.watch.asks.filter((ask) => this.d.watch.sentOf(ask, year) === null), null, year)
  }

  private othersOf(open: readonly OpenAsk[], ask: OpenAsk | null, year: number): AskOtherView[] {
    return open
      .filter((one) => ask === null || keyOf(one) !== keyOf(ask))
      .map((one) => ({ key: keyOf(one), name: capitalise(civWord(this.d.seed, one.civ)), hue: this.d.hueOf(one.civ), emblem: this.d.emblemOf(one.civ), title: TP_TITLE[one.tp] ?? '', left: yearsLeftText(one.deadline, year) }))
  }

  private itemOf(ask: OpenAsk, year: number): AskItemView {
    const { seed, watch } = this.d
    return {
      key: keyOf(ask),
      tp: ask.tp,
      icon: TP_ICON[ask.tp] ?? 'brink',
      title: TP_TITLE[ask.tp] ?? '',
      question: tpQuestion(ask.tp, ask.cause, ask.cause >= 0 ? civWord(seed, ask.cause) : 'another civilisation'),
      options: watch.optionsOf(ask),
      left: yearsLeftText(ask.deadline, year),
      sent: null,
      over: false,
      said: '',
    }
  }

  choose(key: string, option: number): void {
    const { last } = this
    if (last === null || last.view.item.key !== key) {
      return
    }
    const { item } = last.view
    const label = option < 0 ? LET_THEM_DECIDE : (item.options.find((o) => o.option === option)?.label ?? '')
    this.hold(last.ask, { ...last.view, item: { ...item, sent: option, over: true, said: sentText(label) } })
    this.d.watch.choose(last.ask, option)
  }
}
