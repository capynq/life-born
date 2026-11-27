import { SPEED_LADDER, yearsPerSecondOf } from '../speedLadder'
import { WORLD_CLASSES } from '../systems/world/classes'
import type { View } from './worldLabGlobe'
import { rateText } from './worldLabText'

/* The lab's controls: world class and seed, the three views, play and the years-per-second ladder with its two presets, and the stage jumps. They only call back; the lab owns the state. */

export const DEFAULT_RATE = SPEED_LADDER.indexOf(1)

export interface ControlEvents {
  onClass: (id: string) => void
  onSeed: (seed: number) => void
  onView: (view: View) => void
  onPlay: () => void
  onRate: (index: number) => void
  onTheirPace: () => void
  onDefault: () => void
  onJump: (stage: number) => void
}

function button(text: string, cls: string, title = ''): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = cls
  b.textContent = text
  if (title !== '') {
    b.title = title
  }
  return b
}

export function yearsPerSecond(index: number): number {
  return yearsPerSecondOf(SPEED_LADDER[index])
}

export class Controls {
  readonly top = document.createElement('div')
  readonly bottom = document.createElement('div')
  private readonly classes = new Map<string, HTMLButtonElement>()
  private readonly views = new Map<View, HTMLButtonElement>()
  private readonly seed = document.createElement('input')
  private readonly play = button('Pause', 'wl-play')
  private readonly slider = document.createElement('input')
  private readonly rate = document.createElement('output')
  private readonly pace = button('Their pace', 'wl-chip', 'Follow the speed that suits this stage of their history')
  private readonly clock = button('Default clock', 'wl-chip', 'The game’s normal speed: 2.78 million years a second')

  constructor(ev: ControlEvents) {
    this.top.className = 'wl-top'
    this.bottom.className = 'wl-bottom'
    const worlds = document.createElement('div')
    worlds.className = 'wl-seg'
    worlds.setAttribute('role', 'group')
    worlds.setAttribute('aria-label', 'World')
    for (const c of WORLD_CLASSES) {
      const b = button(c.label, 'wl-seg-b')
      b.addEventListener('click', () => ev.onClass(c.id))
      this.classes.set(c.id, b)
      worlds.append(b)
    }
    const seedBox = document.createElement('label')
    seedBox.className = 'wl-seed'
    seedBox.append('Seed')
    this.seed.type = 'number'
    this.seed.min = '1'
    this.seed.addEventListener('change', () => ev.onSeed(Math.max(1, Math.floor(Number(this.seed.value)) || 1)))
    const dice = button('New', 'wl-chip', 'A new world of this class')
    dice.addEventListener('click', () => ev.onSeed(1 + Math.floor(Math.random() * 99999)))
    seedBox.append(this.seed, dice)
    const views = document.createElement('div')
    views.className = 'wl-seg wl-views'
    for (const [v, label] of [
      ['countries', 'Countries'],
      ['cities', 'Cities'],
      ['natural', 'Natural'],
    ] as [View, string][]) {
      const b = button(label, 'wl-seg-b')
      b.addEventListener('click', () => ev.onView(v))
      this.views.set(v, b)
      views.append(b)
    }
    this.top.append(worlds, seedBox, views)

    this.play.addEventListener('click', ev.onPlay)
    this.slider.type = 'range'
    this.slider.min = '0'
    this.slider.max = String(SPEED_LADDER.length - 1)
    this.slider.step = '1'
    this.slider.setAttribute('aria-label', 'Years per second')
    this.slider.addEventListener('input', () => ev.onRate(Number(this.slider.value)))
    this.pace.addEventListener('click', ev.onTheirPace)
    this.clock.addEventListener('click', ev.onDefault)
    const speed = document.createElement('div')
    speed.className = 'wl-speed'
    speed.append(this.slider, this.rate)
    const jumps = document.createElement('div')
    jumps.className = 'wl-jumps'
    jumps.append(Object.assign(document.createElement('span'), { textContent: 'Jump to' }))
    for (const [stage, label] of [
      [1, 'Farms'],
      [2, 'Cities'],
      [3, 'Space'],
      [4, 'Stars'],
    ] as [number, string][]) {
      const b = button(label, 'wl-chip')
      b.addEventListener('click', () => ev.onJump(stage))
      jumps.append(b)
    }
    this.bottom.append(this.play, speed, this.pace, this.clock, jumps)
  }

  sync(cls: string, seed: number, view: View, playing: boolean, rate: number, follow: boolean): void {
    for (const [id, b] of this.classes) {
      b.setAttribute('aria-pressed', String(id === cls))
    }
    for (const [v, b] of this.views) {
      b.setAttribute('aria-pressed', String(v === view))
    }
    if (document.activeElement !== this.seed) {
      this.seed.value = String(seed)
    }
    this.play.textContent = playing ? 'Pause' : 'Play'
    this.play.setAttribute('aria-pressed', String(playing))
    this.slider.value = String(rate)
    this.rate.textContent = rateText(yearsPerSecond(rate))
    this.pace.setAttribute('aria-pressed', String(follow))
    this.clock.setAttribute('aria-pressed', String(rate === DEFAULT_RATE && !follow))
  }
}
