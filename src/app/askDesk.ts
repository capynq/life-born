import { civWord } from '../names/civNames'
import { AskCard, type AskCardView, type AskItemView, type AskOtherView } from '../ui/askCard'
import { ASK_SENT_MS } from '../ui/askCard.constants'
import { AskSign } from '../ui/askSign'
import { ASK_TEXT, LET_THEM_DECIDE, sentText } from '../ui/askText'
import type { CivTabView } from '../ui/civTab'
import { tpQuestion, TP_TITLE, yearsLeftText } from '../ui/civText'
import type { FocusTarget } from '../ui/feedTypes'
import { say } from '../ui/messages'
import { capitalise } from '../ui/sentence'
import type { TipLayer } from '../ui/tooltip'
import type { FrameData } from '../worker/protocol'
import { TP_ICON } from './civCard'
import type { CivWatch, OpenAsk } from './civWatch'

export interface AskDeskDeps {
  seed: number
  ui: HTMLElement
  tips: TipLayer
  watch: Pick<CivWatch, 'asks' | 'sentOf' | 'decidedOf' | 'optionsOf' | 'choose' | 'whereOf' | 'firstAsk'>
  latest(): FrameData | null
  focus(target: FocusTarget): void
  peopleOf(civ: number, frame: FrameData): CivTabView
  hueOf(civ: number): string
  emblemOf(civ: number): string
  /* A panel covers the view: number keys belong to it. */
  covered(): boolean
  /* The whole UI is hidden: a question shows as a small sign and takes no answer. */
  hidden(): boolean
  showUi(): void
  /* A name is being typed on the card: a question waits until it is done. */
  renaming(): boolean
  /* The question's card came or went. */
  moved(on: boolean): void
  now(): number
}

const keyOf = (ask: OpenAsk): string => `${ask.civ}:${ask.tp}`

/* Which question the card asks (LB-9 C5, LB-135): the oldest one not yet answered, or the one the player brought up. One that was answered, or that the people decided at its time limit, stays a moment as it was with the answer pressed, since the sim closes it on its next frame; then the next comes or the card gives back what it covered. */
export class AskDesk {
  readonly card: AskCard
  private readonly sign: AskSign
  private picked: string | null = null
  /* The open question on the card, and one that is over but still shown. */
  private last: { ask: OpenAsk; view: AskCardView } | null = null
  private held: { ask: OpenAsk; view: AskCardView; until: number } | null = null
  private shown = false

  constructor(private readonly d: AskDeskDeps) {
    this.sign = new AskSign(d.ui, () => d.showUi())
    this.card = new AskCard(d.ui, d.tips, {
      choose: (key, option) => this.choose(key, option),
      show: (key) => this.show(key),
      pick: (key) => {
        this.picked = key
        this.last = null
        this.held = null
      },
      keysOff: () => d.covered() || d.hidden(),
      shown: (on) => {
        this.shown = on
        d.moved(on)
      },
    })
  }

  /* A question stands over the card. */
  get isUp(): boolean {
    return this.shown
  }

  /* The player turned to this people: its question comes up, if it has one. */
  turnTo(civ: number): void {
    const ask = this.d.watch.asks.find((open) => open.civ === civ)
    if (ask !== undefined) {
      this.picked = keyOf(ask)
    }
  }

  tick(frame: FrameData | null): void {
    const view = frame === null || (this.d.renaming() && !this.shown) ? null : this.viewOf(frame)
    this.card.render(view)
    const signed = view !== null && !view.item.over && this.d.hidden() ? view : null
    this.sign.render(signed?.item ?? null, signed?.people ?? null, signed === null ? '' : this.d.emblemOf(signed.people.civ))
  }

  private viewOf(frame: FrameData): AskCardView | null {
    const { watch, now, peopleOf } = this.d
    const year = frame.worldYear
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
    const view: AskCardView = { item: this.itemOf(ask, year), people: peopleOf(ask.civ, frame), others: this.othersOf(open, ask, year), hint: watch.firstAsk ? say('civAskHint').text : undefined }
    this.last = { ask, view }
    return view
  }

  /* Its time ran out and they chose for themselves; a people that ended while it asked takes its question along. */
  private decided(ask: OpenAsk, year: number): boolean {
    const { watch } = this.d
    return !watch.asks.some((one) => keyOf(one) === keyOf(ask)) && (watch.decidedOf(ask) !== null || year >= ask.deadline)
  }

  private hold(ask: OpenAsk, view: AskCardView): void {
    this.held = { ask, view, until: this.d.now() + ASK_SENT_MS }
    this.last = null
  }

  private othersOf(open: readonly OpenAsk[], ask: OpenAsk, year: number): AskOtherView[] {
    return open
      .filter((one) => keyOf(one) !== keyOf(ask))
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

  private choose(key: string, option: number): void {
    const { last } = this
    if (last === null || last.view.item.key !== key) {
      return
    }
    const { item } = last.view
    const label = option < 0 ? LET_THEM_DECIDE : (item.options.find((o) => o.option === option)?.label ?? '')
    this.hold(last.ask, { ...last.view, item: { ...item, sent: option, over: true, said: sentText(label) } })
    this.d.watch.choose(last.ask, option)
  }

  private show(key: string): void {
    const ask = [...this.d.watch.asks, ...(this.held === null ? [] : [this.held.ask])].find((one) => keyOf(one) === key)
    const frame = this.d.latest()
    const where = ask === undefined || frame === null ? null : this.d.watch.whereOf(ask.civ, frame)
    if (where !== null) {
      this.d.focus(where)
    }
  }
}
