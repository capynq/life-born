import { glyphSvg, SAVED_PIP } from './cardGlyphs'
import { formatCount } from './describe'
import { fineAgeText, formatYears, yearsOf } from './timeScale'
import type { KeyValueStorage } from './onboarding'
import { rateLabel, rateShort } from './rateLabel'
import { EraLatch, eraLabel, eraRank } from './eras'
import { lifeTipText } from './describeLife'
import { guideButton } from './guideButton'
import { YEARS_PER_GAME_SECOND } from '../systems/star'

export { EraLatch, eraLabel, eraRank }

export interface HudInfo {
  time: number
  /* The world clock in years with its fraction, while the clock runs slower than FINE_BELOW years a second: the age then reads in whole years (and months below a year a second). */
  fineYears?: number
  /* The rate the fine age reads its month by: the commanded rate, or the pick while paused (LB-130: a paused clock at 1 yr/s or more shows no month). */
  fineRate?: number
  epoch: string
  count: number
  dustCount: number
  dustCap: number
  starCount: number
  remnantCount: number
  planetCount: number
  moonCount?: number
  habitableCount: number
  lifeWorlds?: number
  lifeIce?: number
  lifeMinds?: number
  civCount?: number
  civTip?: string
  rogueCount?: number
  galaxyCount: number
  galaxyForming?: number
  speed: number
  effectiveSpeed: number
  lagging?: boolean
  fps: number
  stepMs: number
  darkMatter: boolean
  markedStars?: number
  scale?: number
  scaleNote?: string
  ended?: boolean
  lateRank?: number
  fateStage?: string
  focus?: string
}

export const STATS_KEY = 'lifeborn.stats'
const STATS_ON = 'on'
const STATS_OFF = 'off'
const UPDATE_INTERVAL_MS = 250
const SAVED_FLASH_MS = 2000
const SAVED_FADE_MS = 500
const DUST_FLASH_MS = 1500
const SCALE_INTERVAL_MS = 1000
export const SCALE_TIP = 'How much the universe has stretched since the Big Bang'

export function scaleReadout(scale: number, note?: string): string {
  if (note !== undefined) {
    return `Space ×${scale.toFixed(1)} · ${note}`
  }
  return `Space ×${scale.toFixed(1)}`
}

function element(className: string): HTMLDivElement {
  const node = document.createElement('div')
  node.className = className
  return node
}

export const ENDED_LINE = 'The universe has ended'

export function speedReadout(speed: number, effective: number, lagging: boolean, ended = false): string {
  if (ended) {
    return ENDED_LINE
  }
  if (speed === 0) {
    return 'Paused'
  }
  if (lagging) {
    return `${rateLabel(speed)} (running at ${rateShort(effective)})`
  }
  return rateLabel(speed)
}

export function highlightLine(markedStars: number): string {
  return markedStars === 0 ? 'Green rings · none yet' : `Green rings · ${formatCount(markedStars)} ${markedStars === 1 ? 'star' : 'stars'}`
}

export function civLine(count: number): string {
  return `Civilisations ${formatCount(count)}`
}

/* The tally's hover (design 5, HUD): starfaring, lights settled and ended. */
export function civTipText(starfaring: number, lights: number, ended: number): string {
  return `${formatCount(starfaring)} starfaring · ${formatCount(lights)} ${lights === 1 ? 'light' : 'lights'} settled · ${formatCount(ended)} ended`
}

export function remnantsLine(count: number): string {
  return `Dead stars ${formatCount(count)}`
}

export class Hud {
  private readonly clock: HTMLDivElement
  private readonly era: HTMLDivElement
  private readonly focus: HTMLDivElement
  private readonly bodies: HTMLDivElement
  private readonly dust: HTMLDivElement
  private readonly stars: HTMLDivElement
  private readonly remnants: HTMLDivElement
  private readonly planets: HTMLDivElement
  private readonly moons: HTMLDivElement
  private readonly rogues: HTMLDivElement
  private readonly galaxies: HTMLDivElement
  private readonly civs: HTMLDivElement
  private readonly galaxyText: HTMLSpanElement
  private readonly galaxyForming: HTMLSpanElement
  private galaxyKey = Number.NaN
  private readonly speed: HTMLDivElement
  readonly fateLine: HTMLDivElement
  private readonly perf: HTMLDivElement
  private readonly dark: HTMLDivElement
  private readonly marks: HTMLDivElement
  private readonly debugHead: HTMLDivElement
  private readonly debugLines: HTMLDivElement[]
  private readonly counts: HTMLDivElement
  private readonly store: KeyValueStorage
  private statsOn: boolean
  private lastWrite = Number.NEGATIVE_INFINITY
  private readonly saved: HTMLDivElement
  private readonly space: HTMLDivElement
  private spaceWritten = Number.NEGATIVE_INFINITY
  private dustFlashTimer: ReturnType<typeof setTimeout> | null = null
  private savedFlashTimer: ReturnType<typeof setTimeout> | null = null
  private savedFadeTimer: ReturnType<typeof setTimeout> | null = null
  private readonly eraLatch = new EraLatch()

  constructor(root: HTMLElement, store: KeyValueStorage, forced = false) {
    this.store = store
    this.statsOn = forced || store.get(STATS_KEY) === STATS_ON
    const panel = element('panel hud')
    this.clock = element('line hud-age')
    this.era = element('line hud-era')
    this.focus = element('line hud-focus')
    this.bodies = element('line')
    this.dust = element('line')
    this.stars = element('line')
    this.remnants = element('line')
    this.planets = element('line')
    this.moons = element('line')
    this.rogues = element('line')
    this.galaxies = element('line')
    this.galaxies.classList.add('is-link')
    this.galaxies.dataset.tip = 'Show galaxies (G)'
    this.galaxyText = document.createElement('span')
    this.galaxyForming = document.createElement('span')
    this.galaxyForming.className = 'hud-dim'
    this.galaxyForming.hidden = true
    this.galaxies.append(this.galaxyText, this.galaxyForming)
    this.civs = element('line hud-civs is-link')
    this.civs.hidden = true
    this.speed = element('line')
    this.fateLine = element('line fate-clock')
    this.perf = element('line')
    this.dark = element('line')
    this.marks = element('line hud-marks')
    this.marks.hidden = true
    this.debugHead = element('line')
    this.debugHead.textContent = 'Debug stats'
    this.saved = element('line saved')
    const pip = document.createElement('span')
    pip.className = 'saved-pip'
    pip.innerHTML = glyphSvg(SAVED_PIP)
    this.saved.append(pip, 'Autosaved')
    this.saved.hidden = true
    this.space = element('line')
    this.space.hidden = true
    this.space.dataset.tip = SCALE_TIP
    this.counts = element('hud-counts')
    this.debugLines = [this.debugHead, this.bodies, this.dust, this.remnants, this.moons, this.rogues, this.perf]
    this.counts.append(this.stars, this.planets, this.galaxies)
    this.counts.insertBefore(this.space, this.stars)
    panel.append(this.clock, this.era, this.focus, this.civs, this.speed, this.fateLine, this.counts, this.debugHead, this.bodies, this.dust, this.remnants, this.moons, this.rogues, this.perf, this.dark, this.marks, this.saved)
    panel.append(guideButton('hud', true))
    root.append(panel)
  }

  get galaxyLine(): HTMLElement {
    return this.galaxies
  }

  /* The civilisation count, always shown once a civ exists (LB-124). */
  get civLine(): HTMLElement {
    return this.civs
  }

  get scaleElement(): HTMLElement {
    return this.space
  }

  get stats(): boolean {
    return this.statsOn
  }

  setStats(on: boolean): void {
    this.statsOn = on
    this.store.set(STATS_KEY, on ? STATS_ON : STATS_OFF)
    this.lastWrite = Number.NEGATIVE_INFINITY
  }

  update(info: HudInfo): void {
    const now = performance.now()
    const galaxyKey = info.galaxyCount * 1000 + (info.galaxyForming ?? 0)
    if (now - this.lastWrite < UPDATE_INTERVAL_MS && galaxyKey === this.galaxyKey) {
      return
    }
    this.lastWrite = now
    this.galaxyKey = galaxyKey
    const started = info.epoch !== 'singularity'
    const debug = started && this.statsOn
    for (const node of this.debugLines) {
      node.hidden = !debug
    }
    this.clock.hidden = !started
    this.era.hidden = !started
    this.focus.hidden = !started
    this.stars.hidden = !started
    this.planets.hidden = !started
    this.galaxies.hidden = !started
    this.speed.hidden = !started || info.ended !== true
    this.clock.textContent = info.fineYears === undefined ? `Age ${formatYears(yearsOf(info.time))}` : fineAgeText(info.fineYears, (info.fineRate ?? info.speed) * YEARS_PER_GAME_SECOND)
    this.clock.dataset.ageSeconds = String(info.time)
    if (started) {
      this.eraLatch.observe(info)
      this.era.textContent = info.fateStage === undefined ? this.eraLatch.name(info.lateRank ?? 0) : `Era · ${info.fateStage}`
    } else {
      this.eraLatch.reset()
    }
    this.focus.textContent = info.focus ?? ''
    this.bodies.textContent = `Bodies ${formatCount(info.count)}`
    this.dust.textContent = `Gas clouds ${formatCount(info.dustCount)} / ${formatCount(info.dustCap)}`
    this.stars.textContent = `Stars ${formatCount(info.starCount)}`
    this.remnants.textContent = remnantsLine(info.remnantCount)
    this.planets.textContent =
      info.planetCount > 0
        ? `Planets ${formatCount(info.planetCount)} · ${formatCount(info.habitableCount)} habitable`
        : `Planets ${formatCount(info.planetCount)}`
    const lifeTip = lifeTipText(info.lifeWorlds ?? 0, info.lifeIce ?? 0, info.lifeMinds ?? 0)
    if (lifeTip === '') {
      delete this.planets.dataset.tip
    } else {
      this.planets.dataset.tip = lifeTip
    }
    this.moons.textContent = `Moons ${formatCount(info.moonCount ?? 0)}`
    const rogueCount = info.rogueCount ?? 0
    this.rogues.hidden = !debug || rogueCount === 0
    this.rogues.textContent = `Rogues ${rogueCount}`
    this.galaxyText.textContent = `Galaxies ${formatCount(info.galaxyCount)}`
    const forming = info.galaxyForming ?? 0
    this.galaxyForming.hidden = forming === 0
    this.galaxyForming.textContent = forming === 0 ? '' : ` (+${formatCount(forming)} forming)`
    const civCount = info.civCount ?? 0
    this.civs.hidden = !started || civCount === 0
    this.civs.textContent = civCount === 0 ? '' : civLine(civCount)
    if (info.civTip === undefined || civCount === 0) {
      delete this.civs.dataset.tip
    } else {
      this.civs.dataset.tip = `${info.civTip} · click or J for the next one`
    }
    this.speed.textContent = speedReadout(info.speed, info.effectiveSpeed, info.lagging === true, info.ended === true)
    this.space.hidden = !started || info.scale === undefined
    if (info.scale !== undefined && now - this.spaceWritten >= SCALE_INTERVAL_MS) {
      this.spaceWritten = now
      this.space.textContent = scaleReadout(info.scale, info.scaleNote)
    }
    this.perf.textContent = `FPS ${Math.round(info.fps)} · frame time ${info.stepMs.toFixed(2)} ms`
    this.dark.hidden = !started || !info.darkMatter
    this.dark.textContent = info.darkMatter ? 'Dark matter view' : ''
    this.marks.hidden = !started || info.markedStars === undefined
    this.marks.textContent = info.markedStars === undefined ? '' : highlightLine(info.markedStars)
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

  flashSaved(): void {
    this.saved.hidden = false
    this.saved.classList.remove('is-fading')
    if (this.savedFlashTimer !== null) {
      clearTimeout(this.savedFlashTimer)
    }
    if (this.savedFadeTimer !== null) {
      clearTimeout(this.savedFadeTimer)
    }
    this.savedFlashTimer = setTimeout(() => {
      this.saved.classList.add('is-fading')
      this.savedFlashTimer = null
      this.savedFadeTimer = setTimeout(() => {
        this.saved.hidden = true
        this.saved.classList.remove('is-fading')
        this.savedFadeTimer = null
      }, SAVED_FADE_MS)
    }, SAVED_FLASH_MS)
  }
}
