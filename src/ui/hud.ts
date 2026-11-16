export interface HudInfo {
  time: number
  epoch: string
  count: number
  dustCount: number
  dustCap: number
  starCount: number
  speed: number
  effectiveSpeed: number
  fps: number
  stepMs: number
  darkMatter: boolean
}

const UPDATE_INTERVAL_MS = 250
const DUST_FLASH_MS = 1500

function element(className: string): HTMLDivElement {
  const node = document.createElement('div')
  node.className = className
  return node
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const secs = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatSpeed(speed: number): string {
  return String(Math.round(speed * 100) / 100)
}

export class Hud {
  private readonly clock: HTMLDivElement
  private readonly bodies: HTMLDivElement
  private readonly dust: HTMLDivElement
  private readonly stars: HTMLDivElement
  private readonly speed: HTMLDivElement
  private readonly perf: HTMLDivElement
  private readonly dark: HTMLDivElement
  private readonly hint: HTMLDivElement
  private lastWrite = Number.NEGATIVE_INFINITY
  private hintText: string | null = null
  private dustFlashTimer: ReturnType<typeof setTimeout> | null = null

  constructor(root: HTMLElement) {
    const panel = element('panel')
    const title = element('title')
    title.textContent = 'LIFE-BORN'
    this.clock = element('line')
    this.bodies = element('line')
    this.dust = element('line')
    this.stars = element('line')
    this.speed = element('line')
    this.perf = element('line')
    this.dark = element('line')
    this.dark.hidden = true
    panel.append(title, this.clock, this.bodies, this.dust, this.stars, this.speed, this.perf, this.dark)

    this.hint = element('hint')
    this.hint.hidden = true
    root.append(panel, this.hint)
  }

  update(info: HudInfo): void {
    const now = performance.now()
    if (now - this.lastWrite < UPDATE_INTERVAL_MS) {
      return
    }
    this.lastWrite = now
    this.clock.textContent = `T ${formatClock(info.time)}`
    this.bodies.textContent = `BODIES ${info.count}`
    this.dust.textContent = `DUST ${info.dustCount} / ${info.dustCap}`
    this.stars.textContent = `STARS ${info.starCount}`
    this.speed.textContent =
      info.speed === 0
        ? 'PAUSED'
        : `SPEED ${formatSpeed(info.speed)}x · EFF ${info.effectiveSpeed.toFixed(1)}x`
    this.perf.textContent = `FPS ${Math.round(info.fps)} · STEP ${info.stepMs.toFixed(2)}ms`
    this.dark.hidden = !info.darkMatter
    this.dark.textContent = info.darkMatter ? 'DM ON' : ''
  }

  flashDust(): void {
    this.dust.classList.add('flash')
    if (this.dustFlashTimer !== null) {
      clearTimeout(this.dustFlashTimer)
    }
    this.dustFlashTimer = setTimeout(() => {
      this.dust.classList.remove('flash')
      this.dustFlashTimer = null
    }, DUST_FLASH_MS)
  }

  setHint(text: string | null): void {
    if (text === this.hintText) {
      return
    }
    this.hintText = text
    if (text === null) {
      this.hint.hidden = true
      this.hint.textContent = ''
      return
    }
    this.hint.textContent = text
    this.hint.hidden = false
  }
}
