import { composeRGBA } from '../render/compose'
import type { Bloom } from '../render/bloom'
import type { CloudLayer } from '../render/cloudLayer'
import type { Framebuffer } from '../render/framebuffer'
import { encodePNG } from '../render/png'
import { ageAt, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'

export type PhotoScale = 1 | 2 | 4

export interface PhotoSubject {
  name: string | null
  time: number
  clock: CosmicClock
}

export interface PhotoDeps {
  isUiHidden(): boolean
  setUiHidden(hidden: boolean): void
  isPaused(): boolean
  setPaused(paused: boolean): void
  subject(): PhotoSubject
  size(): { width: number; height: number }
  compose(scale: PhotoScale): Uint8Array
  drawCaption?(rgba: Uint8Array, width: number, height: number, caption: string): void
  download(png: Uint8Array, filename: string): void
}

export interface PhotoOptions {
  pauseOnEnter?: boolean
}

const UNIT_CASE: Readonly<Record<string, string>> = { GYR: 'Gyr', MYR: 'Myr', KYR: 'kyr', YR: 'yr' }
const SINCE_BANG = ' after the Big Bang'

export function captionFor(name: string | null, time: number, clock: CosmicClock): string {
  const short = formatYearsShort(yearsOf(ageAt(time, clock)))
  const cut = short.lastIndexOf(' ')
  const unit = short.slice(cut + 1)
  const when = `${short.slice(0, cut)} ${UNIT_CASE[unit] ?? unit}${SINCE_BANG}`
  return name !== null && name.trim() !== '' ? `${name} · ${when}` : when
}

export function composeFrom(fb: Framebuffer, bloom: Bloom | null, clouds: CloudLayer | null): Pick<PhotoDeps, 'size' | 'compose'> {
  return {
    size: () => ({ width: fb.width, height: fb.height }),
    compose: (scale) => composeRGBA(fb, bloom, scale, clouds),
  }
}

export class PhotoMode {
  private readonly deps: PhotoDeps
  private readonly pauseOnEnter: boolean
  private active = false
  private uiWasHidden = false
  private pausedHere = false

  constructor(deps: PhotoDeps, options: PhotoOptions = {}) {
    this.deps = deps
    this.pauseOnEnter = options.pauseOnEnter ?? false
  }

  get isActive(): boolean {
    return this.active
  }

  enter(): void {
    if (this.active) {
      return
    }
    this.active = true
    this.uiWasHidden = this.deps.isUiHidden()
    this.deps.setUiHidden(true)
    this.pausedHere = this.pauseOnEnter && !this.deps.isPaused()
    if (this.pausedHere) {
      this.deps.setPaused(true)
    }
  }

  exit(): void {
    if (!this.active) {
      return
    }
    this.active = false
    this.deps.setUiHidden(this.uiWasHidden)
    if (this.pausedHere && this.deps.isPaused()) {
      this.deps.setPaused(false)
    }
    this.pausedHere = false
  }

  handleKey(key: string): boolean {
    if (!this.active || key !== 'Escape') {
      return false
    }
    this.exit()
    return true
  }

  shoot(scale: PhotoScale): Uint8Array {
    const { width, height } = this.deps.size()
    const outW = width * scale
    const outH = height * scale
    const rgba = this.deps.compose(scale)
    const subject = this.deps.subject()
    this.deps.drawCaption?.(rgba, outW, outH, captionFor(subject.name, subject.time, subject.clock))
    const png = encodePNG(outW, outH, rgba)
    this.deps.download(png, `life-born-${scale}x.png`)
    return png
  }
}
