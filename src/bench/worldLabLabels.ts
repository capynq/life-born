import type { BuiltWorld } from '../systems/world/classes'
import type { GlobeView, View } from './worldLabGlobe'
import { countryRoot, unionRoot } from '../systems/world/names'
import type { WorldView } from './worldLabView'

const MIN_REGIONS = 3
const MAX_LABELS = 8

/* Names on the larger countries, at the middle of their visible land; plain DOM text over the pixel canvas so it stays crisp. */
export class Labels {
  readonly root = document.createElement('div')
  private readonly pool: HTMLSpanElement[] = []
  private readonly sumX = new Float64Array(256)
  private readonly sumY = new Float64Array(256)
  private readonly seen = new Int32Array(256)

  constructor() {
    this.root.className = 'wl-labels'
    this.root.setAttribute('aria-hidden', 'true')
  }

  update(g: GlobeView, world: BuiltWorld, seed: number, civ: number, v: WorldView, view: View, scale: number, hover: number): void {
    let used = 0
    if (view === 'countries') {
      this.sumX.fill(0)
      this.sumY.fill(0)
      this.seen.fill(0)
      for (const r of world.land.habList) {
        const o = v.owner[r]
        if (o === 255) {
          continue
        }
        const p = g.project(world, world.land.site[r])
        if (p.front) {
          this.sumX[o] += p.x
          this.sumY[o] += p.y
          this.seen[o]++
        }
      }
      const big = v.countries
        .filter((c) => this.seen[c.id] >= MIN_REGIONS)
        .sort((a, b) => this.seen[b.id] - this.seen[a.id] || a.id - b.id)
        .slice(0, MAX_LABELS)
      for (const c of big) {
        const span = this.span(used++)
        span.textContent = c.partner >= 0 ? unionRoot(seed, civ, c) : countryRoot(seed, civ, c.root)
        span.style.transform = `translate(${Math.round((this.sumX[c.id] / this.seen[c.id]) * scale)}px, ${Math.round((this.sumY[c.id] / this.seen[c.id]) * scale)}px) translate(-50%, -50%)`
        span.style.fontSize = `${Math.min(22, 12 + this.seen[c.id] * 0.5)}px`
        span.classList.toggle('wl-dim', hover >= 0 && hover !== c.id)
      }
    }
    for (let i = used; i < this.pool.length; i++) {
      this.pool[i].hidden = true
    }
  }

  private span(i: number): HTMLSpanElement {
    let span = this.pool[i]
    if (span === undefined) {
      span = document.createElement('span')
      span.className = 'wl-label'
      this.pool.push(span)
      this.root.append(span)
    }
    span.hidden = false
    return span
  }
}
