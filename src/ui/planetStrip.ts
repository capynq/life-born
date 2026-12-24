import { Bloom } from '../render/bloom'
import { DiscStill, discStep } from '../render/birthDisc/discStill'
import { drawGlobe, lockedRotation, type GlobeOptions } from '../render/globe'
import { colonyMark, type ColonyLook } from '../render/colonies/colonyRule'
import { ColonyView } from '../render/colonies/colonyView'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { cloudClock } from '../render/relief/cloudClock'
import { lockFor } from '../render/surfaceSlot'
import { MorphSurface } from '../render/morphSlot'
import type { WorldMap } from '../render/worldMap'
import { axialTiltRad, planetSeed, type Surface } from '../surface'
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
import { worksWords, type SlotWorks } from './stripWorksRule'
import { runFor } from './runFor'
import { paintStripDisc } from './stripDisc'
import { STRIP_MAX_SLOTS, slotStyleFor, slotCount, habitableMark, slotTooltip, isPickable, ghostTooltip, isGhostStatus, UpgradeSchedule, refreshPaint, planetIndexOfSlot, type SlotStatus } from './stripSlots'
export { STRIP_MAX_SLOTS, slotStyleFor, lostSlotStatus, slotCount, habitableMark, slotTooltip, isPickable, ghostTooltip, isGhostStatus, UpgradeSchedule, refreshPaint, planetIndexOfSlot } from './stripSlots'
export type { SlotStatus, GhostStatus, HabitableMark, SlotStyle, SlotPaint } from './stripSlots'

/* A slot's globe in art pixels, shown at the card's unit (LB-127). */
export const SLOT_ART_SIZE = SMALL_ART

const SLOT_CENTER = SLOT_ART_SIZE / 2
const SLOT_RADIUS = SLOT_CENTER - 0.5
const CLIMATE_BUCKET_K = 5
const NO_SEED = -1
const NO_CURRENT = -1
/* What making a world's surfaces may take of one frame, in ms. */
const BAKE_MS = 2
/* Its picture is made anew once a disc has aged this many steps, as a power of two. */
const DISC_SHIFT = 3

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
  works?: readonly (SlotWorks | null)[]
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
  /* And of a colony on it and a birth disc round it. */
  settled: string
  colony: ColonyView
  disc: DiscStill
  view: MorphSurface
  stamp: number
  /* Whether the view holds the surfaces of what the slot now stands for, and the work that is making them. */
  made: boolean
  job: Bake | null
  /* The world the slot stands for, as last told. */
  now: Subject | null
}

interface Subject {
  planet: PlanetSpec
  state: PlanetState
}

/* A globe made over frames, with what it was begun for: it is drawn with that when done, however the world has warmed or changed meanwhile. */
interface Bake {
  slices: ReturnType<MorphSurface['makeSlices']>
  planet: PlanetSpec
  cls: PlanetClass
  tempK: number
  look: PlanetLook
  bucket: number
  gate: number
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
  private readonly discs: Slot[] = []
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
  private works: readonly (SlotWorks | null)[] = []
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
    this.works = system.works ?? []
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
    this.drawDiscs()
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
      this.drawDiscs()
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
      disc: new DiscStill(),
      view: new MorphSurface(),
      stamp: -1,
      made: false,
      job: null,
      now: null,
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
        const works = this.works[index] ?? null
        const marks = works === null ? [] : worksWords(works)
        this.tooltip.show([this.tipText(index), ...marks].join('\n'), box.left + box.width / 2, box.top, button)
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
    const now = (slot.now = { planet, state })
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
    const sameGround = seed === slot.seed && state.cls === slot.cls && planet.wet === slot.wet
    const held = slot.made && sameGround && bucket === slot.bucket && gate === slot.gate
    const stamp = status === 'present' ? this.track(slot, held, now, index, seed) : -1
    const map = this.mapOf(planet)
    const home = map === null ? '' : `${map.rec}|${map.era}|${Math.round(4 * Math.log2(1 + map.living))}`
    const settled = `${colonyMark(this.colonies[index] ?? null)}|${discStep(planet) >> DISC_SHIFT}`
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
      this.discs.push(slot)
    }
    slot.made = held
    if (!sameGround) {
      slot.job = null
    }
    this.schedule.mark(index)
  }

  /* After all of the row's page writes: a canvas drawn between them makes the page work out its styles again each time. */
  private drawDiscs(): void {
    for (const slot of this.discs) {
      if (slot.cls !== null) {
        paintStripDisc(slot.fb, slot.cls, slot.status)
        slot.presenter.present(slot.fb, this.bloom)
      }
    }
    this.discs.length = 0
  }

  private readonly upgradeSlot = (index: number): boolean => {
    const slot = this.slots[index]
    if (slot === undefined || index >= this.count || slot.status !== 'present' || slot.cls === null || slot.now === null) {
      return true
    }
    if (slot.made) {
      const { planet } = slot.now
      this.paintGlobe(slot, index, planet, slot.view.select(planet, slot.cls, this.starSeed, planet.index, slot.bucket * CLIMATE_BUCKET_K, 0, axialTiltRad(slot.seed), this.lookAt(index)))
      return true
    }
    const job = (slot.job ??= this.startBake(slot, slot.now, index, slot.cls))
    const step = runFor(job.slices, BAKE_MS)
    if (step.done !== true) {
      return false
    }
    slot.job = null
    const { planet, cls, tempK, look } = job
    this.paintGlobe(slot, index, planet, slot.view.show(step.value.view, planet, cls, this.starSeed, planet.index, tempK, 0, axialTiltRad(slot.seed), look))
    slot.made = job.bucket === slot.bucket && job.gate === slot.gate && planet.bare === slot.now.planet.bare
    if (!slot.made) {
      this.schedule.mark(index)
    }
    return true
  }

  private startBake(slot: Slot, begun: Subject, index: number, cls: PlanetClass): Bake {
    const { planet } = begun
    const tempK = slot.bucket * CLIMATE_BUCKET_K
    const look = this.lookAt(index)
    const slices = slot.view.makeSlices(() => this.followNow(slot, slot.now ?? begun, index), planet, cls, this.starSeed, planet.index, tempK, 0, look)
    return { slices, planet, cls, tempK, look, bucket: slot.bucket, gate: slot.gate }
  }

  /* Tells the morph book what the slot's world is now: a globe being made asks again when done, and must not put back what it was begun for. */
  private followNow(slot: Slot, { planet, state }: Subject, index: number): ReturnType<MorphSurface['follow']> {
    return slot.view.follow(planet, state.cls, this.starSeed, planet.index, state.tempK, this.lookAt(index))
  }

  private paintGlobe(slot: Slot, index: number, planet: PlanetSpec, surface: Surface): void {
    const climate = slot.view.climateMap ?? undefined
    this.opts.axialTilt = axialTiltRad(slot.seed)
    const lock = lockFor(planet, this.look)
    this.opts.rotation = lock === 'locked' ? lockedRotation(this.opts.lightDir) : 0
    this.opts.sky = cloudClock.turns
    this.opts.map = this.mapOf(planet)
    slot.colony.settle(surface, climate, this.colonies[index] ?? null, lock === 'locked')
    this.opts.colony = slot.colony
    slot.fb.clear(C.void)
    slot.disc.draw(slot.fb, planet, SLOT_RADIUS, this.opts.lightDir, (r, rings) => {
      drawGlobe(slot.fb, slot.fb.emissive, SLOT_CENTER, SLOT_CENTER, r, surface, { ...this.opts, rings }, climate)
    })
    slot.presenter.present(slot.fb, this.bloom)
  }

  private mapOf(planet: PlanetSpec): WorldMap | null {
    return this.homeOf(this.key, planet.index)?.map ?? null
  }

  private lookAt(index: number): PlanetLook {
    const civ = this.civs[index]
    return this.lives[index] === undefined ? this.look : { ...this.look, life: this.lives[index], ...(civ === undefined ? {} : { civ }) }
  }

  /* Moves the slot's look latch (LB-125) and tells whether the picture it paints changed: -1 when settled, and while its surfaces are still to be made (upgradeSlot makes them over frames). */
  private track(slot: Slot, held: boolean, now: Subject, index: number, seed: number): number {
    const { planet, state } = now
    if (!held) {
      this.followNow(slot, now, index)
      return -1
    }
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
