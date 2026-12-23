import { wholePx } from './artUnit'
import { element } from './dom'
import { guideButton } from './guideButton'
import { PLATE_BLOCKS, PLATE_GAP_PX } from './rail.constants'
import { RailFold } from './railFold'
import { RailHead } from './railHead'
import { RailNews } from './railNews'
import { placePlate, type RailBox } from './railPlace'
import { RailPlate } from './railPlate'
import { RailPointer } from './railPointer'
import { isCramped } from './railRoom'
import { RailRow } from './railRow'
import { RAIL_LABEL } from './railText'
import type { RailHandlers, RailRowView, RailView } from './railTypes'
import type { TipLayer } from './tooltip'

export type { RailHandlers, RailNewsView, RailRowView, RailView, RailWorldView } from './railTypes'

/* The rail of flags (LB-135, layout B): a slim column on the left under the top line, shown once a civilisation exists. Its head counts them, its rows are one people each, biggest first, and its foot folds the list. The plate with a people's name and facts slides out beside the row pointed at, else the one with the keyboard's focus, else the selected one. */
export class CivRail {
  readonly root: HTMLElement
  private readonly list: HTMLDivElement
  private readonly holder: HTMLDivElement
  private readonly head: RailHead
  private readonly fold: RailFold
  private readonly news: RailNews
  private readonly plate: RailPlate
  private readonly pointer = new RailPointer(() => this.plate.box, () => this.showPlate())
  private readonly rows = new Map<number, RailRow>()
  private view: RailView | null = null
  private order = ''
  private focused = -1
  private selected = -1
  /* The player's own choice; a rail without the room for its rows folds whatever it says. */
  private open: boolean
  private cramped = false
  private primed = false

  constructor(
    parent: HTMLElement,
    private readonly h: RailHandlers,
    open: boolean,
  ) {
    this.open = open
    this.root = element('aside', 'panel civ-rail')
    this.root.setAttribute('aria-label', RAIL_LABEL)
    this.root.hidden = true
    this.head = new RailHead(() => h.next(), () => h.toggleView())
    this.fold = new RailFold(() => {
      if (!this.cramped) {
        this.open = !this.open
        this.refold()
        h.collapsed(this.open)
      }
    })
    this.news = new RailNews((civ) => h.pick(civ))
    this.plate = new RailPlate(h.watch === undefined ? undefined : (civ) => h.watch?.(civ))
    this.list = element('div', 'civ-rows')
    this.list.addEventListener('scroll', () => {
      this.showPlate()
      this.edges()
    })
    this.holder = element('div', 'civ-rows-box')
    this.holder.append(this.list)
    this.root.addEventListener('pointermove', (event) => this.pointer.move(event.clientX, event.clientY))
    this.root.addEventListener('keydown', (event) => this.onKey(event))
    this.root.append(this.head.root, this.news.root, this.holder, this.fold.root, guideButton('rail', true))
    parent.append(this.root)
    this.refold()
  }

  /* Sits under the top line, whose height changes with its lines. */
  below(anchor: HTMLElement): void {
    const page = anchor.parentElement ?? this.root
    const place = (): void => {
      /* offsetTop and offsetHeight are whole CSS pixels, which can be a device pixel off. */
      page.style.setProperty('--civ-rail-top', `${wholePx(anchor.getBoundingClientRect().bottom - page.getBoundingClientRect().top)}px`)
    }
    place()
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => requestAnimationFrame(place)).observe(anchor)
    }
  }

  setTips(tips: TipLayer): void {
    for (const part of [this.head, this.fold, this.news, this.plate]) {
      part.setTips(tips)
    }
  }

  render(view: RailView): void {
    this.view = view
    const shown = view.rows.length > 0
    if (this.root.hidden === shown) {
      this.root.hidden = !shown
    }
    if (!shown) {
      return
    }
    this.head.render(view)
    this.news.render(view.news)
    const live = new Set<number>()
    for (const r of view.rows) {
      live.add(r.civ)
      this.rowOf(r.civ).render(r, view.selected === r.civ, view.watching === r.civ)
    }
    for (const [civ, row] of this.rows) {
      if (!live.has(civ)) {
        row.wrap.remove()
        this.rows.delete(civ)
        this.pointer.forget(civ)
      }
    }
    this.sort(view.rows)
    this.primed = true
    this.measure()
    if (view.selected !== this.selected) {
      this.selected = view.selected
      this.reveal(view.selected)
    }
    this.showPlate()
    this.edges()
  }

  /* Lights the row a piece of news is about. */
  flash(civ: number): void {
    this.rows.get(civ)?.flash()
  }

  private get listed(): boolean {
    return this.open && !this.cramped
  }

  private measure(): void {
    const row = this.rows.values().next().value
    const cramped = row !== undefined && isCramped(this.root, this.holder, row.wrap, row.button, this.rows.size)
    if (cramped !== this.cramped) {
      this.cramped = cramped
      this.refold()
    }
  }

  private refold(): void {
    this.root.classList.toggle('is-collapsed', !this.listed)
    this.fold.render(this.open, this.cramped)
    this.reveal(this.selected)
    this.showPlate()
  }

  private rowOf(civ: number): RailRow {
    const held = this.rows.get(civ)
    if (held !== undefined) {
      return held
    }
    const row = new RailRow(civ, () => this.h.pick(civ))
    row.wrap.addEventListener('pointerenter', (event) => {
      this.pointer.move(event.clientX, event.clientY)
      this.pointer.enter(civ)
    })
    row.wrap.addEventListener('pointerleave', () => this.pointer.leave())
    row.wrap.addEventListener('focusin', (event) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) {
        this.focused = civ
        this.showPlate()
      }
    })
    row.wrap.addEventListener('focusout', (event) => {
      if (this.focused === civ && !(event.relatedTarget instanceof Node && row.wrap.contains(event.relatedTarget))) {
        this.focused = -1
        this.showPlate()
      }
    })
    this.rows.set(civ, row)
    if (this.primed) {
      row.arrive()
    }
    return row
  }

  /* Only the rows out of place move, so the one with the focus or the plate keeps it. */
  private sort(rows: readonly RailRowView[]): void {
    const order = rows.map((r) => r.civ).join(',')
    if (order === this.order) {
      return
    }
    this.order = order
    const held = document.activeElement
    rows.forEach((r, k) => {
      const wrap = this.rowOf(r.civ).wrap
      const at = this.list.children[k]
      if (at === undefined) {
        this.list.append(wrap)
      } else if (at !== wrap) {
        this.list.insertBefore(wrap, at)
      }
    })
    if (held !== document.activeElement && this.list.contains(held)) {
      ;(held as HTMLElement).focus({ preventScroll: true })
    }
  }

  /* The keyboard's arrows walk the list; Right goes to the eye on the plate and Left comes back. */
  private onKey(event: KeyboardEvent): void {
    const target = event.target instanceof HTMLElement ? event.target : null
    const wrap = target?.closest<HTMLElement>('.civ-row-wrap') ?? null
    if (wrap === null || this.focused < 0 || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    const row = wrap.querySelector<HTMLElement>('.civ-row')
    const next = event.key === 'ArrowDown' ? wrap.nextElementSibling : event.key === 'ArrowUp' ? wrap.previousElementSibling : null
    const goal = event.key === 'ArrowRight' && !this.plate.eye.hidden && wrap.contains(this.plate.eye) ? this.plate.eye : event.key === 'ArrowLeft' ? row : (next?.querySelector<HTMLElement>('.civ-row') ?? null)
    if (goal !== null) {
      event.preventDefault()
      event.stopPropagation()
      goal.focus()
    }
  }

  private showPlate(): void {
    const civ = this.focusedEye() ? this.focused : this.pointer.over >= 0 ? this.pointer.over : this.focused >= 0 ? this.focused : this.selected
    const row = this.rows.get(civ)
    const facts = this.view?.rows.find((r) => r.civ === civ)
    const { root } = this.plate
    const held = this.pointer.over < 0 && this.focused < 0
    if (row === undefined || facts === undefined || !this.listed || this.root.hidden || (held && !this.inView(row))) {
      root.hidden = true
      return
    }
    this.plate.render(facts, this.view?.watching === civ, this.h.watch !== undefined)
    if (root.parentElement !== row.wrap) {
      row.wrap.append(root)
      root.classList.remove('is-out')
      void root.offsetWidth
      root.classList.add('is-out')
    }
    root.classList.toggle('is-held', held)
    root.hidden = false
    this.placePlate(row)
  }

  private focusedEye(): boolean {
    return this.focused >= 0 && document.activeElement === this.plate.eye
  }

  private placePlate(row: RailRow): void {
    const { root } = this.plate
    const rail = this.root.getBoundingClientRect()
    const news = this.news.root.hidden ? rail.top : this.news.root.getBoundingClientRect().bottom
    const gap = PLATE_GAP_PX * (Number.parseFloat(getComputedStyle(root).getPropertyValue('--ui-scale')) || 1)
    const blocks: RailBox[] = [...(this.root.parentElement?.querySelectorAll(PLATE_BLOCKS) ?? [])].map((node) => node.getBoundingClientRect()).filter((box) => box.width > 0)
    const at = placePlate({ row: row.button.getBoundingClientRect(), left: rail.right + gap, width: root.offsetWidth, height: root.offsetHeight, view: { width: window.innerWidth, height: window.innerHeight }, floor: news + (this.news.root.hidden ? 0 : gap), gap, blocks })
    const whole = (px: number): string => `${wholePx(px)}px`
    root.style.left = whole(at.left)
    root.style.top = whole(at.top)
  }

  private inView(row: RailRow): boolean {
    const list = this.list.getBoundingClientRect()
    const box = row.button.getBoundingClientRect()
    const middle = (box.top + box.bottom) / 2
    return middle > list.top && middle < list.bottom
  }

  /* Brings the newly selected row into the list, unless the pointer is choosing there. */
  private reveal(civ: number): void {
    const row = this.rows.get(civ)
    if (row === undefined || this.pointer.over >= 0 || !this.listed) {
      return
    }
    const top = row.wrap.offsetTop
    const bottom = top + row.wrap.offsetHeight
    if (top < this.list.scrollTop) {
      this.list.scrollTop = top
    } else if (bottom > this.list.scrollTop + this.list.clientHeight) {
      this.list.scrollTop = bottom - this.list.clientHeight
    }
  }

  /* Whether there is more above and below, for the shade at the list's ends. */
  private edges(): void {
    const { scrollTop, clientHeight, scrollHeight } = this.list
    this.holder.classList.toggle('has-above', scrollTop > 1)
    this.holder.classList.toggle('has-below', scrollTop + clientHeight < scrollHeight - 1)
  }
}
