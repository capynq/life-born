import { artBox, SPRITE_ART } from './artUnit'
import { cardIconUrl } from './cardIcons'
import { iconUrl, pixelUrl } from './civIcons'
import { element, setText } from './dom'
import { ICONS } from './icons.constants'
import { RAIL_ICON } from './rail.constants'
import type { RailBox } from './railPlace'
import { askTip, citiesText, countriesText, heldTip, peakTip, WATCH_STOP_TIP, WATCH_TIP, watchLabel } from './railText'
import type { RailRowView } from './railTypes'
import { RUNG_GLYPH, RUNG_TIP } from './swarmText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The plate that slides out of the rail beside one people's row (LB-135): the name, the picture of their age, their rung, their world's countries and cities, what is going on, and the eye that watches them. One plate for the rail; it stands in the row it is about, so the eye follows that row in the tab order. */
export class RailPlate {
  readonly root: HTMLDivElement
  readonly eye: HTMLButtonElement
  private readonly name: HTMLSpanElement
  private readonly stage: HTMLSpanElement
  private readonly rung: HTMLSpanElement
  private readonly stars: HTMLSpanElement
  private readonly starsNum: HTMLSpanElement
  private readonly countries: HTMLSpanElement
  private readonly countriesNum: HTMLSpanElement
  private readonly cities: HTMLSpanElement
  private readonly citiesNum: HTMLSpanElement
  private readonly badge: HTMLSpanElement
  private readonly badgeIcon: HTMLSpanElement
  private readonly badgeText: HTMLSpanElement
  private tips: TipLayer | null = null
  private civ = -1
  private sig = ''

  constructor(watch: ((civ: number) => void) | undefined) {
    this.root = element('div', 'panel rail-plate')
    this.root.hidden = true
    this.name = element('span', 'rail-plate-name')
    this.stage = this.picture('civ-icon')
    this.rung = element('span', 'civ-rung')
    ;[this.stars, this.starsNum] = this.tally(pixelUrl('bar-star', ICONS[RAIL_ICON.stars]))
    ;[this.countries, this.countriesNum] = this.tally(`${cardIconUrl('countries')}`)
    ;[this.cities, this.citiesNum] = this.tally(`${cardIconUrl('cities')}`)
    this.badge = element('span', 'civ-badge')
    this.badgeIcon = this.picture('civ-icon')
    this.badgeText = element('span')
    this.badge.append(this.badgeIcon, this.badgeText)
    const facts = element('div', 'rail-plate-facts')
    facts.setAttribute('aria-hidden', 'true')
    facts.append(this.name, this.stage, this.rung, this.stars, this.countries, this.cities, this.badge)
    this.eye = element('button', 'btn civ-watch')
    this.eye.type = 'button'
    const picture = this.picture('civ-icon civ-watch-eye')
    picture.style.backgroundImage = `url(${iconUrl('watch')})`
    this.eye.append(picture)
    this.eye.addEventListener('click', () => watch?.(this.civ))
    this.root.append(facts, this.eye)
  }

  setTips(tips: TipLayer): void {
    this.tips = tips
    for (const node of [this.stage, this.rung, this.stars, this.countries, this.cities, this.badge]) {
      attachElementTip(tips, node, false)
    }
    attachElementTip(tips, this.eye)
  }

  get box(): RailBox | null {
    return this.root.hidden ? null : this.root.getBoundingClientRect()
  }

  render(r: RailRowView, watching: boolean, canWatch: boolean): void {
    const w = r.world ?? null
    const ask = r.ask ?? ''
    const sig = `${r.civ}|${r.name}|${r.hue}|${r.stageIcon}|${r.stageText}|${r.rung ?? -1}|${r.ended}|${r.stars}|${w?.tip ?? ''}|${r.badge}|${r.badgeIcon}|${r.tone}|${r.trouble}|${ask}|${watching}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.civ = r.civ
    this.root.style.setProperty('--civ-hue', r.hue)
    setText(this.name, r.name)
    this.stage.style.backgroundImage = r.stageIcon === '' ? '' : `url(${r.stageIcon})`
    this.tip(this.stage, r.stageText)
    const glyph = r.rung === undefined ? undefined : RUNG_GLYPH[r.rung]
    this.rung.hidden = glyph === undefined
    if (r.rung !== undefined && glyph !== undefined) {
      setText(this.rung, glyph)
      this.rung.dataset.rung = String(r.rung)
      this.tip(this.rung, RUNG_TIP[r.rung])
    }
    setText(this.starsNum, String(r.stars))
    this.tip(this.stars, r.ended ? peakTip(r.stars) : heldTip(r.stars))
    this.countries.hidden = w === null || w.countries === 0
    this.cities.hidden = w === null || w.cities === 0
    if (w !== null) {
      setText(this.countriesNum, String(w.countries))
      setText(this.citiesNum, String(w.cities))
      this.tip(this.countries, `${countriesText(w.countries)}\n${w.tip}`)
      this.tip(this.cities, `${citiesText(w.cities)}\n${w.tip}`)
    }
    this.renderBadge(r, ask)
    this.eye.hidden = r.ended || !canWatch
    this.eye.setAttribute('aria-pressed', String(watching))
    this.eye.setAttribute('aria-label', watchLabel(r.name, watching))
    this.tip(this.eye, watching ? WATCH_STOP_TIP : WATCH_TIP)
  }

  private renderBadge(r: RailRowView, ask: string): void {
    const text = ask === '' ? (r.ended ? '' : r.badge) : ask
    this.badge.hidden = text === ''
    this.badge.className = `civ-badge is-${ask === '' ? r.tone : 'gold'}`
    const icon = ask === '' ? r.badgeIcon : pixelUrl('bar-ask', ICONS[RAIL_ICON.ask])
    this.badgeIcon.style.backgroundImage = icon === '' ? '' : `url(${icon})`
    setText(this.badgeText, text)
    this.tip(this.badge, ask === '' ? text : askTip(ask))
  }

  private picture(className: string): HTMLSpanElement {
    const node = element('span', className)
    artBox(node, SPRITE_ART)
    return node
  }

  private tally(url: string): [HTMLSpanElement, HTMLSpanElement] {
    const box = element('span', 'rail-plate-count')
    const pic = this.picture('civ-icon')
    pic.style.backgroundImage = `url(${url})`
    const num = element('span')
    box.append(pic, num)
    return [box, num]
  }

  private tip(node: HTMLElement, text: string): void {
    if (node.dataset.tip !== text) {
      node.dataset.tip = text
      if (this.tips !== null) {
        refreshElementTip(this.tips, node)
      }
    }
  }
}
