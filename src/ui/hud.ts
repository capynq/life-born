export interface HudInfo {
  time: number
  epoch: string
  count: number
  dustCount: number
  dustCap: number
  starCount: number
  remnantCount: number
  planetCount: number
  moonCount?: number
  habitableCount: number
  rogueCount?: number
  galaxyCount: number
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

const EFF_INTEGER_FROM = 10

export function formatEffective(effective: number): string {
  const oneDecimal = effective.toFixed(1)
  if (Number(oneDecimal) >= EFF_INTEGER_FROM) {
    return String(Math.round(effective))
  }
  return oneDecimal
}

export function remnantsLine(count: number): string {
  return `REMNANTS ${count}`
}

export class Hud {
  private readonly clock: HTMLDivElement
  private readonly bodies: HTMLDivElement
  private readonly dust: HTMLDivElement
  private readonly stars: HTMLDivElement
  private readonly remnants: HTMLDivElement
  private readonly planets: HTMLDivElement
  private readonly moons: HTMLDivElement
  private readonly rogues: HTMLDivElement
  private readonly galaxies: HTMLDivElement
  private readonly speed: HTMLDivElement
  private readonly perf: HTMLDivElement
  private readonly dark: HTMLDivElement
  private lastWrite = Number.NEGATIVE_INFINITY
  private dustFlashTimer: ReturnType<typeof setTimeout> | null = null

  constructor(root: HTMLElement) {
    const panel = element('panel hud')
    const title = element('title')
    title.textContent = 'LIFE-BORN'
    this.clock = element('line')
    this.bodies = element('line')
    this.dust = element('line')
    this.stars = element('line')
    this.remnants = element('line')
    this.planets = element('line')
    this.moons = element('line')
    this.rogues = element('line')
    this.rogues.hidden = true
    this.galaxies = element('line')
    this.speed = element('line')
    this.perf = element('line')
    this.dark = element('line')
    this.dark.hidden = true
    panel.append(
      title,
      this.clock,
      this.bodies,
      this.dust,
      this.stars,
      this.remnants,
      this.planets,
      this.moons,
      this.rogues,
      this.galaxies,
      this.speed,
      this.perf,
      this.dark,
    )
    root.append(panel)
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
    this.remnants.textContent = remnantsLine(info.remnantCount)
    this.planets.textContent = `PLANETS ${info.planetCount} · ${info.habitableCount} HABITABLE`
    this.moons.textContent = `MOONS ${info.moonCount ?? 0}`
    const rogueCount = info.rogueCount ?? 0
    this.rogues.hidden = rogueCount === 0
    this.rogues.textContent = `ROGUES ${rogueCount}`
    this.galaxies.textContent = `GALAXIES ${info.galaxyCount}`
    this.speed.textContent =
      info.speed === 0
        ? 'PAUSED'
        : `SPEED ${formatSpeed(info.speed)}x · EFF ${formatEffective(info.effectiveSpeed)}x`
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
}
