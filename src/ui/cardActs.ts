import { CLOSE_TIP } from './actions'
import { CARD_TEXT, SAVE_TIP, UNSAVE_TIP } from './cardText'
import { element, iconButton } from './dom'
import type { IconName } from './icons'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export interface CardActHandlers {
  onFollow(): void
  onBookmark(): void
  onClose(): void
  onToggleClouds(): void
}

/* The keys at the right end of the card's head (LB-135): clouds (in a close-up), follow, save, more, close. Each is a picture; its words are its tip. */
export class CardActs {
  readonly root: HTMLDivElement
  readonly clouds: HTMLButtonElement
  readonly follow: HTMLButtonElement
  readonly bookmark: HTMLButtonElement
  readonly more: HTMLButtonElement

  constructor(
    private readonly tips: TipLayer,
    h: CardActHandlers,
  ) {
    this.root = element('div', 'card-actions')
    this.clouds = this.key('clouds', 'clouds-button', CARD_TEXT.cloudsOn, () => h.onToggleClouds())
    this.clouds.hidden = true
    this.follow = this.key('pin', 'card-follow', CARD_TEXT.follow, () => h.onFollow())
    this.bookmark = this.key('star', 'card-bookmark', SAVE_TIP, () => h.onBookmark())
    this.more = this.key('more', 'card-more-toggle', CARD_TEXT.more, () => {})
    this.root.append(this.clouds, this.follow, this.bookmark, this.more, this.key('close', 'card-shut', CLOSE_TIP, () => h.onClose()))
  }

  setClouds(on: boolean): void {
    this.press(this.clouds, on, on ? CARD_TEXT.cloudsOn : CARD_TEXT.cloudsOff)
  }

  /* `gone`: there is nothing to follow any more. */
  setFollow(on: boolean, gone: boolean): void {
    this.follow.hidden = gone
    this.follow.disabled = gone
    this.press(this.follow, on, on ? CARD_TEXT.following : CARD_TEXT.follow)
  }

  setBookmark(on: boolean): void {
    this.press(this.bookmark, on, on ? UNSAVE_TIP : SAVE_TIP)
  }

  private press(node: HTMLButtonElement, on: boolean, tip: string): void {
    node.setAttribute('aria-pressed', String(on))
    if (node.dataset.tip !== tip) {
      node.dataset.tip = tip
      node.setAttribute('aria-label', tip)
      refreshElementTip(this.tips, node)
    }
  }

  private key(icon: IconName, name: string, tip: string, act: () => void): HTMLButtonElement {
    const node = iconButton(icon, tip, `btn ${name}`)
    node.dataset.tip = tip
    attachElementTip(this.tips, node)
    node.addEventListener('click', act)
    return node
  }
}
