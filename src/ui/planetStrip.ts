import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { drawGlobe, lockedRotation, type GlobeOptions } from '../render/globe'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { LOOK } from '../render/planetGeometry'
import { Presenter } from '../render/present'
import { lockFor } from '../render/surfaceSlot'
import { axialTiltRad, dayLength, generateClimate, generateSurface, planetSeed } from '../surface'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import type { SlotCondition } from '../systems/lost'
import type { PlanetClass, PlanetSpec, PlanetState } from '../systems/types'
import { isHabitable } from '../systems/habitability'
import { moonNumeral } from '../systems/generate'
import { planetClassLabel, planetLetter } from './describe'
import { element, setText } from './dom'
import { iconSvg } from './icons'
import { FORMING_PHRASE, LOSS_PHRASE } from './messages'
import { BodyTooltip, type TipLayer } from './tooltip'

export const STRIP_MAX_SLOTS = 8
export const STRIP_COLS = 4
export const SLOT_ART_SIZE = 14
export const SLOT_CSS_SIZE = SLOT_ART_SIZE * ART_SCALE

const SLOT_CENTER = SLOT_ART_SIZE / 2
const SLOT_RADIUS = SLOT_CENTER - 0.5
const SLOT_RADIUS_SQ = SLOT_RADIUS * SLOT_RADIUS
const SLOT_RIM_SQ = (SLOT_RADIUS - 1) * (SLOT_RADIUS - 1)
const LIT_TERMINATOR = -0.2
const CROSS_REACH = 2
const CLIMATE_BUCKET_K = 5
const NO_SEED = -1
const NO_CURRENT = -1
const DASH_COUNT = 12

export type SlotStatus = 'present' | 'forming' | 'lost' | 'engulfed' | 'stripped' | 'supernova' | 'blackHole'
export type GhostStatus = 'stripped' | 'engulfed'
export type HabitableMark = 'none' | 'zone' | 'habitable'

export interface SlotStyle {
  filled: boolean
  cross: boolean
  note: string
}

export interface StripSystem {
  key: number
  starSeed: number
  look?: PlanetLook
  planets: readonly PlanetSpec[]
  states: readonly PlanetState[]
  statuses?: readonly SlotStatus[]
  notes?: readonly string[]
  history?: string
  current?: number
  moons?: boolean
  tips?: readonly string[]
  saved?: readonly boolean[]
}

const SLOT_STYLE: Record<SlotStatus, SlotStyle> = {
  present: { filled: true, cross: false, note: '' },
  forming: { filled: false, cross: false, note: FORMING_PHRASE },
  lost: { filled: false, cross: true, note: LOSS_PHRASE.lost },
  engulfed: { filled: false, cross: true, note: LOSS_PHRASE.engulfed },
  stripped: { filled: false, cross: false, note: 'stripped (now a rogue)' },
  supernova: { filled: false, cross: true, note: LOSS_PHRASE.supernova },
  blackHole: { filled: false, cross: true, note: LOSS_PHRASE.blackHole },
}

export function slotStyleFor(status: SlotStatus): SlotStyle {
  return SLOT_STYLE[status]
}

export function lostSlotStatus(lost: SlotCondition | null, cause: string | undefined, rogue: boolean): SlotStatus {
  if (lost === null) {
    return 'present'
  }
  if (lost === 'forming') {
    return 'forming'
  }
  if (lost === 'engulfed') {
    return 'engulfed'
  }
  if (rogue) {
    return 'stripped'
  }
  if (cause === 'supernova') {
    return 'supernova'
  }
  if (cause === 'swallowed') {
    return 'blackHole'
  }
  return 'lost'
}

function dashOn(dx: number, dy: number): boolean {
  return Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * DASH_COUNT) % 2 === 0
}

export function slotCount(planets: number): number {
  return Math.max(0, Math.min(planets, STRIP_MAX_SLOTS))
}

export function slotPlacement(index: number, cols = STRIP_COLS): { row: number; col: number } {
  return { row: Math.floor(index / cols), col: index % cols }
}

export function habitableMark(state: Pick<PlanetState, 'inHabitableZone' | 'cls'>, status: SlotStatus = 'present'): HabitableMark {
  if (!state.inHabitableZone || status !== 'present') {
    return 'none'
  }
  return isHabitable(state) ? 'habitable' : 'zone'
}

export function slotTooltip(name: string, state: Pick<PlanetState, 'cls' | 'tempK'>, status: SlotStatus = 'present'): string {
  const note = SLOT_STYLE[status].note
  const base = `${name} · ${planetClassLabel(state.cls, state.tempK)} · ${Math.round(state.tempK)} K`
  return note === '' ? base : `${base} · ${note}`
}

export function isPickable(status: SlotStatus): boolean {
  return status === 'present'
}

export function ghostTooltip(name: string, status: GhostStatus): string {
  const letter = name.slice(name.lastIndexOf(' ') + 1)
  return `${letter} · ${SLOT_STYLE[status].note}`
}

export function isGhostStatus(status: SlotStatus): status is GhostStatus {
  return status === 'stripped' || status === 'engulfed'
}

export class UpgradeSchedule {
  private readonly pending: boolean[] = new Array<boolean>(STRIP_MAX_SLOTS).fill(false)

  get remaining(): number {
    let total = 0
    for (const flag of this.pending) {
      if (flag) {
        total++
      }
    }
    return total
  }

  mark(index: number): void {
    if (index >= 0 && index < STRIP_MAX_SLOTS) {
      this.pending[index] = true
    }
  }

  markAll(count: number): void {
    for (let i = 0; i < slotCount(count); i++) {
      this.pending[i] = true
    }
  }

  clear(): void {
    this.pending.fill(false)
  }

  step(upgrade: (index: number) => void): boolean {
    for (let i = 0; i < STRIP_MAX_SLOTS; i++) {
      if (this.pending[i]) {
        this.pending[i] = false
        upgrade(i)
        break
      }
    }
    return this.remaining > 0
  }
}

interface Slot {
  button: HTMLButtonElement
  cap: HTMLSpanElement
  canvas: HTMLCanvasElement
  presenter: Presenter
  fb: Framebuffer
  seed: number
  cls: PlanetClass | null
  wet: boolean
  bucket: number
  status: SlotStatus
  mark: HabitableMark | ''
}

export const STRIP_LEGEND = '× lost · hollow = rogue'
export const FORMING_LEGEND = 'dashed = forming'

export type SlotPaint = 'none' | 'globe' | 'disc'

export function refreshPaint(same: boolean, sameBody: boolean, status: SlotStatus): SlotPaint {
  if (!isPickable(status)) {
    return same ? 'none' : 'disc'
  }
  return sameBody ? 'globe' : 'disc'
}

export function legendFor(statuses: readonly SlotStatus[]): string {
  const forming = statuses.some((status) => status === 'forming')
  const lost = statuses.some((status) => status !== 'present' && status !== 'forming')
  return [lost ? STRIP_LEGEND : '', forming ? FORMING_LEGEND : ''].filter((part) => part !== '').join(' · ')
}

/* A strip slot's place in the strip is not the planet's place in its system: slots that never formed are left out of the strip, so the click selects by the planet's own index. */
export function planetIndexOfSlot(planets: readonly PlanetSpec[], slot: number): number {
  return planets[slot].index
}

export class PlanetStrip {
  readonly node: HTMLDivElement
  private readonly legend: HTMLDivElement
  private readonly history: HTMLDivElement
  private readonly onSelect: (index: number) => void
  private readonly onSelectMoon: (index: number) => void
  private readonly tooltip: BodyTooltip
  private readonly slots: Slot[] = []
  private readonly statuses: SlotStatus[] = new Array<SlotStatus>(STRIP_MAX_SLOTS).fill('present')
  private readonly schedule = new UpgradeSchedule()
  private readonly bloom = new Bloom(1)
  private readonly opts: GlobeOptions = { rotation: 0, lightDir: { x: -1, y: 0 }, clouds: true, gameTime: 0, season: 0 }
  private planets: readonly PlanetSpec[] = []
  private look: PlanetLook = NEUTRAL_LOOK
  private states: readonly PlanetState[] = []
  private notes: readonly string[] = []
  private tips: readonly string[] = []
  private saved: readonly boolean[] = []
  private moons = false
  private key = Number.NaN
  private starSeed = 0
  private count = 0
  private queued = false

  constructor(tips: TipLayer, onSelect: (index: number) => void, onSelectMoon: (index: number) => void = onSelect) {
    this.onSelect = onSelect
    this.onSelectMoon = onSelectMoon
    this.node = element('div', 'strip')
    this.node.hidden = true
    this.legend = element('div', 'strip-legend')
    this.history = element('div', 'strip-history')
    this.history.hidden = true
    this.tooltip = new BodyTooltip(tips)
  }

  private syncLegend(): void {
    this.node.append(this.legend)
    const text = legendFor(this.statuses.slice(0, this.count))
    setText(this.legend, text)
    this.legend.hidden = text === ''
    this.node.append(this.history)
  }

  setSystem(system: StripSystem): void {
    const count = slotCount(system.planets.length)
    if (count === 0) {
      this.hide()
      return
    }
    if (system.key !== this.key || system.starSeed !== this.starSeed) {
      this.key = system.key
      this.starSeed = system.starSeed
      this.schedule.clear()
      for (const slot of this.slots) {
        slot.seed = NO_SEED
      }
    }
    this.planets = system.planets
    this.look = system.look ?? NEUTRAL_LOOK
    this.states = system.states
    this.notes = system.notes ?? []
    this.tips = system.tips ?? []
    this.saved = system.saved ?? []
    this.moons = system.moons === true
    setText(this.history, system.history ?? '')
    this.history.hidden = system.history === undefined
    for (let k = 0; k < STRIP_MAX_SLOTS; k++) {
      this.statuses[k] = system.statuses?.[k] ?? 'present'
    }
    this.count = count
    const current = system.current ?? NO_CURRENT
    while (this.slots.length < count) {
      this.slots.push(this.createSlot(this.slots.length))
    }
    this.slots.forEach((slot, i) => {
      slot.button.hidden = i >= count
      slot.button.classList.toggle('is-current', i === current)
      if (i < count) {
        this.refresh(i)
      }
    })
    this.node.hidden = false
    this.syncLegend()
    this.kick()
  }

  setStatus(index: number, status: SlotStatus): void {
    if (index < 0 || index >= STRIP_MAX_SLOTS) {
      return
    }
    this.statuses[index] = status
    if (index < this.count) {
      this.refresh(index)
      this.syncLegend()
      this.kick()
    }
  }

  hide(): void {
    this.node.hidden = true
    this.tooltip.hide()
  }

  private createSlot(index: number): Slot {
    const button = element('button', 'strip-slot')
    button.type = 'button'
    const canvas = document.createElement('canvas')
    canvas.className = 'strip-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    const cap = element('span', 'strip-cap')
    const pip = element('span', 'strip-pip')
    pip.innerHTML = iconSvg('star')
    button.append(canvas, cap, pip)
    const presenter = new Presenter(canvas)
    presenter.resize(SLOT_CSS_SIZE, SLOT_CSS_SIZE)
    const slot: Slot = {
      button,
      cap,
      canvas,
      presenter,
      fb: new Framebuffer(SLOT_ART_SIZE, SLOT_ART_SIZE),
      seed: NO_SEED,
      cls: null,
      wet: false,
      bucket: 0,
      status: 'present',
      mark: '',
    }
    const { row, col } = slotPlacement(index)
    button.style.gridRow = String(row + 1)
    button.style.gridColumn = String(col + 1)
    button.addEventListener('click', () => {
      this.tooltip.hide()
      if (isPickable(this.statuses[index])) {
        const slotIndex = planetIndexOfSlot(this.planets, index)
        if (this.moons) {
          this.onSelectMoon(slotIndex)
        } else {
          this.onSelect(slotIndex)
        }
      }
    })
    const showTip = (event: PointerEvent): void => {
      this.tooltip.show(this.tipText(index), event.clientX, event.clientY)
    }
    button.addEventListener('pointerenter', showTip)
    button.addEventListener('pointermove', showTip)
    button.addEventListener('pointerleave', () => {
      this.tooltip.hide()
    })
    this.node.append(button)
    return slot
  }

  private tipText(index: number): string {
    const status = this.statuses[index]
    const kept = this.saved[index] === true ? ' · saved' : ''
    if (this.tips[index] !== undefined) {
      return `${this.tips[index]}${kept}`
    }
    if (isGhostStatus(status)) {
      return ghostTooltip(this.planets[index].name, status)
    }
    if (status === 'forming') {
      return `${this.planets[index].name} · ${this.notes[index] ?? FORMING_PHRASE}`
    }
    const impact = this.notes[index] === undefined || this.notes[index] === '' ? '' : ` · ${this.notes[index]}`
    return `${slotTooltip(this.planets[index].name, this.states[index], status)}${impact}${kept}`
  }

  private refresh(index: number): void {
    const slot = this.slots[index]
    const planet = this.planets[index]
    const state = this.states[index]
    const status = this.statuses[index]
    const seed = planetSeed(this.starSeed, planet.index)
    const bucket = Math.round(state.tempK / CLIMATE_BUCKET_K)
    const letter = this.moons ? moonNumeral(planet.index) : planetLetter(planet.index)
    if (slot.cap.textContent !== letter) {
      setText(slot.cap, letter)
      slot.button.setAttribute('aria-label', `${this.moons ? 'Moon' : 'Planet'} ${letter}`)
    }
    slot.button.dataset.saved = this.saved[index] === true ? '1' : '0'
    const mark = habitableMark(state, status)
    if (slot.mark !== mark) {
      slot.mark = mark
      slot.button.dataset.mark = mark
    }
    const same = seed === slot.seed && state.cls === slot.cls && planet.wet === slot.wet && status === slot.status
    if (same && bucket === slot.bucket) {
      return
    }
    const paint = refreshPaint(same, seed === slot.seed, status)
    slot.bucket = bucket
    if (paint === 'none') {
      return
    }
    if (!same) {
      slot.seed = seed
      slot.cls = state.cls
      slot.wet = planet.wet
      slot.status = status
      slot.button.classList.toggle('is-lost', !isPickable(status))
      slot.button.classList.toggle('is-forming', status === 'forming')
      slot.button.setAttribute('aria-disabled', String(!isPickable(status)))
    }
    if (paint === 'disc') {
      this.drawDisc(slot, state.cls, status)
    }
    this.schedule.mark(index)
  }

  private drawDisc(slot: Slot, cls: PlanetClass, status: SlotStatus): void {
    const fb = slot.fb
    fb.clear(C.void)
    if (slotStyleFor(status).filled) {
      const look = LOOK[cls]
      for (let y = 0; y < SLOT_ART_SIZE; y++) {
        for (let x = 0; x < SLOT_ART_SIZE; x++) {
          const dx = x + 0.5 - SLOT_CENTER
          const dy = y + 0.5 - SLOT_CENTER
          if (dx * dx + dy * dy > SLOT_RADIUS_SQ) {
            continue
          }
          fb.set(x, y, -dx / SLOT_RADIUS > LIT_TERMINATOR ? look.lit : look.shade)
        }
      }
    } else {
      const style = slotStyleFor(status)
      for (let y = 0; y < SLOT_ART_SIZE; y++) {
        for (let x = 0; x < SLOT_ART_SIZE; x++) {
          const dx = x + 0.5 - SLOT_CENTER
          const dy = y + 0.5 - SLOT_CENTER
          const d2 = dx * dx + dy * dy
          if (d2 <= SLOT_RADIUS_SQ && d2 >= SLOT_RIM_SQ && (status !== 'forming' || dashOn(dx, dy))) {
            fb.set(x, y, C.slate)
          }
        }
      }
      if (style.cross) {
        const c = Math.floor(SLOT_CENTER)
        for (let k = -CROSS_REACH; k <= CROSS_REACH; k++) {
          fb.set(c + k, c + k, C.rust)
          fb.set(c + k, c - k, C.rust)
        }
      }
    }
    slot.presenter.present(fb, this.bloom)
  }

  private readonly upgradeSlot = (index: number): void => {
    const slot = this.slots[index]
    if (slot === undefined || index >= this.count || slot.status !== 'present' || slot.cls === null) {
      return
    }
    const planet = this.planets[index]
    const tilt = axialTiltRad(slot.seed)
    const surface = generateSurface(planet, slot.cls, slot.seed)
    const climate = generateClimate(surface, planet, slot.bucket * CLIMATE_BUCKET_K, 0, tilt, this.look)
    this.opts.axialTilt = tilt
    const lock = lockFor(planet, this.look)
    this.opts.rotation = lock === 'locked' ? lockedRotation(this.opts.lightDir) : 0
    this.opts.dayLength = dayLength(planet, slot.seed, lock)
    slot.fb.clear(C.void)
    drawGlobe(slot.fb, slot.fb.emissive, SLOT_CENTER, SLOT_CENTER, SLOT_RADIUS, surface, this.opts, climate)
    slot.presenter.present(slot.fb, this.bloom)
  }

  private readonly tick = (): void => {
    this.queued = false
    if (this.schedule.step(this.upgradeSlot)) {
      this.kick()
    }
  }

  private kick(): void {
    if (this.queued || this.schedule.remaining === 0) {
      return
    }
    this.queued = true
    requestAnimationFrame(this.tick)
  }
}
