import type { EarlierPeople } from '../app/worldEarlier'
import { artBox, SPRITE_ART } from './artUnit'
import { EMBLEM_SMALL } from './civIcons'
import { element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'
import { worldEventUrl } from './worldIcons'

/* How many earlier peoples the strip shows, the most recent: each costs the track a shield and a mark. */
export const EARLIER_SHOWN = 3

/* The earlier peoples of the watched world (LB-132 slice B): a dim block left of the track, oldest first. Each people is a grey block like a stage block (a click looks back at its height, the look-back's chips step through the rest): the latest shows its shield and the era of its height, older ones their shield only, so the track keeps its room. One strata mark stands where the living people begins. Hidden when the world had no people before. Logic and data live in app/worldEarlier.ts. */
export class WatchEarlier {
  readonly node: HTMLDivElement
  private sig = ''

  constructor(
    private readonly tips: TipLayer,
    private readonly pick: (rec: number, index: number, at: HTMLElement) => void,
  ) {
    this.node = element('div', 'watch-earlier')
    this.node.setAttribute('role', 'group')
    this.node.setAttribute('aria-label', 'The peoples before them on their world')
    this.node.hidden = true
  }

  render(peoples: readonly EarlierPeople[] | null): void {
    const list = (peoples ?? []).slice(-EARLIER_SHOWN)
    this.node.hidden = list.length === 0
    const sig = list.map((p) => `${p.rec}|${p.emblem ?? ''}|${p.tip}|${p.peak?.key ?? ''}|${p.peakIcon}|${p.nextTip}`).join(';')
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.node.replaceChildren(...list.flatMap((p, k) => this.people(p, k === list.length - 1)))
  }

  private people(p: EarlierPeople, last: boolean): HTMLElement[] {
    const chip = element('button', 'look-back-chip watch-earlier-chip')
    chip.type = 'button'
    const shield = element('span', 'civ-emblem')
    artBox(shield, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    if (p.emblem !== undefined && p.emblem !== '') {
      shield.style.backgroundImage = `url(${p.emblem})`
    }
    chip.append(shield)
    if (last && p.peakIcon !== '') {
      const era = element('span', 'civ-icon')
      artBox(era, SPRITE_ART)
      era.style.backgroundImage = `url(${p.peakIcon})`
      chip.append(era)
    }
    const peak = p.peak
    chip.disabled = peak === null
    chip.dataset.tip = p.tip
    chip.setAttribute('aria-label', p.tip)
    attachElementTip(this.tips, chip)
    if (peak !== null) {
      chip.addEventListener('click', () => this.pick(peak.rec, peak.index, chip))
    }
    if (!last) {
      return [chip]
    }
    const mark = element('span', 'watch-earlier-mark')
    artBox(mark, SPRITE_ART)
    mark.style.backgroundImage = `url(${worldEventUrl('before')})`
    mark.tabIndex = 0
    mark.setAttribute('role', 'img')
    mark.dataset.tip = p.nextTip
    mark.setAttribute('aria-label', p.nextTip)
    attachElementTip(this.tips, mark)
    return [chip, mark]
  }
}
