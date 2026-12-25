import { artBox } from '../artUnit'
import { cardSprite } from '../cardSprite'
import { EMBLEM_LARGE } from '../civIcons'
import { element, setText } from '../dom'
import type { KeyPicture, PeopleKeyView } from './peopleCard.types'
import { iconSvg } from '../icons'
import { attachElementTip, refreshElementTip, type TipLayer } from '../tooltip'

function pictureOf(picture: KeyPicture): HTMLElement {
  if ('ui' in picture) {
    const node = element('span', 'life-pic')
    node.innerHTML = iconSvg(picture.ui)
    return node
  }
  if ('url' in picture) {
    return cardSprite(picture.url)
  }
  const node = element('span', 'civ-emblem')
  artBox(node, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
  node.style.backgroundImage = picture.shield === '' ? '' : `url(${picture.shield})`
  return node
}

/* What the press itself changes may change the key at once, for this long. */
const OWN_PRESS_MS = 600

/* How long a key takes no press once it stands for something new: a question or the end of one, and the next people after a press on one of the keys. */
const ASKED_MS = 900
const NEXT_MS = 400

const sigOf = (v: PeopleKeyView): string => [v.id, JSON.stringify(v.picture), v.label, v.does, v.tip, v.look, v.off].join('|')

/* One of the three wide keys of the people's card (LB-147). The node stays in its place for good and only what it shows changes, so the focus is never lost; and it never turns into another key under the pointer or the keyboard's focus: that waits until they have left it, unless the player's own press brought it or the key takes no press. A question, its end and another people change all the keys at once (renew): then no press counts until the pointer has left the key or, where the player could expect the change, a short moment is over. A press always does what the key says at that moment. */
export class PeopleKey {
  readonly root: HTMLButtonElement
  private readonly label = element('span', 'people-label')
  private readonly does = element('span', 'people-does')
  private readonly words = element('span', 'people-words')
  private shown: PeopleKeyView | null = null
  private waiting: PeopleKeyView | null = null
  private over = false
  private sig = ''
  private pressedAt = Number.NEGATIVE_INFINITY
  /* No press counts before this time. */
  private inertTill = Number.NEGATIVE_INFINITY

  constructor(private readonly tips: TipLayer) {
    this.root = element('button', 'btn-text people-key')
    this.root.type = 'button'
    this.words.append(this.label, this.does)
    attachElementTip(tips, this.root)
    this.root.addEventListener('click', () => {
      if (this.shown !== null && !this.shown.off && !this.inert) {
        this.pressedAt = performance.now()
        this.shown.run()
      }
    })
    this.root.addEventListener('pointerenter', () => {
      this.over = true
    })
    this.root.addEventListener('pointerleave', () => {
      this.over = false
      this.inertTill = Number.NEGATIVE_INFINITY
      this.settle()
      this.turn()
    })
    this.root.addEventListener('blur', () => this.turn())
  }

  get id(): string {
    return this.shown?.id ?? ''
  }

  /* The player pressed it a moment ago. */
  get justPressed(): boolean {
    return performance.now() - this.pressedAt <= OWN_PRESS_MS
  }

  private get inert(): boolean {
    return performance.now() < this.inertTill
  }

  /* The keys stand for something new now, whatever the pointer is on. `asked`: a question came, changed or went; else another people came onto the card, by a press on one of the keys (`own`) or by itself. */
  renew(asked: boolean, own: boolean): void {
    const guard = asked ? ASKED_MS : own ? NEXT_MS : this.over ? Number.POSITIVE_INFINITY : 0
    this.waiting = null
    this.shown = null
    this.inertTill = performance.now() + guard
    this.settle()
  }

  show(view: PeopleKeyView): void {
    this.settle()
    if (this.shown !== null && this.shown.id !== view.id && this.held()) {
      this.waiting = view
      return
    }
    this.waiting = null
    this.paint(view)
  }

  /* The card went, or shows another people: nothing is under the pointer that the player could mean. */
  forget(): void {
    this.over = false
    this.waiting = null
    this.shown = null
    this.inertTill = Number.NEGATIVE_INFINITY
    this.settle()
  }

  private settle(): void {
    this.root.classList.toggle('is-new', this.inert)
  }

  private held(): boolean {
    return this.shown?.off !== true && !this.justPressed && (this.over || this.root.matches(':focus-visible'))
  }

  private turn(): void {
    const { waiting } = this
    if (waiting !== null && !this.held()) {
      this.waiting = null
      this.paint(waiting)
    }
  }

  private paint(view: PeopleKeyView): void {
    this.shown = view
    const sig = sigOf(view)
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    const { root } = this
    setText(this.label, view.label)
    setText(this.does, view.does)
    root.replaceChildren(pictureOf(view.picture), this.words)
    root.dataset.key = view.id
    root.dataset.tip = view.tip
    root.classList.toggle('is-wanted', view.look === 'wanted')
    if (view.look === 'on' || view.look === 'off') {
      root.setAttribute('aria-pressed', String(view.look === 'on'))
    } else {
      root.removeAttribute('aria-pressed')
    }
    if (view.off) {
      root.setAttribute('aria-disabled', 'true')
    } else {
      root.removeAttribute('aria-disabled')
    }
    refreshElementTip(this.tips, root)
  }
}
