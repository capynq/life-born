import { artBox } from './artUnit'
import { cardIconUrl, type CardIcon } from './cardIcons'
import { cardSprite } from './cardSprite'
import { CARD_TEXT, pairTip, shieldTip, starTip } from './cardText'
import type { CardTab } from './cardTabs'
import { EMBLEM_LARGE } from './civIcons'
import { element } from './dom'
import { MoonKeys, type MoonKeysView } from './moonKeys'
import type { PlanetStrip } from './planetStrip'
import { StripWorks } from './stripWorks'
import { keyPicture, SunKeys, type SunKeysView } from './sunKeys'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export type SystemPlace = 'star' | 'planet' | 'moon'

export interface SystemRowView {
  /* The place the card shows, and the world it is or belongs to. */
  at: SystemPlace
  planet: number | null
  star: { icon: CardIcon; name: string }
  /* The two stars of a pair; `star` is then the pair. */
  suns?: SunKeysView | null
  moons: MoonKeysView | null
}

export interface RowPeople {
  name: string
  hue: string
  crest: string
}

export interface SystemRowHandlers {
  star(): void
  sun(sun: 0 | 1): void
  parent(): void
  moon(index: number): void
  open(tab: CardTab): void
}

const STEP: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }

/* The card shows the star, and of a pair both. */
const wholeStar = (v: SystemRowView): boolean => v.at === 'star' && (v.suns?.current ?? null) === null

/* A node taken out and put back loses its focus, so one that is in place stays. */
function putAfter(anchor: HTMLElement, node: HTMLElement): void {
  if (anchor.nextElementSibling !== node) {
    anchor.after(node)
  }
}

/* The card's row of pictures (LB-135): the star, its worlds, the shield of the people beside their world, the moons beside theirs. It stands in for the tabs, the up button, the planet strip and the moon buttons. The place shown is framed; while the people's side is open their shield is framed instead, and a click on the place brings its own side back. Arrow keys, Home and End move along the row and are kept from the map. */
export class SystemRow {
  readonly root: HTMLDivElement
  private readonly star: HTMLButtonElement
  private readonly starPic: HTMLSpanElement
  private readonly wholePic = keyPicture()
  private readonly suns: SunKeys
  private readonly shield: HTMLButtonElement
  private readonly crest: HTMLSpanElement
  private readonly moons: MoonKeys
  /* The marks of its worlds' stations and colonies. */
  readonly works: StripWorks
  private view: SystemRowView | null = null
  private people: RowPeople | null = null
  private tab: CardTab = 'main'
  private at: readonly (Element | null)[] = []

  constructor(
    private readonly tips: TipLayer,
    readonly strip: PlanetStrip,
    h: SystemRowHandlers,
  ) {
    this.works = new StripWorks(tips, strip)
    this.root = element('div', 'card-system')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', CARD_TEXT.system)
    this.star = this.key('sys-star', () => {
      if (this.view !== null && !wholeStar(this.view)) {
        h.star()
      }
    })
    this.starPic = cardSprite()
    this.star.append(this.starPic, this.wholePic.canvas)
    this.suns = new SunKeys(tips, (sun) => h.sun(sun))
    this.shield = this.key('sys-shield', () => h.open('civ'))
    this.shield.id = 'card-tab-civ'
    this.crest = element('span', 'civ-emblem')
    artBox(this.crest, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.shield.append(this.crest)
    this.moons = new MoonKeys(tips, (index) => {
      if (this.view?.at !== 'moon' || this.view.moons?.current !== index) {
        h.moon(index)
      }
    })
    this.root.append(this.star, this.suns.root, strip.node, this.shield, this.moons.root)
    this.root.addEventListener('keydown', (event) => this.onKey(event))
    this.root.addEventListener(
      'click',
      (event) => {
        if (this.tab === 'civ' && event.target instanceof Element && event.target.closest('[aria-current]') !== null) {
          event.stopPropagation()
          h.open('main')
        } else if (this.view?.at === 'moon' && event.target instanceof Element && event.target.closest('.is-parent') !== null) {
          event.stopPropagation()
          h.parent()
        }
      },
      true,
    )
  }

  /* Whether the row has anything to show: a star alone in the dark has none. */
  get empty(): boolean {
    return this.view === null || (this.strip.size === 0 && this.people === null && !this.paired)
  }

  private get paired(): boolean {
    return this.view?.suns !== undefined && this.view.suns !== null
  }

  show(view: SystemRowView | null): void {
    this.view = view
  }

  /* Last each tick, once the place, its people and the open side are known. */
  settle(people: RowPeople | null, tab: CardTab): void {
    this.people = people
    this.tab = tab
    this.root.hidden = this.empty
    const v = this.view
    if (v === null) {
      this.moons.show(null, false)
      this.at = []
      return
    }
    const main = tab === 'main'
    this.strip.mark(v.at === 'planet', main)
    const parent = v.planet === null ? null : this.strip.slotOf(v.planet)
    this.moons.show(main ? v.moons : null, v.at === 'moon')
    this.suns.show(v.suns ?? null, main)
    this.place(v, parent)
    this.paintStar(v, main)
    this.paintShield(people, tab === 'civ')
  }

  private paintStar(v: SystemRowView, main: boolean): void {
    const here = wholeStar(v)
    this.star.classList.toggle('is-current', here && main)
    if (here) {
      this.star.setAttribute('aria-current', 'true')
    } else {
      this.star.removeAttribute('aria-current')
    }
    const whole = v.suns?.whole
    this.wholePic.canvas.hidden = whole === undefined
    this.starPic.hidden = whole !== undefined
    if (whole !== undefined) {
      this.wholePic.show(whole)
    }
    const url = `url(${cardIconUrl(v.star.icon)})`
    if (this.starPic.style.backgroundImage !== url) {
      this.starPic.style.backgroundImage = url
    }
    this.tip(this.star, here ? v.star.name || CARD_TEXT.star : this.paired ? pairTip(v.star.name) : starTip(v.star.name))
  }

  private paintShield(people: RowPeople | null, open: boolean): void {
    this.shield.hidden = people === null
    if (people === null) {
      return
    }
    this.shield.setAttribute('aria-pressed', String(open))
    const url = people.crest === '' ? '' : `url(${people.crest})`
    if (this.crest.style.backgroundImage !== url) {
      this.crest.style.backgroundImage = url
    }
    this.shield.style.setProperty('--civ-hue', people.hue)
    this.tip(this.shield, shieldTip(people.name))
  }

  /* The shield beside its people's world and the moons beside theirs; moved only when that changes, so focus stays. */
  private place(v: SystemRowView, parent: HTMLButtonElement | null): void {
    const light = this.paired ? this.suns.root : this.star
    const home = this.people === null ? null : (parent ?? this.strip.peopledSlot() ?? light)
    const inside = v.at === 'moon' ? parent : null
    if (this.at[0] === home && this.at[1] === parent && this.at[2] === inside && this.at.length > 0) {
      return
    }
    this.at = [home, parent, inside]
    for (const node of this.strip.node.querySelectorAll('.is-parent')) {
      node.classList.remove('is-parent')
    }
    inside?.classList.add('is-parent')
    if (home !== null) {
      putAfter(home, this.shield)
    }
    putAfter(home !== null && home === parent ? this.shield : (parent ?? light), this.moons.root)
  }

  private tip(node: HTMLElement, text: string): void {
    if (node.dataset.tip !== text) {
      node.dataset.tip = text
      node.setAttribute('aria-label', text)
      refreshElementTip(this.tips, node)
    }
  }

  private key(name: string, act: () => void): HTMLButtonElement {
    const node = element('button', `btn ${name}`)
    node.type = 'button'
    attachElementTip(this.tips, node)
    node.addEventListener('click', act)
    return node
  }

  private onKey(event: KeyboardEvent): void {
    const step = STEP[event.key]
    if (step === undefined && event.key !== 'Home' && event.key !== 'End') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const keys = [...this.root.querySelectorAll('button')].filter((node) => node.getClientRects().length > 0)
    const at = keys.findIndex((node) => node === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? keys.length - 1 : Math.min(keys.length - 1, Math.max(0, at + (step ?? 0)))
    keys[next]?.focus()
  }
}
