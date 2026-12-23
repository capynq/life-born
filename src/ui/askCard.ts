import { askAnswer } from './askAnswer'
import { ALONE_ICON, ANSWER_ICON } from './askCard.constants'
import { ASK_TEXT, askedText, LET_THEM_DECIDE, otherAskTip } from './askText'
import { artBox } from './artUnit'
import { cardSprite } from './cardSprite'
import type { AskOption } from './civAsks'
import { CivBadge } from './civBadge'
import { EMBLEM_LARGE, EMBLEM_SMALL, iconUrl, type CivIcon } from './civIcons'
import { CivPortrait } from './civPortrait'
import type { CivTabView } from './civTab'
import { element, setText } from './dom'
import { guideButton } from './guideButton'
import { HeadFit } from './headFit'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export interface AskItemView {
  key: string
  tp: number
  icon: CivIcon
  title: string
  question: string
  options: readonly AskOption[]
  left: string
  /* The answer that stands pressed: the one the player sent (-1 for "let them decide") or the one they took themselves; null for none. */
  sent: number | null
  /* It takes no answer any more; `said` tells why, in the hint's place. */
  over: boolean
  said: string
}

/* Another people that waits for an answer. */
export interface AskOtherView {
  key: string
  name: string
  hue: string
  emblem: string
  title: string
  left: string
}

export interface AskCardView {
  item: AskItemView
  people: CivTabView
  others: readonly AskOtherView[]
  /* How to answer, until the first answer. */
  hint: string | undefined
}

export interface AskCardHandlers {
  choose(key: string, option: number): void
  show(key: string): void
  pick(key: string): void
  keysOff(): boolean
  /* The card came or went. */
  shown(on: boolean): void
}

function typing(target: EventTarget | null): boolean {
  const node = target as HTMLElement | null
  return node !== null && ((node.tagName === 'INPUT' && (node as HTMLInputElement).type !== 'range') || node.tagName === 'TEXTAREA' || node.isContentEditable === true)
}

/* A question of a saved world's people (LB-9 C5, LB-135) in the place of the card: whose it is, the turning point, their state and the years left, one sentence, and the answers as wide keys, the last one letting them decide; the shields of other peoples that wait bring theirs up. It is a card of its own over the one of what is selected, which the style sheet hides meanwhile and which comes back as it was. Keys 1 to 4 pick the answers in the order shown. */
export class AskCard {
  readonly root: HTMLDivElement
  private readonly portrait = new CivPortrait()
  private readonly emblem: HTMLSpanElement
  private readonly name: HTMLElement
  private readonly icon = cardSprite()
  private readonly title: HTMLSpanElement
  private readonly badge: CivBadge
  private readonly others: HTMLDivElement
  private readonly left: HTMLSpanElement
  private readonly question: HTMLSpanElement
  private readonly hint: HTMLSpanElement
  private readonly answers: HTMLDivElement
  private readonly fit: HeadFit
  private headSig = ''
  private answerSig = ''
  private otherSig = ''
  private current: AskItemView | null = null
  /* Outside the card, so that it is there before the words are. */
  private readonly voice = element('div', 'ask-voice')
  /* What had the focus before the card came. */
  private back: Element | null = null

  constructor(
    private readonly parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: AskCardHandlers,
  ) {
    this.root = element('div', 'panel card ask-card is-civ')
    this.root.setAttribute('role', 'region')
    this.root.setAttribute('aria-label', ASK_TEXT.region)
    this.root.tabIndex = -1
    this.voice.setAttribute('aria-live', 'polite')
    parent.append(this.voice)
    const view = element('div', 'card-view')
    view.append(this.portrait.root)
    this.emblem = element('span', 'civ-emblem card-civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.name = element('b', 'card-civ-name')
    this.title = element('span')
    const what = element('span', 'ask-title')
    what.append(this.icon, this.title)
    this.badge = new CivBadge(tips)
    this.others = element('div', 'ask-others')
    this.others.setAttribute('role', 'group')
    this.others.setAttribute('aria-label', ASK_TEXT.others)
    this.left = element('span', 'ask-left')
    const show = element('button', 'btn-text ask-show', ASK_TEXT.show)
    show.type = 'button'
    show.dataset.tip = ASK_TEXT.showTip
    attachElementTip(tips, show)
    show.addEventListener('click', () => {
      if (this.current !== null) {
        this.h.show(this.current.key)
      }
    })
    const head = element('div', 'card-head ask-head')
    head.append(this.emblem, this.name, what, this.badge.root, this.others, this.left, show)
    this.fit = new HeadFit(head)
    this.question = element('span', 'ask-question')
    this.hint = element('span', 'ask-hint')
    attachElementTip(tips, this.hint)
    const say = element('div', 'line ask-say')
    say.append(this.question, this.hint)
    this.answers = element('div', 'ask-answers')
    this.answers.setAttribute('role', 'group')
    this.answers.setAttribute('aria-label', ASK_TEXT.answers)
    const body = element('div', 'card-body')
    body.append(head, say, this.answers)
    this.root.append(view, body, guideButton('ask', true))
    window.addEventListener('keydown', (event) => this.onKey(event))
  }

  /* While one is shown the parent carries `is-asking`: the card it covers and the map tips stand aside. */
  render(view: AskCardView | null): void {
    this.current = view?.item ?? null
    if (view === null) {
      if (this.root.isConnected) {
        this.leave()
      }
      return
    }
    const { item, people, others } = view
    this.showHead(item, people)
    this.showAnswers(item)
    this.showOthers(others)
    setText(this.hint, item.over ? item.said : (view.hint ?? '').split(' · ')[0])
    this.hint.dataset.tip = item.over ? '' : (view.hint ?? '')
    this.hint.classList.toggle('is-sent', item.over)
    setText(this.voice, item.over ? item.said : askedText(people.name, item.title, item.question))
    if (!this.root.isConnected) {
      this.back = document.activeElement
      this.parent.append(this.root)
      this.parent.classList.add('is-asking')
      this.h.shown(true)
    }
    this.fit.sync(`${this.headSig}|${(people.badge ?? people.stage).text}|${others.length}|${item.left.length}`)
  }

  /* The card it covered is back, and so is the focus, if nothing took it meanwhile. */
  private leave(): void {
    const at = document.activeElement
    const free = at === null || at === document.body || this.root.contains(at)
    this.root.remove()
    this.parent.classList.remove('is-asking')
    setText(this.voice, '')
    this.h.shown(false)
    if (free && this.back instanceof HTMLElement && this.back !== document.body && this.back.isConnected) {
      this.back.focus({ preventScroll: true })
    }
    this.back = null
  }

  private showHead(item: AskItemView, people: CivTabView): void {
    this.root.style.setProperty('--civ-hue', people.hue)
    this.root.classList.toggle('is-ended', people.ended)
    this.portrait.show(people.civ, people.name, people.face ?? null, undefined, people.paused)
    this.badge.show(people.badge ?? { ...people.stage, tone: 'calm' })
    setText(this.left, item.left)
    const sig = `${people.name}|${people.crest}|${item.key}`
    if (sig !== this.headSig) {
      this.headSig = sig
      this.emblem.style.backgroundImage = people.crest === '' ? '' : `url(${people.crest})`
      setText(this.name, people.name)
      this.icon.style.backgroundImage = `url(${iconUrl(item.icon)})`
      setText(this.title, item.title)
      setText(this.question, item.question)
    }
  }

  /* Built once a question; an answer only presses its key and rests the others. The next question never finds the focus on an answer. */
  private showAnswers(item: AskItemView): void {
    const sig = `${item.key}|${item.options.map((o) => o.label + o.effect + (o.alone ?? '')).join(',')}`
    if (sig !== this.answerSig) {
      const same = this.answerSig.startsWith(`${item.key}|`)
      const held = Array.from(this.answers.children).findIndex((node) => node === document.activeElement)
      this.answerSig = sig
      this.answers.style.setProperty('--answers', String(item.options.length + 1))
      this.root.classList.toggle('is-many', item.options.length > 2)
      this.answers.replaceChildren(
        ...item.options.map((o, k) => askAnswer(this.tips, { n: k + 1, icon: ANSWER_ICON[item.tp]?.[o.option] ?? ALONE_ICON, label: o.label, effect: o.effect, alone: o.alone }, () => this.h.choose(item.key, o.option))),
        askAnswer(this.tips, { n: item.options.length + 1, icon: ALONE_ICON, label: LET_THEM_DECIDE, effect: '', tip: ASK_TEXT.letTip }, () => this.h.choose(item.key, -1)),
      )
      if (held >= 0) {
        const again = same ? (this.answers.children[held] as HTMLElement | undefined) : undefined
        ;(again ?? this.root).focus({ preventScroll: true })
      }
    }
    const picks = [...item.options.map((o) => o.option), -1]
    Array.from(this.answers.children).forEach((node, k) => {
      const button = node as HTMLButtonElement
      const chosen = picks[k] === item.sent
      button.setAttribute('aria-pressed', String(chosen))
      button.disabled = item.over && !chosen
    })
  }

  private showOthers(others: readonly AskOtherView[]): void {
    const sig = others.map((o) => `${o.key}${o.emblem}${o.hue}`).join('|')
    if (sig !== this.otherSig) {
      this.otherSig = sig
      this.others.hidden = others.length === 0
      const held = Array.from(this.others.children).find((node) => node === document.activeElement) as HTMLElement | undefined
      this.others.replaceChildren(...others.map((o) => this.otherKey(o)))
      if (held !== undefined) {
        const again = Array.from(this.others.children).find((node) => (node as HTMLElement).dataset.ask === held.dataset.ask) as HTMLElement | undefined
        ;(again ?? this.root).focus({ preventScroll: true })
      }
    }
    others.forEach((o, k) => {
      const node = this.others.children[k] as HTMLButtonElement
      const tip = otherAskTip(o.name, o.title, o.left)
      if (node.dataset.tip !== tip) {
        node.dataset.tip = tip
        node.setAttribute('aria-label', tip)
        refreshElementTip(this.tips, node)
      }
    })
  }

  private otherKey(o: AskOtherView): HTMLButtonElement {
    const button = element('button', 'btn ask-other')
    button.type = 'button'
    button.dataset.ask = o.key
    button.style.setProperty('--civ-hue', o.hue)
    const emblem = element('span', 'civ-emblem')
    artBox(emblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    emblem.style.backgroundImage = o.emblem === '' ? '' : `url(${o.emblem})`
    button.append(emblem)
    attachElementTip(this.tips, button)
    button.addEventListener('click', () => this.h.pick(o.key))
    return button
  }

  private onKey(event: KeyboardEvent): void {
    const item = this.current
    if (item === null || item.over || event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || this.h.keysOff()) {
      return
    }
    const n = Number.parseInt(event.key, 10)
    if (!Number.isInteger(n) || n < 1 || n > item.options.length + 1) {
      return
    }
    event.preventDefault()
    this.h.choose(item.key, n <= item.options.length ? item.options[n - 1].option : -1)
  }
}
