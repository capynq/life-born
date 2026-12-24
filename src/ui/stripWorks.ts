import { glyphSvg } from './cardGlyphs'
import { element } from './dom'
import type { PlanetStrip, StripSystem } from './planetStrip'
import { workRows, worksWords, type SlotWorks, type WorkMark } from './stripWorksRule'
import { BodyTooltip, type TipLayer } from './tooltip'

const PLACES = ['station', 'colony'] as const

interface Badge {
  node: HTMLSpanElement
  mark: WorkMark | null
  look: string
}

type Badges = Record<(typeof PLACES)[number], Badge>

const NONE: SlotWorks = { station: null, colony: null }

/* The stations and colonies of the worlds in the card's row (LB-143): a small mark on a corner of the world's own picture, so the row keeps its width. Each mark has a tip of its own; a click on it is a click on its world. */
export class StripWorks {
  private readonly tip: BodyTooltip
  private readonly badges = new Map<HTMLButtonElement, Badges>()

  constructor(
    tips: TipLayer,
    private readonly strip: Pick<PlanetStrip, 'slotOf'>,
  ) {
    this.tip = new BodyTooltip(tips)
  }

  show(system: Pick<StripSystem, 'planets' | 'works'> | undefined): void {
    const seen = new Set<HTMLButtonElement>()
    system?.planets.forEach((planet, k) => {
      const works = system.works?.[k] ?? null
      const slot = works === null ? null : this.strip.slotOf(planet.index)
      if (slot !== null && works !== null) {
        seen.add(slot)
        this.fill(slot, works)
      }
    })
    for (const slot of this.badges.keys()) {
      if (!seen.has(slot)) {
        this.fill(slot, NONE)
      }
    }
  }

  private fill(slot: HTMLButtonElement, works: SlotWorks): void {
    let own = this.badges.get(slot)
    if (own === undefined) {
      own = { station: this.make(slot, 'station'), colony: this.make(slot, 'colony') }
      this.badges.set(slot, own)
    }
    let changed = false
    for (const place of PLACES) {
      changed = this.paint(own[place], works[place]) || changed
    }
    if (!changed) {
      return
    }
    const words = worksWords(works).join('. ')
    if (words === '') {
      slot.removeAttribute('aria-description')
    } else {
      slot.setAttribute('aria-description', words)
    }
  }

  /* Whether anything changed. */
  private paint(badge: Badge, mark: WorkMark | null): boolean {
    if (mark?.tip === badge.mark?.tip && mark?.glyph === badge.mark?.glyph && mark?.dark === badge.mark?.dark) {
      return false
    }
    badge.mark = mark
    badge.node.hidden = mark === null
    if (mark !== null) {
      const look = `${mark.glyph}${mark.dark}`
      if (badge.look !== look) {
        badge.look = look
        badge.node.innerHTML = glyphSvg(workRows(mark))
      }
    }
    return true
  }

  private make(slot: HTMLButtonElement, place: (typeof PLACES)[number]): Badge {
    const node = element('span', `strip-work is-${place}`)
    node.hidden = true
    node.setAttribute('aria-hidden', 'true')
    const badge: Badge = { node, mark: null, look: '' }
    /* The world's own tip follows every move inside its picture, and must not take this one's place. */
    const point = (event: PointerEvent): void => {
      event.stopPropagation()
      if (badge.mark !== null) {
        this.tip.show(badge.mark.tip, event.clientX, event.clientY, node)
      }
    }
    node.addEventListener('pointerenter', point)
    node.addEventListener('pointermove', point)
    node.addEventListener('pointerleave', () => this.tip.hide())
    node.addEventListener('click', () => this.tip.hide())
    slot.append(node)
    return badge
  }
}
