import { artBox, artCanvas, SPRITE_ART } from './artUnit'
import { drawSparkline, EMBLEM_LARGE, iconUrl } from './civIcons'
import { element } from './dom'
import { guideButton } from './guideButton'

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
  sig: string
  spark_: string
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
  private open: boolean
  private primed = false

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
    head.append(this.toggle, guideButton('rail'), this.headText, this.viewButton, guideButton('map'))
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
    if (key === this.newsKey) {
      return
    }
    this.newsKey = key
    this.news.hidden = news === null
    if (news === null) {
      return
    }
    this.news.style.setProperty('--civ-hue', news.hue)
    this.newsEmblem.style.backgroundImage = news.emblem === '' ? '' : `url(${news.emblem})`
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
    const sig = `${r.name}|${r.hue}|${r.stageText}|${r.count}|${r.badge}|${r.tone}|${r.trouble ? 1 : 0}|${r.ended ? 1 : 0}|${selected ? 1 : 0}|${watching ? 1 : 0}`
    if (sig !== row.sig) {
      row.sig = sig
      const b = row.button
      b.className = `civ-row${r.ended ? ' is-ended' : ''}${r.trouble ? ' is-trouble' : ''}${selected ? ' is-selected' : ''}${b.classList.contains('is-new') ? ' is-new' : ''}${b.classList.contains('is-flash') ? ' is-flash' : ''}`
      b.style.setProperty('--civ-hue', r.hue)
      b.setAttribute('aria-label', `${r.name}, ${r.stageText}${r.badge === '' ? '' : `, ${r.badge}`}: fly there`)
      row.emblem.style.backgroundImage = r.emblem === '' ? '' : `url(${r.emblem})`
      row.name.textContent = r.name
      row.stageIcon.style.backgroundImage = r.stageIcon === '' ? '' : `url(${r.stageIcon})`
      row.stageText.textContent = r.stageText
      row.count.textContent = r.count
      row.badge.hidden = r.badge === ''
      row.badge.className = `civ-badge is-${r.tone}`
      row.badgeIcon.style.backgroundImage = r.badgeIcon === '' ? '' : `url(${r.badgeIcon})`
      row.badgeText.textContent = r.badge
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
    meta.append(stageIcon, stageText)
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
    return { wrap, watch, button, emblem, name, stageIcon, stageText, spark, count, badge, badgeIcon, badgeText, sig: '', spark_: '' }
  }
}
