import { artCanvas, SPRITE_ART } from './artUnit'
import { element, setText } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'
import { CRAFT_GLYPHS, GLYPH_INKS, TRAFFIC_GLYPHS, type TrafficGlyph } from './trafficRow.constants'

/* One kind of craft on the row: its glyph and a short count. */
export interface TrafficItem {
  glyph: TrafficGlyph
  count: string
}

/* The Traffic row of a star or a seat world: glyphs and counts on one quiet line; the words are in its tooltip. */
export interface TrafficView {
  items: TrafficItem[]
  tip: string
}

function drawGlyph(canvas: HTMLCanvasElement, glyph: TrafficGlyph): void {
  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  ctx.clearRect(0, 0, SPRITE_ART, SPRITE_ART)
  const inks = GLYPH_INKS[CRAFT_GLYPHS.has(glyph) ? 'craft' : 'ship']
  TRAFFIC_GLYPHS[glyph].forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      if (line[x] !== '.') {
        ctx.fillStyle = line[x] === '#' ? inks.lit : inks.dim
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
}

/* The row (LB-133 step 6, show not tell): each kind of craft round the place as a glyph and its count. */
export class TrafficRow {
  readonly root: HTMLDivElement
  private sig = ''

  constructor(tips: TipLayer | null) {
    this.root = element('div', 'line card-traffic')
    this.root.hidden = true
    if (tips !== null) {
      attachElementTip(tips, this.root, false)
    }
  }

  show(view: TrafficView | null): void {
    this.root.hidden = view === null
    if (view === null) {
      return
    }
    const sig = `${view.tip}|${view.items.map((i) => `${i.glyph}${i.count}`).join(',')}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.root.dataset.tip = view.tip
    this.root.replaceChildren()
    for (const item of view.items) {
      const cell = element('span', 'card-traffic-item')
      const canvas = element('canvas', 'card-traffic-glyph')
      artCanvas(canvas, SPRITE_ART)
      drawGlyph(canvas, item.glyph)
      const count = element('span', 'card-traffic-count')
      setText(count, item.count)
      cell.append(canvas, count)
      this.root.append(cell)
    }
  }
}
