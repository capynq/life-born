import { artBox, SPRITE_ART } from './artUnit'
import { EMBLEM_LARGE, pixelUrl } from './civIcons'
import { element, setText } from './dom'
import { ICONS } from './icons.constants'
import { FLASH_MS, NEW_ROW_MS, RAIL_ICON } from './rail.constants'
import { askLabel, rowLabel, starsLabel } from './railText'
import type { RailRowView } from './railTypes'

/* One people on the rail (LB-135): the shield, a badge when something is new or an end is in sight (gold with the question mark when they wait on an answer) and the stars held, or the picture of their age before they hold more than one. Rewritten only when its content changes. */
export class RailRow {
  readonly wrap: HTMLDivElement
  readonly button: HTMLButtonElement
  private readonly emblem: HTMLSpanElement
  private readonly badge: HTMLSpanElement
  private readonly badgeIcon: HTMLSpanElement
  private readonly count: HTMLSpanElement
  private readonly stage: HTMLSpanElement
  private sig = ''

  constructor(civ: number, pick: () => void) {
    this.button = element('button', 'civ-row')
    this.button.type = 'button'
    this.button.dataset.civ = String(civ)
    this.button.addEventListener('click', pick)
    this.emblem = element('span', 'civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.badge = element('span', 'civ-badge')
    this.badgeIcon = element('span', 'civ-icon')
    artBox(this.badgeIcon, SPRITE_ART)
    this.badge.append(this.badgeIcon)
    this.count = element('span', 'civ-row-count')
    this.stage = element('span', 'civ-icon civ-row-stage')
    artBox(this.stage, SPRITE_ART)
    this.button.append(this.emblem, this.badge, this.count, this.stage)
    this.wrap = element('div', 'civ-row-wrap')
    this.wrap.append(this.button)
  }

  arrive(): void {
    this.mark('is-new', NEW_ROW_MS)
  }

  flash(): void {
    this.mark('is-flash', FLASH_MS)
  }

  render(r: RailRowView, selected: boolean, watching: boolean): void {
    const ask = r.ask ?? ''
    const w = r.world ?? null
    const sig = `${r.name}|${r.hue}|${r.emblem}|${r.stageIcon}|${r.stageText}|${r.stars}|${r.badge}|${r.badgeIcon}|${r.tone}|${r.trouble}|${r.sign}|${r.ended}|${ask}|${selected}|${watching}|${w?.tip ?? ''}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    const { classList } = this.button
    classList.toggle('is-ended', r.ended)
    classList.toggle('is-trouble', r.trouble)
    classList.toggle('is-selected', selected)
    classList.toggle('is-watching', watching)
    this.wrap.classList.toggle('is-asking', ask !== '')
    this.wrap.style.setProperty('--civ-hue', r.hue)
    this.button.setAttribute('aria-label', rowLabel([r.name, ask === '' ? '' : askLabel(ask), r.stageText, starsLabel(r.stars), w?.tip ?? '', r.badge]))
    this.button.setAttribute('aria-current', String(selected))
    this.emblem.style.backgroundImage = r.emblem === '' ? '' : `url(${r.emblem})`
    const calm = r.badge === '' || r.tone === 'calm' || !r.sign
    this.badge.hidden = ask === '' && calm
    this.badge.className = `civ-badge is-${ask === '' ? r.tone : 'gold'}`
    const icon = ask === '' ? r.badgeIcon : pixelUrl('bar-ask', ICONS[RAIL_ICON.ask])
    this.badgeIcon.style.backgroundImage = icon === '' ? '' : `url(${icon})`
    const counted = !r.ended && r.stars > 1
    this.count.hidden = !counted
    this.stage.hidden = counted
    setText(this.count, String(r.stars))
    this.stage.style.backgroundImage = r.stageIcon === '' ? '' : `url(${r.stageIcon})`
  }

  private mark(name: string, ms: number): void {
    this.button.classList.add(name)
    setTimeout(() => this.button.classList.remove(name), ms)
  }
}
