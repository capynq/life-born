import { closerCityOf, familyOf, type WorldLook } from '../render/closer/fromWorld'
import { frameFor, type CloserFrame, type CloserView } from '../render/closer/frame'
import { cloudsAt } from '../render/closer/life/townLife'
import { makeClouds } from '../render/closer/scene/clouds'
import { fairLight, roomsUnder, townHere } from '../render/closer/scene/townHere'
import type { TownScene } from '../render/closer/scene/townScene'
import { CAUSE_NAMES, FAMILY_NAMES, type CloserCity } from '../render/closer/types'
import { NO_CITY } from '../systems/world/config'
import { cityName } from '../systems/world/names'
import { cityById } from '../systems/world/state'
import type { City, WorldState } from '../systems/world/types'
import { PURPOSE_STYLE } from './worldLabMarks'
import { eraText } from './worldLabText'

/* The lab's Closer view (world-sim design 5.7, W2): one city of the running model, drawn by the Closer renderer as it grows, changes era, is struck, falls to ruin and is built over. The view follows a region, not a city id, so a resettled site stays in view. Day, night or a slow cycle; previous and next city; Esc or the button goes back to the globe. */
export type NightMode = 'day' | 'night' | 'cycle'

const CYCLE_SECONDS = 24
const SCENES_KEPT = 12
const COST_SAMPLES = 240

function button(text: string, title: string): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'wl-chip'
  b.textContent = text
  b.title = title
  return b
}

export interface CloserEvents {
  onBack: () => void
}

/* The towns of a world in the order the view steps through them: live towns by size (capitals first), then ruins, newest first. */
export function cityOrder(s: WorldState): City[] {
  const capitals = new Set(s.countries.filter((c) => c.ended < 0).map((c) => c.capital))
  const live = s.cities.filter((c) => c.diedAt < 0).sort((a, b) => Number(capitals.has(b.id)) - Number(capitals.has(a.id)) || b.size - a.size || a.id - b.id)
  const ruins = s.cities.filter((c) => c.diedAt >= 0).sort((a, b) => b.diedAt - a.diedAt || a.id - b.id)
  return [...live, ...ruins]
}

/* The town standing on a region now, else its newest ruin. */
export function cityAt(s: WorldState, region: number): City | undefined {
  if (s.city[region] !== NO_CITY) {
    return cityById(s, s.city[region])
  }
  let best: City | undefined
  for (const c of s.cities) {
    if (c.region === region && c.diedAt >= 0 && (best === undefined || c.diedAt >= best.diedAt)) {
      best = c
    }
  }
  return best
}

export class CloserPane {
  readonly root = document.createElement('div')
  readonly canvas = document.createElement('canvas')
  region = -1
  mode: NightMode = 'day'
  private readonly title = document.createElement('div')
  private readonly facts = document.createElement('div')
  private readonly dayB = button('Day', 'Daylight')
  private readonly nightB = button('Night', 'Night: the lights are the bright thing')
  private readonly cycleB = button('Cycle', 'A slow day and night')
  private readonly ctx: CanvasRenderingContext2D
  private image: ImageData
  private readonly scenes = new Map<string, TownScene>()
  private readonly costs: number[] = []
  private clouds: Uint8Array | null = null
  private lastTime = 0
  last: CloserCity | null = null
  lastCity: City | null = null

  constructor(ev: CloserEvents, onStep: (dir: number) => void) {
    this.root.className = 'wl-closer'
    this.root.hidden = true
    this.canvas.className = 'wl-closer-canvas'
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D
    this.image = this.ctx.createImageData(this.canvas.width, this.canvas.height)
    const head = document.createElement('div')
    head.className = 'wl-closer-head'
    this.title.className = 'wl-closer-title'
    this.facts.className = 'wl-closer-facts'
    head.append(this.title, this.facts)
    const bar = document.createElement('div')
    bar.className = 'wl-closer-bar'
    const back = button('Globe', 'Back to the globe (Esc)')
    const prev = button('‹ Prev', 'Previous city (←)')
    const next = button('Next ›', 'Next city (→)')
    back.addEventListener('click', ev.onBack)
    prev.addEventListener('click', () => onStep(-1))
    next.addEventListener('click', () => onStep(1))
    this.dayB.addEventListener('click', () => (this.mode = 'day'))
    this.nightB.addEventListener('click', () => (this.mode = 'night'))
    this.cycleB.addEventListener('click', () => (this.mode = 'cycle'))
    bar.append(back, prev, next, this.dayB, this.nightB, this.cycleB)
    this.root.append(this.canvas, head, bar)
  }

  get active(): boolean {
    return !this.root.hidden
  }

  open(region: number): void {
    this.region = region
    this.root.hidden = false
  }

  close(): void {
    this.root.hidden = true
  }

  nightAt(time: number): number {
    if (this.mode === 'day') {
      return 0
    }
    if (this.mode === 'night') {
      return 1
    }
    const k = 0.5 - 0.5 * Math.cos((time / CYCLE_SECONDS) * Math.PI * 2)
    return Math.max(0, Math.min(1, (k - 0.3) / 0.4))
  }

  /* Lays the canvas over the pane as the game lays its picture over the view (closer/frame.ts). */
  private place(view: CloserView, cx: number, cy: number): CloserFrame {
    const { frame, scale, left, top } = frameFor(view, cx, cy)
    if (this.canvas.width !== frame.w || this.canvas.height !== frame.h) {
      this.canvas.width = frame.w
      this.canvas.height = frame.h
      this.image = this.ctx.createImageData(frame.w, frame.h)
    }
    Object.assign(this.canvas.style, { left: `${left}px`, top: `${top}px`, width: `${frame.w * scale}px`, height: `${frame.h * scale}px` })
    return frame
  }

  private sceneFor(city: CloserCity): TownScene {
    const key = `${city.seed}:${city.family}:${city.site.key}`
    let scene = this.scenes.get(key)
    if (scene === undefined) {
      scene = townHere(city)
      if (this.scenes.size >= SCENES_KEPT) {
        const first = this.scenes.keys().next().value
        if (first !== undefined) {
          this.scenes.delete(first)
        }
      }
      this.scenes.set(key, scene)
    }
    return scene
  }

  /* Draws the followed region's town for the model as it stands; returns false when the region holds no town yet. */
  render(look: WorldLook, s: WorldState, year: number, time: number): boolean {
    if (this.region < 0) {
      this.region = cityOrder(s)[0]?.region ?? -1
    }
    const city = this.region >= 0 ? cityAt(s, this.region) : undefined
    this.lastCity = city ?? null
    if (city === undefined) {
      this.title.textContent = 'No town here yet'
      this.facts.textContent = ''
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      return false
    }
    const rec = closerCityOf(look, s, city, year, familyOf(look))
    this.last = rec
    const scene = this.sceneFor(rec)
    const { guide } = scene
    if (guide === null) {
      return false
    }
    const night = this.nightAt(time)
    const light = fairLight(night)
    const frame = this.place({ w: this.root.clientWidth, h: this.root.clientHeight, dpr: window.devicePixelRatio }, guide.cx, guide.cy)
    scene.follow(rec, null, frame, light, time)
    const out = new Uint32Array(this.image.data.buffer)
    this.clouds ??= makeClouds()
    const t0 = performance.now()
    scene.paint(time, cloudsAt(time, rec.seed), this.clouds, roomsUnder(light, rec.family), out)
    scene.live(Math.max(0, time - this.lastTime), time, rec, light, null, false, out)
    this.lastTime = time
    this.costs.push(performance.now() - t0)
    if (this.costs.length > COST_SAMPLES) {
      this.costs.shift()
    }
    this.ctx.putImageData(this.image, 0, 0)
    const name = cityName(s.seed, s.civ, city)
    const dead = city.diedAt >= 0
    this.title.textContent = dead ? `Ruins of ${name}` : name
    const purpose = PURPOSE_STYLE[city.purpose]?.name ?? ''
    const bits = [rec.capital && city.purpose !== 0 ? `${purpose}, capital` : purpose, eraText(city.eraNow), FAMILY_NAMES[rec.family]]
    if (dead) {
      bits.push(CAUSE_NAMES[rec.cause])
    }
    this.facts.textContent = bits.join(' · ')
    this.dayB.setAttribute('aria-pressed', String(this.mode === 'day'))
    this.nightB.setAttribute('aria-pressed', String(this.mode === 'night'))
    this.cycleB.setAttribute('aria-pressed', String(this.mode === 'cycle'))
    this.root.dataset.night = night > 0.5 ? '1' : '0'
    return true
  }

  /* Draw cost (colours and life, without the baking) over the last frames, in ms. */
  cost(): { n: number; median: number; p90: number; max: number } {
    const v = [...this.costs].sort((a, b) => a - b)
    const at = (q: number): number => (v.length === 0 ? 0 : v[Math.min(v.length - 1, Math.floor(q * v.length))])
    return { n: v.length, median: at(0.5), p90: at(0.9), max: v.at(-1) ?? 0 }
  }
}
