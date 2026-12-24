import { Bloom } from '../render/bloom'
import { drawGlobe, lockedRotation, type GlobeOptions } from '../render/globe'
import { colonyMark, type ColonyLook } from '../render/colonies/colonyRule'
import { ColonyView } from '../render/colonies/colonyView'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { LOOK } from '../render/planetGeometry'
import { Presenter } from '../render/present'
import { cloudClock } from '../render/relief/cloudClock'
import { lockFor } from '../render/surfaceSlot'
import { MorphSurface } from '../render/morphSlot'
import type { WorldMap } from '../render/worldMap'
import { axialTiltRad, planetSeed } from '../surface'
import { civKeyOf, CIV_KEYS, type CivLook } from '../surface/civLook'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import type { PlanetClass, PlanetSpec, PlanetState } from '../systems/types'
import { planetLetter } from './describe'
import { element, setText } from './dom'
import { artCanvas, SMALL_ART } from './artUnit'
import { glyphSvg, LOST_CROSS, ROGUE_RING, SAVED_PIP } from './cardGlyphs'
import { FORMING_PHRASE } from './messages'
import { BodyTooltip, type TipLayer } from './tooltip'
import { lifeTintOf } from './describeLife'
import { lifeCodeOf } from '../surface/lifeGate'
import { isCloudClass } from '../surface/morphPlan'
import type { HabitableMark } from './stripSlots'
import { STRIP_MAX_SLOTS, slotStyleFor, slotCount, habitableMark, slotTooltip, isPickable, ghostTooltip, isGhostStatus, UpgradeSchedule, refreshPaint, planetIndexOfSlot, type SlotStatus } from './stripSlots'
export { STRIP_MAX_SLOTS, slotStyleFor, lostSlotStatus, slotCount, habitableMark, slotTooltip, isPickable, ghostTooltip, isGhostStatus, UpgradeSchedule, refreshPaint, planetIndexOfSlot } from './stripSlots'
export type { SlotStatus, GhostStatus, HabitableMark, SlotStyle, SlotPaint } from './stripSlots'

/* A slot's globe in art pixels, shown at the card's unit (LB-127). */
export const SLOT_ART_SIZE = SMALL_ART

const SLOT_CENTER = SLOT_ART_SIZE / 2
const SLOT_RADIUS = SLOT_CENTER - 0.5
const SLOT_RADIUS_SQ = SLOT_RADIUS * SLOT_RADIUS
const SLOT_RIM_SQ = (SLOT_RADIUS - 1) * (SLOT_RADIUS - 1)
const LIT_TERMINATOR = -0.2
const CLIMATE_BUCKET_K = 5
const NO_SEED = -1
const NO_CURRENT = -1
const DASH_COUNT = 16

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
  tips?: readonly string[]
  saved?: readonly boolean[]
  life?: readonly number[]
  civ?: readonly (CivLook | undefined)[]
  colony?: readonly (ColonyLook | null)[]
  lifeWords?: readonly string[]
}

function dashOn(dx: number, dy: number): boolean {
  return Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * DASH_COUNT) % 2 === 0
}

interface Slot {
  button: HTMLButtonElement
  letter: string
  gone: HTMLSpanElement
  canvas: HTMLCanvasElement
  presenter: Presenter
  fb: Framebuffer
  seed: number
  cls: PlanetClass | null
  wet: boolean
  bucket: number
  status: SlotStatus
  mark: HabitableMark | ''
  gate: number
  /* The state of a home world's towns it was drawn with, in steps. */
  home: string
  /* And of a colony on it. */
  settled: string
  colony: ColonyView
  view: MorphSurface
  stamp: number
}

/* The worlds of a system in the card's row of pictures (LB-135): a small globe each, a green line under one in the habitable zone, a saved mark; a lost world is a small cross and one that left its star a small ring, each with its tip. The one shown is framed. */
export class PlanetStrip {
  readonly node: HTMLDivElement
  readonly history: HTMLDivElement
  private readonly onSelect: (index: number) => void
  private readonly tooltip: BodyTooltip
  /* The map of a planet of a host star, where it is the home world the page watches: its real towns light its globe. */
  homeOf: (starId: number, planetIndex: number) => { map: WorldMap } | undefined = () => undefined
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
  private lives: readonly number[] = []
  private civs: readonly (CivLook | undefined)[] = []
  private colonies: readonly (ColonyLook | null)[] = []
  private lifeWords: readonly string[] = []
  private current = NO_CURRENT
  private key = Number.NaN
  private starSeed = 0
  private count = 0
  private queued = false

  constructor(tips: TipLayer, onSelect: (index: number) => void) {
    this.onSelect = onSelect
    this.node = element('div', 'strip')
    this.node.hidden = true
    this.history = element('div', 'strip-history')
    this.history.hidden = true
    this.tooltip = new BodyTooltip(tips)
  }

  /* How many worlds it shows now. */
  get size(): number {
    return this.node.hidden ? 0 : this.count
  }

  /* The picture of the planet with this index, or null. */
  slotOf(planetIndex: number): HTMLButtonElement | null {
    const at = this.planets.findIndex((p) => p.index === planetIndex)
    return this.node.hidden || at < 0 || at >= this.count ? null : this.slots[at].button
  }

  /* The first world somebody is seen to live on, or null: a colony below a deck of cloud shows nothing. */
  peopledSlot(): HTMLButtonElement | null {
    const at = this.planets.findIndex((_, k) => this.civs[k] !== undefined || (this.colonies[k]?.ruined === false && !isCloudClass(this.states[k].cls)))
    return this.node.hidden || at < 0 || at >= this.count ? null : this.slots[at].button
  }

  /* The place shown is one of these worlds and its picture is framed, unless the people's side of the card is open. */
  mark(shown: boolean, framed: boolean): void {
    this.slots.forEach((slot, i) => {
      const here = shown && i === this.current
      slot.button.classList.toggle('is-current', here && framed)
      if (here) {
        slot.button.setAttribute('aria-current', 'true')
      } else {
        slot.button.removeAttribute('aria-current')
      }
    })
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
    this.lives = system.life ?? []
    this.civs = system.civ ?? []
    this.colonies = system.colony ?? []
    this.lifeWords = system.lifeWords ?? []
    setText(this.history, system.history ?? '')
    this.history.hidden = system.history === undefined
    for (let k = 0; k < STRIP_MAX_SLOTS; k++) {
      this.statuses[k] = system.statuses?.[k] ?? 'present'
    }
    this.count = count
    this.current = system.current ?? NO_CURRENT
    while (this.slots.length < count) {
      this.slots.push(this.createSlot(this.slots.length))
    }
    this.slots.forEach((slot, i) => {
      slot.button.hidden = i >= count
      if (i < count) {
        this.refresh(i)
      }
    })
    this.node.hidden = false
    this.kick()
  }

  setStatus(index: number, status: SlotStatus): void {
    if (index < 0 || index >= STRIP_MAX_SLOTS) {
      return
    }
    this.statuses[index] = status
    if (index < this.count) {
      this.refresh(index)
      this.kick()
    }
  }

  hide(): void {
    this.node.hidden = true
    this.history.hidden = true
    setText(this.history, '')
    this.tooltip.hide()
  }

  private createSlot(index: number): Slot {
    const button = element('button', 'strip-slot')
    button.type = 'button'
    const canvas = document.createElement('canvas')
    canvas.className = 'strip-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    const gone = element('span', 'strip-gone')
    gone.setAttribute('aria-hidden', 'true')
    const pip = element('span', 'strip-pip')
    pip.innerHTML = glyphSvg(SAVED_PIP)
    button.append(canvas, gone, pip)
    const presenter = new Presenter(canvas)
    artCanvas(canvas, SLOT_ART_SIZE)
    const slot: Slot = {
      button,
      letter: '',
      gone,
      canvas,
      presenter,
      fb: new Framebuffer(SLOT_ART_SIZE, SLOT_ART_SIZE),
      seed: NO_SEED,
      cls: null,
      wet: false,
      bucket: 0,
      status: 'present',
      mark: '',
      gate: -1,
      home: '',
      settled: '',
      colony: new ColonyView(),
      view: new MorphSurface(),
      stamp: -1,
    }
    button.addEventListener('click', () => {
      this.tooltip.hide()
      if (isPickable(this.statuses[index])) {
        this.onSelect(planetIndexOfSlot(this.planets, index))
      }
    })
    const showTip = (event: PointerEvent): void => {
      this.tooltip.show(this.tipText(index), event.clientX, event.clientY, button)
    }
    button.addEventListener('pointerenter', showTip)
    button.addEventListener('pointermove', showTip)
    for (const leave of ['pointerleave', 'blur'] as const) {
      button.addEventListener(leave, () => {
        this.tooltip.hide()
      })
    }
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) {
        const box = button.getBoundingClientRect()
        this.tooltip.show(this.tipText(index), box.left + box.width / 2, box.top, button)
      }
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
    const life = this.lifeWords[index] === undefined || this.lifeWords[index] === '' ? '' : ` · ${this.lifeWords[index]}`
    return `${slotTooltip(this.planets[index].name, this.states[index], status)}${impact}${life}${kept}`
  }

  private refresh(index: number): void {
    const slot = this.slots[index]
    const planet = this.planets[index]
    const state = this.states[index]
    const status = this.statuses[index]
    const seed = planetSeed(this.starSeed, planet.index)
    const bucket = Math.round(state.tempK / CLIMATE_BUCKET_K)
    const letter = planetLetter(planet.index)
    if (slot.letter !== letter) {
      slot.letter = letter
      slot.button.setAttribute('aria-label', `Planet ${letter}`)
    }
    slot.button.dataset.saved = this.saved[index] === true ? '1' : '0'
    const mark = habitableMark(state, status)
    if (slot.mark !== mark) {
      slot.mark = mark
      slot.button.dataset.mark = mark
    }
    const rung = this.lives[index]
    const gate = lifeCodeOf(rung) * CIV_KEYS + civKeyOf(this.civs[index])
    const tint = lifeTintOf(rung ?? 0)
    if (tint === 0) {
      delete slot.button.dataset.life
    } else {
      slot.button.dataset.life = String(tint)
    }
    const stamp = status === 'present' ? this.track(slot, planet, state, index, seed) : -1
    const map = this.mapOf(planet)
    const home = map === null ? '' : `${map.rec}|${map.era}|${Math.round(4 * Math.log2(1 + map.living))}`
    const settled = colonyMark(this.colonies[index] ?? null)
    const same = seed === slot.seed && home === slot.home && settled === slot.settled && state.cls === slot.cls && planet.wet === slot.wet && status === slot.status && gate === slot.gate && stamp === slot.stamp
    if (same && bucket === slot.bucket) {
      return
    }
    const paint = refreshPaint(same, seed === slot.seed, status)
    slot.bucket = bucket
    if (paint === 'none') {
      return
    }
    if (!same) {
      slot.stamp = stamp
      slot.home = home
      slot.settled = settled
      slot.gate = gate
      slot.seed = seed
      slot.cls = state.cls
      slot.wet = planet.wet
      slot.status = status
      const gone = !isPickable(status) && status !== 'forming'
      slot.button.classList.toggle('is-lost', gone)
      slot.gone.innerHTML = gone ? glyphSvg(slotStyleFor(status).cross ? LOST_CROSS : ROGUE_RING) : ''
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
      for (let y = 0; y < SLOT_ART_SIZE; y++) {
        for (let x = 0; x < SLOT_ART_SIZE; x++) {
          const dx = x + 0.5 - SLOT_CENTER
          const dy = y + 0.5 - SLOT_CENTER
          const d2 = dx * dx + dy * dy
          if (d2 <= SLOT_RADIUS_SQ && d2 >= SLOT_RIM_SQ && dashOn(dx, dy)) {
            fb.set(x, y, C.slate)
          }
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
    const surface = slot.view.select(planet, slot.cls, this.starSeed, planet.index, slot.bucket * CLIMATE_BUCKET_K, 0, tilt, this.lookAt(index))
    const climate = slot.view.climateMap ?? undefined
    this.opts.axialTilt = tilt
    const lock = lockFor(planet, this.look)
    this.opts.rotation = lock === 'locked' ? lockedRotation(this.opts.lightDir) : 0
    this.opts.sky = cloudClock.turns
    this.opts.map = this.mapOf(planet)
    slot.colony.settle(surface, climate, this.colonies[index] ?? null, lock === 'locked')
    this.opts.colony = slot.colony
    slot.fb.clear(C.void)
    drawGlobe(slot.fb, slot.fb.emissive, SLOT_CENTER, SLOT_CENTER, SLOT_RADIUS, surface, this.opts, climate)
    slot.presenter.present(slot.fb, this.bloom)
  }

  private mapOf(planet: PlanetSpec): WorldMap | null {
    return this.homeOf(this.key, planet.index)?.map ?? null
  }

  private lookAt(index: number): PlanetLook {
    const civ = this.civs[index]
    return this.lives[index] === undefined ? this.look : { ...this.look, life: this.lives[index], ...(civ === undefined ? {} : { civ }) }
  }

  /* Moves the slot's look latch (LB-125) and tells whether the picture it paints changed: -1 when settled. */
  private track(slot: Slot, planet: PlanetSpec, state: PlanetState, index: number, seed: number): number {
    slot.view.select(planet, state.cls, this.starSeed, planet.index, state.tempK, 0, axialTiltRad(seed), this.lookAt(index))
    return slot.view.morph === null ? -1 : slot.view.pictureStamp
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
