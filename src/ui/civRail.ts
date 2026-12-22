import { artBox, artCanvas, SPRITE_ART } from './artUnit'
import { cardIconUrl } from './cardIcons'
import { EMBLEM_LARGE, iconUrl } from './civIcons'
import { drawSparkline } from './sparkline'
import { element, setText } from './dom'
import { guideButton } from './guideButton'
import { RUNG_GLYPH, RUNG_TIP } from './swarmText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The roster rail (LB-124 roster B): a panel on the left under the HUD, shown once a civilisation exists. Its head names the count and how many are in trouble, toggles the list and the civilisations view; a news line under it announces what changed; then one button per civ, biggest first. Rows are keyed by civ and rewritten only when their content changes. */

export interface RailRowView {
  civ: number
  name: string
  hue: string
  emblem: string
  stageIcon: string
  stageText: string
  count: string
  badge: string
  badgeIcon: string
  tone: string
  trouble: boolean
  ended: boolean
  history: readonly number[]
  peak: number
  rev: number
  /* Its home world (LB-124 W4b): era glyph, countries and cities, in place of the stage words; null when it has no world record. */
  world?: RailWorldView | null
  /* Its rung on the energy ladder (civRung RUNG), or none for an ended civ. */
  rung?: number
}

export interface RailWorldView {
  eraIcon: string
  countries: number
  cities: number
  tip: string
}

export interface RailNewsView {
  key: string
  hue: string
  emblem: string
  title: string
  text: string
}

export interface RailView {
  rows: readonly RailRowView[]
  head: string
  news: RailNewsView | null
  view: boolean
  selected: number
  /* The civ watched now (LB-124 watch), -1 for none. */
  watching?: number
}

export interface RailHandlers {
  pick(civ: number): void
  watch?(civ: number): void
  toggleView(): void
  collapsed(open: boolean): void
}

interface Row {
  wrap: HTMLDivElement
  button: HTMLButtonElement
  watch: HTMLButtonElement
  emblem: HTMLSpanElement
  name: HTMLSpanElement
  stageIcon: HTMLSpanElement
  stageText: HTMLSpanElement
  spark: HTMLCanvasElement
  count: HTMLSpanElement
  badge: HTMLSpanElement
  badgeIcon: HTMLSpanElement
  badgeText: HTMLSpanElement
  world: RailWorldNodes
  rung: HTMLSpanElement
  sig: string
  spark_: string
}

interface RailWorldNodes {
  root: HTMLSpanElement
  era: HTMLSpanElement
  countries: HTMLSpanElement
  countriesNum: HTMLSpanElement
  cities: HTMLSpanElement
  citiesNum: HTMLSpanElement
}

/* The row's star-count line at the HUD's unit: 22 x 7 art pixels, the 44 x 14 px it always took. */
export const RAIL_SPARK_W = 22
export const RAIL_SPARK_H = 7
const NEW_ROW_MS = 900
const FLASH_MS = 1400
const RAIL_GAP_PX = 8
export const WATCH_TIP = 'Watch them: follow them at their pace (W)'
const WATCH_STOP_TIP = 'Stop watching (W)'

export class CivRail {
  readonly root: HTMLElement
  private readonly list: HTMLDivElement
  private readonly headText: HTMLSpanElement
  private readonly toggle: HTMLButtonElement
  private readonly viewButton: HTMLButtonElement
  private readonly news: HTMLDivElement
  private readonly newsEmblem: HTMLSpanElement
  private readonly newsTitle: HTMLElement
  private readonly newsText: HTMLDivElement
  private readonly rows = new Map<number, Row>()
  private order = ''
  private newsKey = ''
  private newsLook = ''
  private open: boolean
  private primed = false
  private tips: TipLayer | null = null

  constructor(parent: HTMLElement, private readonly h: RailHandlers, open: boolean) {
    this.open = open
    this.root = element('aside', 'panel civ-rail')
    this.root.setAttribute('aria-label', 'Civilisations')
    this.root.hidden = true
    const head = element('div', 'civ-rail-head')
    this.toggle = element('button', 'civ-rail-toggle')
    this.toggle.type = 'button'
    this.toggle.append(element('span', 'civ-rail-title', 'Civilisations'), element('span', 'civ-rail-chevron'))
    this.toggle.addEventListener('click', () => {
      this.setOpen(!this.open)
      h.collapsed(this.open)
    })
    this.headText = element('span', 'civ-rail-count')
    this.viewButton = element('button', 'btn civ-view-btn', 'View')
    this.viewButton.type = 'button'
    this.viewButton.dataset.tip = 'Civilisations view: dim the stars (V)'
    this.viewButton.setAttribute('aria-label', 'Civilisations view (V)')
    this.viewButton.addEventListener('click', () => h.toggleView())
    head.append(this.toggle, guideButton('rail'), this.headText, this.viewButton)
    this.news = element('div', 'civ-news')
    this.news.hidden = true
    this.news.setAttribute('role', 'status')
    this.newsEmblem = element('span', 'civ-emblem')
    artBox(this.newsEmblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.newsTitle = element('b', 'civ-news-title')
    this.newsText = element('div', 'civ-news-text')
    const words = element('div')
    words.append(this.newsTitle, this.newsText)
    this.news.append(this.newsEmblem, words)
    this.list = element('div', 'civ-rows')
    this.root.append(head, this.news, this.list)
    parent.append(this.root)
    this.setOpen(open)
  }

  /* Sits under the HUD panel, whose height changes with its lines. */
  below(anchor: HTMLElement): void {
    const place = (): void => {
      const top = anchor.offsetTop + anchor.offsetHeight + RAIL_GAP_PX
      this.root.style.top = `${top}px`
      this.root.style.setProperty('--civ-rail-top', `${top}px`)
    }
    place()
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(place).observe(anchor)
    }
  }

  /* The world columns' tips, once the page's tip layer exists. */
  setTips(tips: TipLayer): void {
    this.tips = tips
    for (const row of this.rows.values()) {
      attachElementTip(tips, row.world.root, false)
      attachElementTip(tips, row.badge, false)
      attachElementTip(tips, row.rung, false)
    }
  }

  private setOpen(open: boolean): void {
    this.open = open
    this.root.classList.toggle('is-collapsed', !open)
    this.toggle.setAttribute('aria-expanded', String(open))
    this.toggle.dataset.tip = open ? 'Hide the list' : 'Show every civilisation'
  }

  render(view: RailView): void {
    const shown = view.rows.length > 0
    if (this.root.hidden === shown) {
      this.root.hidden = !shown
    }
    if (!shown) {
      return
    }
    if (this.headText.textContent !== view.head) {
      this.headText.textContent = view.head
    }
    this.viewButton.setAttribute('aria-pressed', String(view.view))
    this.renderNews(view.news)
    const live = new Set<number>()
    for (const r of view.rows) {
      live.add(r.civ)
      this.renderRow(r, view.selected === r.civ, view.watching === r.civ)
    }
    for (const [civ, row] of this.rows) {
      if (!live.has(civ)) {
        row.wrap.remove()
        this.rows.delete(civ)
      }
    }
    const order = view.rows.map((r) => r.civ).join(',')
    if (order !== this.order) {
      this.order = order
      for (const r of view.rows) {
        const row = this.rows.get(r.civ)
        if (row !== undefined) {
          this.list.append(row.wrap)
        }
      }
    }
    this.primed = true
  }

  private renderNews(news: RailNewsView | null): void {
    const key = news?.key ?? ''
    const look = news === null ? '' : `${news.hue}|${news.emblem}`
    const fresh = key !== this.newsKey
    if (news !== null && (fresh || look !== this.newsLook)) {
      this.newsLook = look
      this.news.style.setProperty('--civ-hue', news.hue)
      this.newsEmblem.style.backgroundImage = news.emblem === '' ? '' : `url(${news.emblem})`
    }
    if (!fresh) {
      return
    }
    this.newsKey = key
    this.news.hidden = news === null
    if (news === null) {
      return
    }
    this.newsTitle.textContent = news.title
    this.newsText.textContent = news.text
    this.news.classList.remove('is-in')
    void this.news.offsetWidth
    this.news.classList.add('is-in')
  }

  /* Lights the row a piece of news is about. */
  flash(civ: number): void {
    const row = this.rows.get(civ)
    if (row === undefined) {
      return
    }
    row.button.classList.add('is-flash')
    setTimeout(() => row.button.classList.remove('is-flash'), FLASH_MS)
  }

  private renderRow(r: RailRowView, selected: boolean, watching: boolean): void {
    let row = this.rows.get(r.civ)
    if (row === undefined) {
      row = this.makeRow(r.civ)
      this.rows.set(r.civ, row)
      if (this.primed) {
        const button = row.button
        button.classList.add('is-new')
        setTimeout(() => button.classList.remove('is-new'), NEW_ROW_MS)
      }
    }
    const w = r.world ?? null
    const sig = `${r.name}|${r.hue}|${r.emblem}|${r.stageText}|${r.count}|${r.badge}|${r.tone}|${r.trouble ? 1 : 0}|${r.ended ? 1 : 0}|${selected ? 1 : 0}|${watching ? 1 : 0}|${w === null ? '' : `${w.eraIcon}|${w.countries}|${w.cities}|${w.tip}`}|${r.rung ?? -1}`
    if (sig !== row.sig) {
      row.sig = sig
      const b = row.button
      b.className = `civ-row${r.ended ? ' is-ended' : ''}${r.trouble ? ' is-trouble' : ''}${selected ? ' is-selected' : ''}${b.classList.contains('is-new') ? ' is-new' : ''}${b.classList.contains('is-flash') ? ' is-flash' : ''}`
      b.style.setProperty('--civ-hue', r.hue)
      b.setAttribute('aria-label', `${r.name}, ${r.stageText}${w === null ? '' : `, ${w.tip}`}${r.badge === '' ? '' : `, ${r.badge}`}: fly there`)
      row.emblem.style.backgroundImage = r.emblem === '' ? '' : `url(${r.emblem})`
      row.name.textContent = r.name
      row.stageIcon.style.backgroundImage = r.stageIcon === '' ? '' : `url(${r.stageIcon})`
      row.stageText.textContent = r.stageText
      row.stageText.hidden = w !== null
      this.renderWorld(row.world, w)
      this.renderRung(row.rung, r.rung)
      row.count.textContent = r.count
      row.badge.hidden = r.badge === ''
      row.badge.className = `civ-badge is-${r.tone}`
      row.badgeIcon.style.backgroundImage = r.badgeIcon === '' ? '' : `url(${r.badgeIcon})`
      row.badgeText.textContent = r.badge
      this.retip(row.badge, r.badge)
      row.wrap.classList.toggle('is-watching', watching)
      row.watch.hidden = r.ended
      row.watch.setAttribute('aria-pressed', String(watching))
      row.watch.setAttribute('aria-label', watching ? `Stop watching ${r.name} (W)` : `Watch ${r.name}: follow them at their pace (W)`)
      row.watch.dataset.tip = watching ? WATCH_STOP_TIP : WATCH_TIP
    }
    const spark = `${r.rev}|${r.hue}|${r.history.length}`
    if (spark !== row.spark_) {
      row.spark_ = spark
      drawSparkline(row.spark, r.history, r.hue, r.peak)
    }
  }

  private renderWorld(n: RailWorldNodes, w: RailWorldView | null): void {
    n.root.hidden = w === null
    if (w === null) {
      return
    }
    n.era.style.backgroundImage = `url(${w.eraIcon})`
    setText(n.countriesNum, String(w.countries))
    setText(n.citiesNum, String(w.cities))
    n.countries.hidden = w.countries === 0
    n.cities.hidden = w.cities === 0
    this.retip(n.root, w.tip)
  }

  private renderRung(node: HTMLSpanElement, rung: number | undefined): void {
    const glyph = rung === undefined ? undefined : RUNG_GLYPH[rung]
    node.hidden = glyph === undefined
    if (rung !== undefined && glyph !== undefined) {
      setText(node, glyph)
      node.dataset.rung = String(rung)
      this.retip(node, RUNG_TIP[rung])
    }
  }

  private retip(node: HTMLElement, tip: string): void {
    if (node.dataset.tip !== tip) {
      node.dataset.tip = tip
      if (this.tips !== null) {
        refreshElementTip(this.tips, node)
      }
    }
  }

  private worldNodes(): RailWorldNodes {
    const root = element('span', 'civ-world')
    root.hidden = true
    const era = element('span', 'civ-icon civ-world-era')
    artBox(era, SPRITE_ART)
    const count = (icon: 'countries' | 'cities'): [HTMLSpanElement, HTMLSpanElement] => {
      const box = element('span', 'civ-world-count')
      const pic = element('span', 'civ-icon')
      artBox(pic, SPRITE_ART)
      pic.style.backgroundImage = `url(${cardIconUrl(icon)})`
      const num = element('span', 'civ-world-num')
      box.append(pic, num)
      return [box, num]
    }
    const [countries, countriesNum] = count('countries')
    const [cities, citiesNum] = count('cities')
    root.append(era, countries, cities)
    if (this.tips !== null) {
      attachElementTip(this.tips, root, false)
    }
    return { root, era, countries, countriesNum, cities, citiesNum }
  }

  private makeRow(civ: number): Row {
    const button = element('button', 'civ-row')
    button.type = 'button'
    button.dataset.civ = String(civ)
    button.addEventListener('click', () => this.h.pick(civ))
    const emblem = element('span', 'civ-emblem')
    artBox(emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    const mid = element('span', 'civ-row-mid')
    const name = element('span', 'civ-row-name')
    const meta = element('span', 'civ-row-meta')
    const stageIcon = element('span', 'civ-icon')
    artBox(stageIcon, SPRITE_ART)
    const stageText = element('span')
    const world = this.worldNodes()
    const rung = element('span', 'civ-rung')
    rung.hidden = true
    if (this.tips !== null) {
      attachElementTip(this.tips, rung, false)
    }
    meta.append(rung, stageIcon, stageText, world.root)
    mid.append(name, meta)
    const right = element('span', 'civ-row-right')
    const top = element('span', 'civ-row-top')
    const spark = element('canvas', 'civ-spark')
    artCanvas(spark, RAIL_SPARK_W, RAIL_SPARK_H)
    const count = element('span', 'civ-row-count')
    top.append(spark, count)
    const badge = element('span', 'civ-badge')
    const badgeIcon = element('span', 'civ-icon')
    artBox(badgeIcon, SPRITE_ART)
    const badgeText = element('span')
    badge.append(badgeIcon, badgeText)
    if (this.tips !== null) {
      attachElementTip(this.tips, badge, false)
    }
    right.append(top, badge)
    button.append(emblem, mid, right)
    const wrap = element('div', 'civ-row-wrap')
    const watch = element('button', 'btn civ-watch')
    watch.type = 'button'
    watch.dataset.civ = String(civ)
    const eye = element('span', 'civ-icon civ-watch-eye')
    artBox(eye, SPRITE_ART)
    eye.style.backgroundImage = `url(${iconUrl('watch')})`
    watch.append(eye)
    watch.addEventListener('click', () => this.h.watch?.(civ))
    watch.hidden = this.h.watch === undefined
    wrap.append(button, watch)
    return { wrap, watch, button, emblem, name, stageIcon, stageText, spark, count, badge, badgeIcon, badgeText, world, rung, sig: '', spark_: '' }
  }
}
