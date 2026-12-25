import { attachElementTip, refreshElementTip, type TipLayer } from '../tooltip'

export interface StoryPicture<T> {
  readonly node: HTMLElement
  /* Sets the words that change while the picture stays. */
  say?(one: T): void
}

interface Kept<T> {
  look: string
  picture: StoryPicture<T>
}

/* One row of the look-back. A picture keeps its node for as long as it looks the same, so a press, the focus and an open tip outlive the words that change each second. */
export class StoryRow<T extends { key: string; tip: string }> {
  private kept = new Map<string, Kept<T>>()
  private sig = ''

  constructor(
    readonly root: HTMLElement,
    private readonly d: {
      tips: TipLayer
      /* Takes the focus of a picture that goes. */
      home: HTMLElement
      lookOf(one: T): unknown
      make(one: T): StoryPicture<T>
    },
  ) {}

  /* True when anything in the row changed. */
  show(list: readonly T[]): boolean {
    const sig = JSON.stringify(list)
    if (sig === this.sig) {
      return false
    }
    this.sig = sig
    const at = document.activeElement
    const held = at instanceof HTMLElement && this.root.contains(at) ? at.dataset.story : undefined
    this.root.hidden = list.length === 0
    const next = new Map(list.map((one) => [one.key, this.pictureOf(one)]))
    for (const [key, { picture }] of this.kept) {
      if (next.get(key)?.picture !== picture) {
        this.d.tips.hide(picture.node)
        picture.node.remove()
      }
    }
    this.kept = next
    this.order([...next.values()].map(({ picture }) => picture.node))
    if (held !== undefined) {
      const again = next.get(held)?.picture.node ?? this.d.home
      if (document.activeElement !== again) {
        again.focus({ preventScroll: true })
      }
    }
    return true
  }

  private pictureOf(one: T): Kept<T> {
    const look = JSON.stringify(this.d.lookOf(one))
    const before = this.kept.get(one.key)
    const kept = before?.look === look ? before : { look, picture: this.d.make(one) }
    const { node } = kept.picture
    if (kept !== before) {
      node.dataset.story = one.key
      attachElementTip(this.d.tips, node)
    }
    if (node.dataset.tip !== one.tip) {
      node.dataset.tip = one.tip
      node.setAttribute('aria-label', one.tip)
      refreshElementTip(this.d.tips, node)
    }
    kept.picture.say?.(one)
    return kept
  }

  /* Moves only what stands in the wrong place: a node that is moved loses its press. */
  private order(nodes: readonly HTMLElement[]): void {
    nodes.forEach((node, k) => {
      if (this.root.children[k] === node) {
        return
      }
      if (k === 0) {
        this.root.prepend(node)
      } else {
        nodes[k - 1].after(node)
      }
    })
  }
}
