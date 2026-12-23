import { artBox } from './artUnit'
import { attachElementTip, type TipLayer } from './tooltip'
import { DASH_ART } from './watchArea.constants'
import { areaTip } from './watchAreaText'

/* The watch strip's area line (LB-124 watch): the watched civ's star count inside the stage it is in, at the HUD's unit (LB-127). Its art is as many pixels wide as the track holds whole units (read on a resize only) and WATCH_AREA_H tall; the line and the fill under it are runs of whole art pixels, so it is as crisp as every other picture. Only the filled shape takes the pointer, so the stage icons under it keep their tips. */

export const WATCH_AREA_H = 11
const SVG_NS = 'http://www.w3.org/2000/svg'

export interface AreaView {
  xs: number[]
  ys: number[]
  low: number
  top: number
  /* Left of this place the counts were never heard: the line there is dashed. */
  heard?: number
}

const columnOf = (at: number, w: number): number => Math.min(w - 1, Math.max(0, Math.round(at * w)))

/* The line's row per art column, -1 outside the stage's span (its first column is the one its stage block starts at): the points joined straight, then snapped to whole pixels. */
export function areaColumns(area: AreaView, w: number, h: number = WATCH_AREA_H): number[] {
  const out = new Array<number>(w).fill(-1)
  const n = area.xs.length
  if (n === 0 || w < 1) {
    return out
  }
  const x0 = columnOf(area.xs[0], w)
  const x1 = Math.max(x0, columnOf(area.xs[n - 1] - 1 / w, w))
  let k = 0
  for (let x = x0; x <= x1; x++) {
    const at = x / w
    while (k < n - 2 && area.xs[k + 1] < at) {
      k++
    }
    const a = area.xs[k]
    const b = area.xs[Math.min(n - 1, k + 1)]
    const t = b > a ? Math.min(1, Math.max(0, (at - a) / (b - a))) : 0
    const y = area.ys[k] + (area.ys[Math.min(n - 1, k + 1)] - area.ys[k]) * t
    out[x] = Math.round((1 - Math.min(1, Math.max(0, y))) * (h - 1))
  }
  return out
}

export class WatchArea {
  readonly node: SVGSVGElement
  private readonly fill: SVGPathElement
  private readonly line: SVGPathElement
  private w = 0
  private sig = ''
  private view: AreaView | null = null

  constructor(tips: TipLayer) {
    this.node = document.createElementNS(SVG_NS, 'svg')
    this.node.setAttribute('class', 'watch-area')
    this.node.setAttribute('shape-rendering', 'crispEdges')
    this.node.setAttribute('role', 'img')
    this.node.setAttribute('tabindex', '0')
    attachElementTip(tips, this.node as unknown as HTMLElement)
    this.fill = document.createElementNS(SVG_NS, 'path')
    this.fill.setAttribute('class', 'watch-area-fill')
    this.line = document.createElementNS(SVG_NS, 'path')
    this.line.setAttribute('class', 'watch-area-line')
    this.node.append(this.fill, this.line)
    this.node.style.display = 'none'
  }

  /* The track's width and the unit, both in CSS px, read on a resize: the art keeps whole units. */
  fit(widthPx: number, unitPx: number): void {
    const w = Math.max(1, Math.floor(widthPx / Math.max(1e-6, unitPx)))
    if (w === this.w) {
      return
    }
    this.w = w
    this.node.setAttribute('viewBox', `0 0 ${w} ${WATCH_AREA_H}`)
    artBox(this.node, w, WATCH_AREA_H)
    this.sig = ''
    this.show(this.view)
  }

  show(area: AreaView | null): void {
    this.view = area
    const rows = area === null || this.w === 0 ? null : areaColumns(area, this.w)
    const dashTo = area?.heard === undefined ? 0 : columnOf(area.heard, this.w)
    const sig = rows === null ? '' : `${dashTo}|${rows.join(',')}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.node.style.display = sig === '' ? 'none' : ''
    if (area === null || rows === null) {
      return
    }
    const start = rows.findIndex((y) => y >= 0)
    const tip = areaTip(area.low, area.top, dashTo <= start)
    this.node.dataset.tip = tip
    this.node.setAttribute('aria-label', tip)
    let fill = ''
    let line = ''
    let prev = -1
    rows.forEach((y, x) => {
      if (y < 0) {
        prev = -1
        return
      }
      if (y + 1 < WATCH_AREA_H) {
        fill += `M${x} ${y + 1}h1v${WATCH_AREA_H - y - 1}h-1z`
      }
      const top = prev < 0 ? y : Math.min(prev, y)
      const bottom = prev < 0 ? y : Math.max(prev, y)
      if (x >= dashTo || (x - start) % (2 * DASH_ART) < DASH_ART) {
        line += `M${x} ${top}h1v${bottom - top + 1}h-1z`
      }
      prev = y
    })
    this.fill.setAttribute('d', fill)
    this.line.setAttribute('d', line)
  }
}
