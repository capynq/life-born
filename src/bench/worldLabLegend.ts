import { drawIcon, ICONS, type IconKey } from './worldLabIcons'

/* The legend of pictograms over the globe's corner: the same glyphs the globe pins on places, each lit while its event is on the globe and faint otherwise, so the legend also says what is happening now. */
const ORDER: readonly IconKey[] = ['war', 'plague', 'famine', 'union', 'breakup', 'rise', 'fall', 'ruin']
const PX = 3

export class Legend {
  readonly root = document.createElement('div')
  private readonly items = new Map<IconKey, { box: HTMLElement; canvas: HTMLCanvasElement; on: boolean | null }>()

  constructor() {
    this.root.className = 'wl-legend-icons'
    this.root.setAttribute('aria-label', 'What the pictograms mean')
    for (const key of ORDER) {
      const box = document.createElement('div')
      box.className = 'wl-icon'
      const canvas = document.createElement('canvas')
      canvas.width = 9 * PX
      canvas.height = 9 * PX
      const label = document.createElement('span')
      label.textContent = ICONS[key].label
      box.append(canvas, label)
      this.root.append(box)
      this.items.set(key, { box, canvas, on: null })
    }
  }

  update(on: ReadonlyMap<string, number>): void {
    for (const [key, item] of this.items) {
      const lit = on.has(key)
      if (item.on === lit) {
        continue
      }
      item.on = lit
      item.box.classList.toggle('wl-icon-on', lit)
      const ctx = item.canvas.getContext('2d')
      if (ctx !== null) {
        ctx.clearRect(0, 0, item.canvas.width, item.canvas.height)
        drawIcon(ctx, ICONS[key], PX, PX, PX, !lit)
      }
    }
  }
}
