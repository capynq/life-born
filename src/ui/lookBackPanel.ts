import { artBox, SPRITE_ART } from './artUnit'
import { cardIconUrl, type CardIcon } from './cardIcons'
import { EMBLEM_SMALL } from './civIcons'
import { element, setText } from './dom'
import { guideShown, inGuide } from './guideZone'
import { PlanetPortrait } from './portrait'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* Look back (LB-124 W4b, design 6.2 and 7): a small window over the watch strip that shows the home world as one of its snapshots holds it, its real borders, towns and ruins on a globe turned to face them, never touching the sim or the camera. Its head is pictures: the era's glyph, the years it covers, then its countries, cities and ruins; under the globe one chip per snapshot (an era's glyph, a dot for a keyframe) to step through them (also with the arrow keys). Esc, a click elsewhere or the cross closes it; a guide open over it takes Esc first (and the arrows while focus is in it), and a click in a guide or on a [?] is not elsewhere. */
export interface LookBackChip {
  key: string
  icon: string
  tip: string
  on: boolean
}

export interface LookBackView {
  eraIcon: string
  eraTip: string
  band: string
  bandTip: string
  /* Whose era it is, for an earlier people of the world; empty for the people the strip is on. */
  who: string
  whoTip: string
  /* Their shield in the ended grey, beside the name (empty for the people the strip is on). */
  whoEmblem: string
  countries: number
  cities: number
  ruins: number
  chips: LookBackChip[]
}

export interface LookBackHandlers {
  chip(key: string): void
  step(dir: -1 | 1): void
  closed(): void
}

const LOOK_ART = 72
const COUNT_TIP: Readonly<Record<'countries' | 'cities' | 'ruins', [string, string]>> = { countries: ['country', 'countries'], cities: ['city', 'cities'], ruins: ['ruin', 'ruins'] }

function pic(icon: string, cls = 'civ-icon'): HTMLSpanElement {
  const node = element('span', cls)
  artBox(node, SPRITE_ART)
  node.style.backgroundImage = icon === '' ? '' : `url(${icon})`
  return node
}

export class LookBackPanel {
  readonly root: HTMLElement
  readonly portrait = new PlanetPortrait(LOOK_ART)
  private readonly era: HTMLSpanElement
  private readonly who: HTMLDivElement
  private readonly whoEmblem: HTMLSpanElement
  private readonly whoName: HTMLSpanElement
  private readonly band: HTMLSpanElement
  private readonly nums = new Map<'countries' | 'cities' | 'ruins', { node: HTMLSpanElement; num: HTMLSpanElement }>()
  private readonly chips: HTMLDivElement
  private chipSig = ''
  private opened = false
  private anchor: HTMLElement | null = null

  /* `parent` is the HUD root (the window floats over hints and toasts); `strip` the watch strip it sits on. */
  constructor(
    parent: HTMLElement,
    private readonly strip: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: LookBackHandlers,
  ) {
    this.root = element('section', 'panel look-back')
    this.root.setAttribute('aria-label', 'Look back at their home world')
    this.root.hidden = true
    const head = element('div', 'look-back-head')
    this.era = pic('')
    this.era.classList.add('look-back-era')
    this.tipped(this.era)
    this.who = element('div', 'look-back-who')
    this.whoEmblem = element('span', 'civ-emblem')
    artBox(this.whoEmblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    this.whoName = element('span')
    this.who.append(this.whoEmblem, this.whoName)
    this.tipped(this.who)
    this.band = element('span', 'look-back-band')
    this.tipped(this.band)
    const counts = element('span', 'look-back-counts')
    for (const kind of ['countries', 'cities', 'ruins'] as const) {
      const node = element('span', 'world-count')
      const num = element('span', 'world-num')
      node.append(pic(cardIconUrl(kind as CardIcon), 'card-pic world-pic'), num)
      this.tipped(node)
      counts.append(node)
      this.nums.set(kind, { node, num })
    }
    const close = element('button', 'look-back-close', '×')
    close.type = 'button'
    close.dataset.tip = 'Close (Esc)'
    close.setAttribute('aria-label', 'Close (Esc)')
    attachElementTip(tips, close)
    close.addEventListener('click', () => this.close())
    head.append(this.era, this.band, counts, close)
    this.portrait.canvas.classList.replace('card-portrait', 'look-back-globe')
    this.portrait.canvas.setAttribute('aria-label', 'Their home world as it was')
    this.chips = element('div', 'look-back-chips')
    this.chips.setAttribute('role', 'group')
    this.chips.setAttribute('aria-label', 'Moments to look back at')
    this.root.append(this.who, head, this.portrait.canvas, this.chips)
    parent.append(this.root)
  }

  private tipped(node: HTMLElement): void {
    node.tabIndex = 0
    node.setAttribute('role', 'img')
    attachElementTip(this.tips, node)
  }

  get isOpen(): boolean {
    return this.opened
  }

  /* Opens above `anchor` (a stage block or a world picture on the strip), kept inside the strip's width. */
  open(anchor: HTMLElement, view: LookBackView): void {
    this.show(view)
    this.root.hidden = false
    if (!this.opened) {
      this.opened = true
      window.addEventListener('keydown', this.onKey, true)
      window.addEventListener('pointerdown', this.onPointer, true)
    }
    this.anchor = anchor
    this.place()
  }

  /* Over the strip, centred on its anchor and kept inside the strip's width, on whole device pixels. */
  private place(): void {
    const host = this.root.offsetParent?.getBoundingClientRect()
    const strip = this.strip.getBoundingClientRect()
    const at = this.anchor?.getBoundingClientRect() ?? strip
    if (host === undefined) {
      return
    }
    const width = this.root.offsetWidth
    const gap = Number.parseFloat(getComputedStyle(this.strip).getPropertyValue('--gap')) || 12
    const left = Math.max(strip.left, Math.min(strip.right - width, at.left + at.width / 2 - width / 2)) - host.left
    const ratio = window.devicePixelRatio || 1
    const whole = (v: number): number => Math.round(v * ratio) / ratio
    this.root.style.left = `${whole(left)}px`
    this.root.style.bottom = `${whole(host.bottom - strip.top + gap)}px`
  }

  show(view: LookBackView): void {
    this.era.style.backgroundImage = `url(${view.eraIcon})`
    this.retip(this.era, view.eraTip)
    this.who.hidden = view.who === ''
    this.root.classList.toggle('is-earlier', view.who !== '')
    setText(this.whoName, view.who)
    this.whoEmblem.style.backgroundImage = view.whoEmblem === '' ? '' : `url(${view.whoEmblem})`
    this.retip(this.who, view.whoTip)
    setText(this.band, view.band)
    this.retip(this.band, view.bandTip)
    for (const [kind, { node, num }] of this.nums) {
      const n = view[kind]
      setText(num, String(n))
      node.hidden = kind === 'ruins' && n === 0
      this.retip(node, `${n} ${n === 1 ? COUNT_TIP[kind][0] : COUNT_TIP[kind][1]} then`)
    }
    const sig = view.chips.map((c) => `${c.key}${c.icon}${c.on ? 1 : 0}`).join('|')
    if (sig !== this.chipSig) {
      this.chipSig = sig
      this.chips.replaceChildren(
        ...view.chips.map((c) => {
          const b = element('button', `look-back-chip${c.on ? ' is-on' : ''}${c.icon === '' ? ' is-key' : ''}`)
          b.type = 'button'
          b.setAttribute('aria-pressed', String(c.on))
          if (c.icon !== '') {
            b.append(pic(c.icon))
          }
          b.dataset.tip = c.tip
          b.setAttribute('aria-label', c.tip)
          attachElementTip(this.tips, b)
          b.addEventListener('click', () => this.h.chip(c.key))
          return b
        }),
      )
      if (this.opened) {
        this.place()
      }
    }
  }

  private retip(node: HTMLElement, text: string): void {
    if (node.dataset.tip !== text) {
      node.dataset.tip = text
      node.setAttribute('aria-label', text)
      refreshElementTip(this.tips, node)
    }
  }

  close(): void {
    if (!this.opened) {
      return
    }
    this.opened = false
    this.root.hidden = true
    window.removeEventListener('keydown', this.onKey, true)
    window.removeEventListener('pointerdown', this.onPointer, true)
    this.tips.clear()
    this.h.closed()
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if ((event.key !== 'Escape' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || (guideShown() && (event.key === 'Escape' || inGuide(document.activeElement)))) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') {
      this.close()
    } else {
      this.h.step(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  private readonly onPointer = (event: PointerEvent): void => {
    const target = event.target as Node | null
    if (inGuide(target) || (target !== null && (this.root.contains(target) || (target instanceof Element && target.closest('.watch-seg, .watch-world-icon, .watch-earlier-chip') !== null)))) {
      return
    }
    this.close()
  }
}
