import { artBox } from './artUnit'
import { CivBadge } from './civBadge'
import { EMBLEM_LARGE, EMBLEM_SMALL } from './civIcons'
import { CivPortrait } from './civPortrait'
import type { CivTabView } from './civTab'
import { element, setText } from './dom'
import { guideButton } from './guideButton'
import { HeadFit } from './headFit'
import { LifeKeys, type LifeSide, type OtherSide } from './lifeKeys'
import type { StripHeir, StripView } from './lifeLine.types'
import { LifeTally } from './lifeTally'
import { LIFE_TEXT } from './lifeText'
import { LifeTrack, type LifeTrackHandlers } from './lifeTrack'
import { attachElementTip, type TipLayer } from './tooltip'
import { WatchEarlier } from './watchEarlier'

export interface LifeCardHandlers extends LifeTrackHandlers {
  stop(): void
  frame(): void
  heir(civ: number): void
  lookEarlier?(civ: number, index: number, at: HTMLElement): void
  /* The life line came, went or gave way to the card of what is selected. */
  turned(): void
}

/* The card of what is selected, as the life line sees it: whether it is open, the end of its head where the keys stand, its own keys, whose people it shows (-1 for none) and what the key to it shows. */
export interface LifeHost {
  readonly isOpen: boolean
  readonly ends: HTMLElement
  readonly acts: HTMLElement
  readonly peopleShown: number
  sideKey(): OtherSide
}

/* Puts nodes at the end of `host`; the one that held the focus has it again. */
function moveInto(host: HTMLElement, nodes: readonly HTMLElement[]): void {
  if (nodes.every((node) => node.parentElement === host)) {
    return
  }
  const held = document.activeElement
  host.append(...nodes)
  if (held instanceof HTMLElement && held !== document.activeElement && nodes.some((node) => node.contains(held))) {
    held.focus({ preventScroll: true })
  }
}

/* The people watched, in the place of the card (LB-124 watch, LB-135): its portrait, shield (click: frame them again), name, stars, heirs and state in the head, and its life line under it. It is a card of its own over the one of what is selected; two small keys in the head switch between them, and the selected card's own keys stand here too while it is the same people's. A people that broke apart shows its heirs' emblems (click: watch that one); after a hand-over the parent's grey emblem stands by the new one for a moment. */
export class LifeCard {
  readonly root: HTMLDivElement
  private readonly keys: LifeKeys
  private readonly head: HTMLDivElement
  private readonly pane: HTMLDivElement
  private readonly portrait = new CivPortrait()
  private readonly emblem: HTMLButtonElement
  private readonly name: HTMLElement
  private readonly tally: LifeTally
  private readonly badge: CivBadge
  private readonly heirs: HTMLDivElement
  private readonly from: HTMLSpanElement
  private readonly earlier: WatchEarlier
  private readonly track: LifeTrack
  private readonly fit: HeadFit
  private side: LifeSide = 'life'
  private shown: LifeSide | null = null
  private civ = -1
  private headSig = ''
  private heirSig = ''
  private fromSig = ''

  constructor(
    private readonly parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly host: LifeHost,
    private readonly h: LifeCardHandlers,
  ) {
    this.root = element('div', 'panel card life-card is-civ')
    this.root.setAttribute('role', 'region')
    this.root.setAttribute('aria-label', LIFE_TEXT.region)
    const view = element('div', 'card-view')
    view.append(this.portrait.root)
    this.from = element('span', 'life-from civ-emblem')
    artBox(this.from, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    this.from.hidden = true
    this.from.tabIndex = 0
    this.from.setAttribute('role', 'img')
    attachElementTip(tips, this.from)
    this.emblem = element('button', 'life-emblem card-civ-emblem civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.emblem.type = 'button'
    this.emblem.dataset.tip = LIFE_TEXT.frame
    this.emblem.setAttribute('aria-label', LIFE_TEXT.frame)
    attachElementTip(tips, this.emblem)
    this.emblem.addEventListener('click', () => h.frame())
    this.name = element('b', 'card-civ-name')
    this.tally = new LifeTally(tips)
    this.heirs = element('div', 'life-heirs')
    this.heirs.hidden = true
    this.badge = new CivBadge(tips)
    this.keys = new LifeKeys(tips, (side) => this.turn(side), () => h.stop())
    const who = element('div', 'life-who')
    who.append(this.from, this.emblem, this.name, this.tally.root, this.heirs, this.badge.root)
    this.head = element('div', 'card-head life-head')
    this.head.append(who)
    this.fit = new HeadFit(who)
    this.earlier = new WatchEarlier(tips, (civ, index, at) => h.lookEarlier?.(civ, index, at))
    this.track = new LifeTrack(tips, h)
    this.pane = element('div', 'life-pane')
    this.pane.append(this.earlier.node, this.track.root)
    const body = element('div', 'card-body')
    body.append(this.head, this.pane)
    this.root.append(view, body, guideButton('watch', true))
  }

  get trackSize(): { width: number; scale: number } {
    return this.track.size
  }

  /* Watching began: the life line opens; the side the player picks then stays until it ends. */
  open(civ: number): void {
    this.side = 'life'
    this.root.classList.remove('is-leaving')
    this.sync(civ)
  }

  hide(): void {
    if (this.shown === null) {
      return
    }
    this.shown = null
    this.keys.root.remove()
    moveInto(this.host.ends, [this.host.acts])
    this.root.remove()
    this.root.classList.remove('is-leaving')
    this.parent.classList.remove('is-life', 'is-lone')
    this.track.forget()
    this.tally.forget()
    this.h.turned()
  }

  /* The gentle exit: a short fade before `hide` (none under reduced motion). */
  fadeOut(): void {
    this.root.classList.add('is-leaving')
  }

  private turn(side: LifeSide): void {
    this.side = side
    this.sync(this.civ)
  }

  /* Each tick while watching: the side to show, the life line alone while nothing is selected, and the keys in the head that shows. */
  sync(civ: number): void {
    const { host, parent, keys, head } = this
    const side = host.isOpen ? this.side : 'life'
    const same = host.isOpen && host.peopleShown === civ
    this.civ = civ
    keys.show(side, host.isOpen ? host.sideKey() : null)
    if (!this.root.isConnected) {
      parent.append(this.root)
    }
    parent.classList.toggle('is-life', side === 'life')
    parent.classList.toggle('is-lone', side === 'life' && !same)
    if (side === 'life') {
      moveInto(head, same ? [keys.root, host.acts] : [keys.root])
      moveInto(host.ends, same ? [] : [host.acts])
    } else {
      moveInto(host.ends, [keys.root, host.acts])
    }
    if (side !== this.shown) {
      this.shown = side
      this.h.turned()
    }
  }

  render(view: StripView, people: CivTabView | null, at: number, still: boolean): void {
    const { root } = this
    root.classList.toggle('is-still', still)
    root.style.setProperty('--civ-hue', view.hue)
    root.classList.toggle('is-ended', view.ended)
    const name = people?.name ?? view.name
    const sig = `${name}|${view.emblem}`
    if (sig !== this.headSig) {
      this.headSig = sig
      this.emblem.style.backgroundImage = view.emblem === '' ? '' : `url(${view.emblem})`
      setText(this.name, name)
      this.tally.forget()
    }
    if (people !== null) {
      this.portrait.show(people.civ, people.name, people.face ?? null, undefined, people.paused)
      this.badge.show(people.badge ?? { ...people.stage, tone: 'calm' })
    }
    this.tally.show(view.count)
    this.renderHeirs(view.heirs)
    this.renderFrom(view.from)
    this.fit.sync(`${this.headSig}|${people?.badge?.text ?? people?.stage.text ?? ''}|${view.count?.stars ?? ''}|${this.heirSig}|${this.fromSig}`)
    this.track.render(view, at, still)
    this.earlier.render(view.earlier ?? null)
    this.pane.classList.toggle('has-world', this.track.worldOpen)
  }

  private renderHeirs(heirs: readonly StripHeir[]): void {
    const sig = heirs.map((h) => `${h.civ}${h.emblem}${h.tip}`).join('|')
    if (sig === this.heirSig) {
      return
    }
    this.heirSig = sig
    this.heirs.hidden = heirs.length === 0
    this.heirs.replaceChildren(
      ...heirs.map((h) => {
        const b = element('button', 'life-heir civ-emblem')
        artBox(b, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
        b.type = 'button'
        b.style.backgroundImage = h.emblem === '' ? '' : `url(${h.emblem})`
        b.dataset.tip = h.tip
        b.setAttribute('aria-label', h.tip)
        attachElementTip(this.tips, b)
        b.addEventListener('click', () => this.h.heir(h.civ))
        return b
      }),
    )
  }

  private renderFrom(from: StripView['from']): void {
    const sig = from === null ? '' : `${from.civ}|${from.emblem}`
    if (sig === this.fromSig) {
      return
    }
    this.fromSig = sig
    this.from.hidden = from === null
    this.from.style.backgroundImage = from === null || from.emblem === '' ? '' : `url(${from.emblem})`
    this.from.dataset.tip = from?.tip ?? ''
    this.from.setAttribute('aria-label', from?.tip ?? '')
  }
}
