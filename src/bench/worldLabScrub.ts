import { SNAP } from '../systems/world/config'
import type { WorldState } from '../systems/world/types'
import { pastList } from './worldLabView'

/* The look-back scrubber: a strip of the world's snapshots in time order, one notch each, coloured by era; dragging it shows that past picture on the globe (from the snapshot alone; the model is never rewound). The live end returns to now. */
const ERA_RGB = ['#ff9a4a', '#d8d070', '#e0b060', '#c89058', '#ffb060', '#e8f0ff', '#9fe0e6', '#c8a0ff']

export interface ScrubEvents {
  onPick: (index: number | null) => void
}

export class Scrubber {
  readonly root = document.createElement('div')
  private readonly strip = document.createElement('canvas')
  private readonly range = document.createElement('input')
  private readonly label = document.createElement('output')
  private readonly live = document.createElement('button')
  private count = 0
  private key = ''

  constructor(ev: ScrubEvents) {
    this.root.className = 'wl-scrub'
    this.range.type = 'range'
    this.range.min = '0'
    this.range.step = '1'
    this.range.setAttribute('aria-label', 'Look back through this world’s past')
    this.range.addEventListener('input', () => {
      const i = Number(this.range.value)
      ev.onPick(i >= this.count ? null : i)
    })
    this.live.type = 'button'
    this.live.className = 'wl-chip'
    this.live.textContent = 'Now'
    this.live.title = 'Back to the present'
    this.live.addEventListener('click', () => {
      this.range.value = String(this.count)
      ev.onPick(null)
    })
    const track = document.createElement('div')
    track.className = 'wl-scrub-track'
    this.strip.className = 'wl-scrub-strip'
    this.strip.height = 8
    track.append(this.strip, this.range)
    const look = document.createElement('span')
    look.className = 'wl-scrub-title'
    look.textContent = 'Look back'
    this.root.append(look, track, this.label, this.live)
  }

  /* Keeps the notches in step with the world's snapshots; `picked` is the shown index or null for now. */
  sync(s: WorldState, picked: number | null, text: string): void {
    const list = pastList(s)
    const key = `${list.length}|${list.at(-1)?.year ?? -1}`
    if (key !== this.key) {
      this.key = key
      this.count = list.length
      this.range.max = String(list.length)
      this.drawStrip(list)
    }
    if (document.activeElement !== this.range) {
      this.range.value = String(picked ?? this.count)
    }
    this.label.textContent = text
    this.live.setAttribute('aria-pressed', String(picked === null))
  }

  private drawStrip(list: { era: number; kind: number }[]): void {
    const w = 400
    this.strip.width = w
    const ctx = this.strip.getContext('2d')
    if (ctx === null) {
      return
    }
    ctx.clearRect(0, 0, w, 8)
    const n = list.length + 1
    list.forEach((p, i) => {
      ctx.fillStyle = ERA_RGB[p.era] ?? '#9fb0c8'
      ctx.globalAlpha = p.kind === SNAP.key ? 0.55 : 1
      ctx.fillRect(Math.floor((i * w) / n), p.kind === SNAP.key ? 2 : 0, Math.max(1, Math.floor(w / n) - 1), p.kind === SNAP.key ? 6 : 8)
    })
    ctx.globalAlpha = 1
    ctx.fillStyle = '#e6f3f7'
    ctx.fillRect(w - Math.floor(w / n), 0, Math.floor(w / n), 8)
  }
}
