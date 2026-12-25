import type { AskOtherView } from '../ask.types'
import { otherAskTip } from '../askText'
import { artBox } from '../artUnit'
import { cardSprite } from '../cardSprite'
import { EMBLEM_LARGE, EMBLEM_SMALL } from '../civIcons'
import { CivPortrait } from '../civPortrait'
import { element, iconButton, setText } from '../dom'
import { guideButton, setGuide } from '../guideButton'
import { HeadFit } from '../headFit'
import type { IconName } from '../icons'
import type { PeopleCardView } from './peopleCard.types'
import { PeopleKey } from './peopleKey'
import { isOver, PEOPLE_TEXT } from './peopleText'
import { LifeTally } from '../lifeTally'
import { attachElementTip, refreshElementTip, type TipLayer } from '../tooltip'

export interface PeopleCardHandlers {
  frame(): void
  back(anchor: HTMLElement): void
  more(): void
  eye(): void
  close(): void
  ask(key: string): void
  /* The card came, went or gave way to the card of what is selected. */
  turned(): void
}

const MOODS = ['thrive', 'calm', 'warn', 'danger', 'ended', 'joined'] as const

/* A people on the card (LB-147), the one card for watching it, for a selected one, for its question and for its end: its portrait, shield (click: frame them), name and stars in the head with four small keys; how it is now in a picture, two words and one line; and three wide keys that always stand in the same places. It stands over the card of what is selected (#ui.is-people), which comes back as it was. */
export class PeopleCard {
  readonly root: HTMLDivElement
  private readonly portrait = new CivPortrait()
  private readonly emblem: HTMLButtonElement
  private readonly name = element('b', 'card-civ-name')
  private readonly tally: LifeTally
  private readonly others = element('div', 'ask-others')
  private readonly left = element('span', 'ask-left')
  private readonly lookBack: HTMLButtonElement
  private readonly more: HTMLButtonElement
  private readonly eye: HTMLButtonElement
  private readonly shut: HTMLButtonElement
  private readonly let: PeopleKey
  private readonly icon = cardSprite()
  private readonly title = element('div', 'people-title')
  private readonly why = element('div', 'people-why')
  private readonly keys: readonly PeopleKey[]
  private readonly guide = guideButton('civ', true)
  private readonly fit: HeadFit
  /* Outside the card, so that it is there before the words are. */
  private readonly voice = element('div', 'ask-voice')
  private readonly sigs: Record<string, string> = {}
  private civ = -1
  /* The question whose answers the keys hold, '' for none. */
  private asked = ''
  /* What had the focus before the card came. */
  private returnTo: Element | null = null

  constructor(
    private readonly parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: PeopleCardHandlers,
  ) {
    this.root = element('div', 'panel card people-card')
    this.root.setAttribute('role', 'region')
    this.root.tabIndex = -1
    this.voice.setAttribute('aria-live', 'polite')
    parent.append(this.voice)
    const view = element('div', 'card-view')
    view.append(this.portrait.root)
    this.emblem = element('button', 'life-emblem card-civ-emblem civ-emblem')
    this.emblem.type = 'button'
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.emblem.dataset.tip = PEOPLE_TEXT.frame
    this.emblem.setAttribute('aria-label', PEOPLE_TEXT.frame)
    attachElementTip(tips, this.emblem)
    this.emblem.addEventListener('click', () => h.frame())
    this.tally = new LifeTally(tips)
    const who = element('div', 'life-who')
    who.append(this.emblem, this.name, this.tally.root)
    this.fit = new HeadFit(who)
    this.others.setAttribute('role', 'group')
    this.others.setAttribute('aria-label', PEOPLE_TEXT.others)
    this.let = new PeopleKey(tips)
    this.let.root.className = 'btn people-let'
    this.lookBack = this.tool('hourglass', PEOPLE_TEXT.back, () => h.back(this.lookBack))
    this.lookBack.classList.add('people-back')
    this.more = this.tool('more', PEOPLE_TEXT.more, () => h.more())
    this.eye = this.tool('eye', PEOPLE_TEXT.watch, () => h.eye())
    this.eye.classList.add('people-eye')
    this.shut = this.tool('close', PEOPLE_TEXT.close, () => h.close())
    const tools = element('div', 'people-tools')
    tools.append(this.others, this.left, this.let.root, this.lookBack, this.more, this.eye, this.shut)
    const head = element('div', 'card-head people-head')
    head.append(who, tools)
    const plate = element('span', 'people-plate')
    plate.append(this.icon)
    const words = element('div', 'people-now-words')
    words.append(this.title, this.why)
    const now = element('div', 'people-now')
    now.append(plate, words)
    this.keys = [0, 1, 2].map(() => new PeopleKey(tips))
    const row = element('div', 'people-keys')
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', PEOPLE_TEXT.keys)
    row.append(...this.keys.map((key) => key.root))
    const body = element('div', 'card-body')
    body.append(head, now, row)
    this.root.append(view, body, this.guide)
  }

  get isOpen(): boolean {
    return this.root.isConnected
  }

  /* One of the three keys, for a window that opens at it. */
  keyAt(k: 0 | 1 | 2): HTMLElement {
    return this.keys[k].root
  }

  setMore(open: boolean, controls: string): void {
    this.more.setAttribute('aria-expanded', String(open))
    this.more.setAttribute('aria-controls', controls)
    this.more.classList.toggle('is-open', open)
  }

  setBack(open: boolean): void {
    this.lookBack.setAttribute('aria-expanded', String(open))
    this.lookBack.classList.toggle('is-open', open)
  }

  hide(): void {
    if (!this.root.isConnected) {
      return
    }
    const at = document.activeElement
    const free = at === null || at === document.body || this.root.contains(at)
    this.root.remove()
    this.parent.classList.remove('is-people')
    setText(this.voice, '')
    this.civ = -1
    this.asked = ''
    this.sigs.voice = ''
    for (const key of [...this.keys, this.let]) {
      key.forget()
    }
    this.h.turned()
    const { returnTo } = this
    if (free && returnTo instanceof HTMLElement && returnTo !== document.body && returnTo.isConnected) {
      returnTo.focus({ preventScroll: true })
    }
    this.returnTo = null
  }

  show(view: PeopleCardView): void {
    const { root, parent, people } = { root: this.root, parent: this.parent, people: view.people }
    const asked = view.ask?.item.key ?? ''
    if (people.civ !== this.civ || asked !== this.asked) {
      this.renewKeys(asked !== this.asked)
      this.asked = asked
    }
    if (people.civ !== this.civ) {
      this.civ = people.civ
    }
    this.showWho(view)
    this.showNow(view)
    this.showTools(view)
    view.keys.forEach((key, k) => this.keys[k].show(key))
    if (!root.isConnected) {
      const at = document.activeElement
      const inCard = at !== null && at !== document.body && at.closest('.card') !== null
      this.returnTo = at
      parent.append(root)
      parent.classList.add('is-people')
      this.h.turned()
      if (inCard) {
        root.focus({ preventScroll: true })
      }
    }
    this.fit.sync(`${people.name}|${people.crest}|${view.stars?.stars ?? ''}|${view.others.length}|${view.let === null}|${isOver(view.mood)}`)
  }

  /* Another question or people: what was meant for the old keys must not reach the new ones, by the pointer or by the keyboard. Only a player who goes on from people to people by a key keeps the focus on it. */
  private renewKeys(asked: boolean): void {
    const keys = [...this.keys, this.let]
    const own = keys.some((key) => key.justPressed)
    const focused = keys.some((key) => key.root === document.activeElement)
    for (const key of keys) {
      key.renew(asked, own)
    }
    if (focused && (asked || !own)) {
      this.root.focus({ preventScroll: true })
    }
  }

  private changed(part: string, sig: string): boolean {
    if (this.sigs[part] === sig) {
      return false
    }
    this.sigs[part] = sig
    return true
  }

  private showWho(view: PeopleCardView): void {
    const { root } = this
    const { people } = view
    this.portrait.root.classList.toggle('is-ended', people.ended)
    this.portrait.show(people.civ, people.name, people.face ?? null, undefined, people.paused)
    if (this.changed('who', `${people.hue}|${people.name}|${people.crest}`)) {
      root.style.setProperty('--civ-hue', people.hue)
      this.emblem.style.backgroundImage = people.crest === '' ? '' : `url(${people.crest})`
      setText(this.name, people.name)
    }
    this.tally.show(view.stars)
    if (this.changed('region', `${view.ask !== null}|${view.mood}`)) {
      root.setAttribute('aria-label', view.ask !== null ? PEOPLE_TEXT.asks : isOver(view.mood) ? PEOPLE_TEXT.ended : PEOPLE_TEXT.region)
      setGuide(this.guide, view.ask === null ? 'civ' : 'ask')
    }
  }

  private showNow(view: PeopleCardView): void {
    if (this.changed('mood', view.mood)) {
      for (const mood of MOODS) {
        this.root.classList.toggle(`is-${mood}`, mood === view.mood)
      }
    }
    this.root.classList.toggle('is-asked', view.ask !== null)
    if (this.changed('now', `${view.title}|${view.why}|${view.icon}`)) {
      setText(this.title, view.title)
      setText(this.why, view.why)
      this.icon.style.backgroundImage = `url(${view.icon})`
    }
    if (view.ask !== null || isOver(view.mood) || view.mood === 'danger') {
      const words = [view.people.name, view.title, ...(view.mood === 'danger' && view.ask === null ? [] : [view.why])].join(' · ')
      if (this.changed('voice', words)) {
        setText(this.voice, words)
      }
    }
  }

  private showTools(view: PeopleCardView): void {
    const ended = isOver(view.mood)
    const { ask } = view
    this.lookBack.hidden = ended
    this.eye.hidden = ended
    this.shut.hidden = ask !== null
    this.let.root.hidden = view.let === null
    if (view.let !== null) {
      this.let.show(view.let)
    }
    setText(this.left, ask?.item.left ?? '')
    this.left.hidden = (ask?.item.left ?? '') === ''
    /* A key that goes hands the focus to the card, never to the page behind it. */
    if ([this.lookBack, this.eye, this.shut, this.let.root].some((key) => key.hidden && key === document.activeElement)) {
      this.root.focus({ preventScroll: true })
    }
    this.showOthers(view.others)
    if (this.changed('eye', String(view.watching))) {
      const tip = view.watching ? PEOPLE_TEXT.unwatch : PEOPLE_TEXT.watch
      this.eye.setAttribute('aria-pressed', String(view.watching))
      this.eye.dataset.tip = tip
      this.eye.setAttribute('aria-label', tip)
      refreshElementTip(this.tips, this.eye)
    }
  }

  private showOthers(others: readonly AskOtherView[]): void {
    if (this.changed('others', others.map((o) => `${o.key}${o.emblem}${o.hue}`).join('|'))) {
      const at = document.activeElement
      const held = at instanceof HTMLElement && this.others.contains(at) ? at.dataset.ask : undefined
      this.others.hidden = others.length === 0
      this.others.replaceChildren(...others.map((o) => this.otherKey(o)))
      if (held !== undefined) {
        const again = [...this.others.children].find((node) => (node as HTMLElement).dataset.ask === held) as HTMLElement | undefined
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
    button.addEventListener('click', () => this.h.ask(o.key))
    return button
  }

  private tool(icon: IconName, tip: string, act: () => void): HTMLButtonElement {
    const node = iconButton(icon, tip)
    node.dataset.tip = tip
    attachElementTip(this.tips, node)
    node.addEventListener('click', act)
    return node
  }
}
