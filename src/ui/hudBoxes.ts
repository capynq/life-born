import { ART_SCALE } from '../config'
import type { BoxRect } from '../render/edgeClamp'

const HUD_SELECTOR = '.panel, .breadcrumb, .controls, .hint, .card'
const READ_FLOOR_MS = 500

export class HudBoxes {
  private cached: BoxRect[] = []
  private dirty = true
  private readAt = Number.NEGATIVE_INFINITY
  private readonly root: HTMLElement

  constructor(root: HTMLElement) {
    this.root = root
    const mark = (): void => {
      this.dirty = true
    }
    window.addEventListener('resize', mark)
    new MutationObserver(mark).observe(root, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'], childList: true })
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(mark)
      root.querySelectorAll<HTMLElement>(HUD_SELECTOR).forEach((el) => observer.observe(el))
    }
  }

  boxes(nowMs: number): readonly BoxRect[] {
    if (this.dirty || nowMs - this.readAt > READ_FLOOR_MS) {
      this.dirty = false
      this.readAt = nowMs
      this.cached = []
      for (const el of this.root.querySelectorAll<HTMLElement>(HUD_SELECTOR)) {
        const r = el.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) {
          continue
        }
        this.cached.push({ left: r.left / ART_SCALE, top: r.top / ART_SCALE, right: r.right / ART_SCALE, bottom: r.bottom / ART_SCALE })
      }
    }
    return this.cached
  }
}
