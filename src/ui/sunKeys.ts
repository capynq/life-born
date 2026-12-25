import { CARD_TEXT, starTip } from './cardText'
import { element } from './dom'
import { StarPortrait, type StarLook } from './starPortrait'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { SUN_KEY_ART, SUN_KEY_LEAST, SUN_KEY_MOST } from './sunKeys.constants'

export interface SunKeysView {
  suns: readonly { name: string; look: StarLook }[]
  /* The one body the two make when they share a skin. */
  whole?: StarLook | undefined
  /* The star the card shows, or null. */
  current: number | null
}

/* A key's picture; the key itself has the words. */
export function keyPicture(): StarPortrait {
  const picture = new StarPortrait(SUN_KEY_ART)
  picture.canvas.className = 'art'
  picture.canvas.removeAttribute('role')
  picture.canvas.removeAttribute('aria-label')
  picture.canvas.setAttribute('aria-hidden', 'true')
  return picture
}

/* The two stars of a pair in the card's row of pictures (LB-137), each as it looks and as big against the other as on the map. */
export class SunKeys {
  readonly root: HTMLDivElement
  private readonly keys: { node: HTMLButtonElement; picture: StarPortrait }[]

  constructor(
    private readonly tips: TipLayer,
    pick: (sun: 0 | 1) => void,
  ) {
    this.root = element('div', 'sun-keys')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', CARD_TEXT.suns)
    this.root.hidden = true
    this.keys = ([0, 1] as const).map((sun) => {
      const node = element('button', 'btn sys-sun')
      node.type = 'button'
      const picture = keyPicture()
      node.append(picture.canvas)
      attachElementTip(tips, node)
      node.addEventListener('click', () => {
        if (node.getAttribute('aria-current') === null) {
          pick(sun)
        }
      })
      this.root.append(node)
      return { node, picture }
    })
  }

  /* `framed`: the card's own side is open, not its people's. */
  show(view: SunKeysView | null, framed: boolean): void {
    this.root.hidden = view === null
    if (view === null) {
      return
    }
    const most = Math.max(...view.suns.map(({ look }) => look.radius))
    view.suns.forEach(({ name, look }, k) => {
      const { node, picture } = this.keys[k]
      const here = view.current === k
      node.classList.toggle('is-current', here && framed)
      if (here) {
        node.setAttribute('aria-current', 'true')
      } else {
        node.removeAttribute('aria-current')
      }
      picture.show({ ...look, swarm: undefined, radius: Math.max(SUN_KEY_LEAST, (SUN_KEY_MOST * look.radius) / most) })
      const tip = here ? name : starTip(name)
      if (node.dataset.tip !== tip) {
        node.dataset.tip = tip
        node.setAttribute('aria-label', tip)
        refreshElementTip(this.tips, node)
      }
    })
  }
}
