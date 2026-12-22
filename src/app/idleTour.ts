import type { Galaxy } from '../galaxies/tracker'
import { morphLabel, type Morphology } from '../galaxies/morphology'
import { element } from '../ui/dom'
import type { FirstGalaxy } from './galaxySpots'
import type { StarStopKind } from './tourStars'

export const IDLE_MS = 30000
export const FIRST_IDLE_MS = 10000
export const FIRST_WINDOW_MS = 30000
export const HOLD_MS = 25000
export const RETRY_MS = 5000
export const NOTABLE_WINDOW_S = 60
export const RECENT_LIMIT = 4
/* After this many galaxy stops in a row, the next stop is a dying star when one is on offer. */
export const STARS_EVERY = 2
/* With worlds on, a world stop comes after this many stops that were not worlds (the first stop may be one). */
export const WORLDS_EVERY = 2
export const STAR_HOLD_MS = 15000
/* A star that ends while it is watched keeps the view this much longer, to see what it leaves. */
export const STAR_AFTERMATH_MS = 8000
/* A galaxy with this many stars or fewer frames as a small blob; a bigger one is visited first when it is free. */
export const TOUR_SMALL_STARS = 12
const HOLD_SHAPE = [1, 0.8, 1.2, 0.9, 1.1] as const
/* A galaxy with fewer living stars than this draws next to nothing, so the tour does not go there. */
export const TOUR_MIN_STARS = 6
export const TOUR_TAIL = 'move the mouse or press a key'
const INPUT_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const
const CAPTION_MS = 1000
const MOUSE_EVENTS: ReadonlySet<string> = new Set(['pointerdown', 'pointermove', 'wheel', 'touchstart'])

function litGalaxy(g: Galaxy): boolean {
  return g.established !== false && g.stars >= TOUR_MIN_STARS
}

function unitHash(n: number): number {
  const h = Math.imul(n + 1, 0x9e3779b1)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

export function tourCaption(caption: string | null): string {
  return caption === null ? `Idle tour · ${TOUR_TAIL}` : `Idle tour · ${caption} · ${TOUR_TAIL}`
}

export interface TourStar {
  kind: StarStopKind
  starId: number
  uid: number
  caption: string
  radius: number
}

export type TourTarget =
  | { kind: 'galaxy'; key: string; caption: string; uid: number }
  | { kind: 'star'; key: string; caption: string; starId: number; uid: number; stop: StarStopKind }
  | { kind: 'world'; key: string; caption: string; starId: number; planetIndex: number; name: string }

export interface IdleTourDeps {
  ui: HTMLElement
  reduced: boolean
  param: boolean
  setting: boolean
  now: () => number
  galaxies: { readonly list: readonly Galaxy[] }
  galaxyWatch: { notableUids(simTime: number, windowS: number): number[]; youngestUid(): number | null; chronicleView(uid: number): { type: Morphology } | undefined; firstFresh?(): FirstGalaxy | null }
  /* The type the map paints a galaxy as. */
  morphOf?: (g: Galaxy) => Morphology
  holdHint: (on: boolean) => void
  worlds: boolean
  /* The next world worth a stop, or null. It only picks: the tour clears the selection, then calls `flyWorld`. */
  tourWorld: () => TourTarget | null
  /* Is there a world to offer at all? Side-effect free; without it the tour asks `tourWorld`. */
  hasWorld?: () => boolean
  flyWorld?: (target: TourTarget) => void
  /* Is the world still there to be shown? False once its star or slot is gone. */
  worldAlive?: (starId: number, planetIndex: number) => boolean
  flyGalaxy: (uid: number) => void
  /* Would the galaxy's stars be a thin blob at the closest the tour may frame them? Such a galaxy waits while a fuller one is free. */
  thin?: (uid: number) => boolean
  /* The next dying star worth a stop (not one `seen` lately), or null; `turn` rotates through the candidates. */
  tourStar?: (seen: (key: string) => boolean, turn: number) => TourStar | null
  flyStar?: (star: TourStar) => void
  /* Is the star still what the stop was about? False once it ended, or a giant stopped being one. */
  starAlive?: (starId: number, stop: StarStopKind) => boolean
  select: (target: TourTarget) => void
  clearSelection: () => void
  cancelMotion: () => void
  letGo: () => void
  flying: () => boolean
  /* After a landing: does the view show some of the galaxy's stars? A flight that never got there, or a galaxy whose stars are gone, is not held. */
  framed?: (uid: number) => boolean
}

export interface TourTick {
  at: number
  simTime: number
  gate: boolean
  following: boolean
}

export class IdleTour {
  private readonly d: IdleTourDeps
  private readonly line: HTMLElement
  private lastInput: number
  private setting: boolean
  private worlds: boolean
  private sinceWorld = WORLDS_EVERY
  private faded = false
  private touring = false
  private holdUntil: number | null = null
  private recent: { key: string; home: string }[] = []
  private stops = 0
  private sinceStar = 0
  private holdMs = HOLD_MS
  private aftermath = false
  private current: TourTarget | null = null
  private captionAt = Number.NEGATIVE_INFINITY
  private firstDone = false

  constructor(deps: IdleTourDeps) {
    this.d = deps
    this.setting = deps.setting
    this.worlds = deps.worlds
    this.lastInput = deps.now()
    this.line = element('div', 'tour-line', tourCaption(null))
    this.line.hidden = true
    deps.ui.append(this.line)
    for (const type of INPUT_EVENTS) {
      window.addEventListener(type, this.onInput, { capture: true, passive: true })
    }
  }

  /* A stop is being shown or flown to: the camera is the tour's, not the player's. */
  get autopilot(): boolean {
    return this.touring || this.current !== null
  }

  get enabled(): boolean {
    return this.d.param && this.setting
  }

  setSetting(on: boolean): void {
    this.setting = on
    if (!this.enabled) {
      this.stand()
    }
  }

  /* Turned off while a world is shown, the stop is let go at once. */
  setWorlds(on: boolean): void {
    this.worlds = on
    if (!on && this.current?.kind === 'world') {
      this.stand()
    }
  }

  tick(c: TourTick): void {
    if (!this.enabled) {
      return
    }
    const pending = this.firstPending(c)
    if (c.at - this.lastInput < (pending === null ? IDLE_MS : FIRST_IDLE_MS) || c.gate || !this.somethingToVisit()) {
      this.stand()
      return
    }
    this.fade()
    this.refreshCaption(c.at)
    if (c.following || this.d.reduced) {
      return
    }
    if (this.targetGone()) {
      if (this.current?.kind !== 'star' || this.touring) {
        this.moveOn(c)
        return
      }
      if (!this.aftermath && this.holdUntil !== null) {
        this.aftermath = true
        this.holdUntil = Math.min(this.holdUntil, c.at + STAR_AFTERMATH_MS)
      }
    }
    if (this.touring) {
      if (this.d.flying()) {
        return
      }
      this.touring = false
      const target = this.current
      if (target !== null && target.kind === 'galaxy' && this.d.framed !== undefined && !this.d.framed(target.uid)) {
        this.moveOn(c)
        return
      }
      this.holdUntil = c.at + this.holdMs
      this.line.textContent = tourCaption(target === null ? null : target.caption)
    }
    if (this.holdUntil === null) {
      if (pending !== null && this.visitFirst(pending, c.at)) {
        return
      }
      this.visitNext(c)
    } else if (c.at >= this.holdUntil) {
      this.holdUntil = null
      this.letGo()
      this.visitNext(c)
    }
  }

  private somethingToVisit(): boolean {
    return this.d.galaxies.list.some(litGalaxy) || (this.worlds && this.worldOnOffer())
  }

  private worldOnOffer(): boolean {
    return this.d.hasWorld === undefined ? this.d.tourWorld() !== null : this.d.hasWorld()
  }

  private targetGone(): boolean {
    const target = this.current
    if (target === null) {
      return false
    }
    if (target.kind === 'star') {
      return this.d.starAlive !== undefined && !this.d.starAlive(target.starId, target.stop)
    }
    if (target.kind === 'world') {
      return this.d.worldAlive !== undefined && !this.d.worldAlive(target.starId, target.planetIndex)
    }
    return target.kind === 'galaxy' && !this.d.galaxies.list.some((g) => g.uid === target.uid)
  }

  private moveOn(c: TourTick): void {
    if (this.touring) {
      this.touring = false
      this.d.cancelMotion()
    }
    this.holdUntil = null
    this.letGo()
    this.line.textContent = tourCaption(null)
    this.visitNext(c)
  }

  private firstPending(c: TourTick): FirstGalaxy | null {
    if (this.firstDone) {
      return null
    }
    const first = this.d.galaxyWatch.firstFresh?.() ?? null
    return first !== null && c.at - first.at <= FIRST_WINDOW_MS ? first : null
  }

  private visitFirst(first: FirstGalaxy, at: number): boolean {
    this.firstDone = true
    if (!this.open(first.uid)) {
      return false
    }
    this.visitGalaxy(first.uid, at)
    return true
  }

  private readonly onInput = (event: Event): void => {
    this.lastInput = this.d.now()
    const target = this.current
    this.letGo()
    if (this.touring) {
      this.touring = false
      this.holdUntil = null
      this.d.cancelMotion()
    }
    this.restore()
    if (target !== null && MOUSE_EVENTS.has(event.type)) {
      this.d.select(target)
    }
  }

  private visitNext(c: TourTick): void {
    if (this.sinceStar >= STARS_EVERY && this.visitStar(c.at)) {
      return
    }
    const notable = this.d.galaxyWatch.notableUids(c.simTime, NOTABLE_WINDOW_S).find((uid) => this.open(uid))
    if (notable !== undefined) {
      this.visitGalaxy(notable, c.at)
      return
    }
    if (this.worlds && this.sinceWorld >= WORLDS_EVERY && this.visitWorld(c.at)) {
      return
    }
    const young = this.d.galaxyWatch.youngestUid()
    if (young !== null && this.open(young) && this.roomy(young)) {
      this.visitGalaxy(young, c.at)
      return
    }
    const pick = this.pickGalaxy()
    if (pick !== null) {
      this.visitGalaxy(pick, c.at)
      return
    }
    if (this.worlds && this.visitWorld(c.at)) {
      return
    }
    this.holdUntil = c.at + RETRY_MS
  }

  private visitWorld(at: number): boolean {
    const world = this.d.tourWorld()
    if (world === null) {
      return false
    }
    this.clearForFlight()
    this.d.flyWorld?.(world)
    this.begin(world, at)
    return true
  }

  private visitStar(at: number): boolean {
    const { tourStar, flyStar } = this.d
    if (tourStar === undefined || flyStar === undefined) {
      return false
    }
    const star = tourStar((key) => !this.fresh(key), this.stops)
    if (star === null) {
      return false
    }
    this.clearForFlight()
    flyStar(star)
    this.begin({ kind: 'star', key: `s${star.starId}`, caption: star.caption, starId: star.starId, uid: star.uid, stop: star.kind }, at)
    return true
  }

  /* A galaxy not shown lately: the weighted pick among the roomier ones (more stars weigh more), so the order is not a fixed lap. */
  private pickGalaxy(): number | null {
    const free = this.d.galaxies.list.filter((g) => litGalaxy(g) && this.fresh(`g${g.uid}`))
    const roomy = free.filter((g) => !this.small(g))
    const pool = roomy.length > 0 ? roomy : free
    if (pool.length === 0) {
      return null
    }
    const weights = pool.map((g) => Math.sqrt(g.stars))
    let left = unitHash(this.stops) * weights.reduce((a, b) => a + b, 0)
    for (let k = 0; k < pool.length; k++) {
      left -= weights[k]
      if (left < 0) {
        return pool[k].uid
      }
    }
    return pool[pool.length - 1].uid
  }

  /* A small galaxy waits while a bigger one is free. */
  private roomy(uid: number): boolean {
    const own = this.d.galaxies.list.find((g) => g.uid === uid)
    if (own === undefined || !this.small(own)) {
      return true
    }
    return !this.d.galaxies.list.some((g) => !this.small(g) && litGalaxy(g) && this.fresh(`g${g.uid}`))
  }

  private small(g: Galaxy): boolean {
    return g.stars <= TOUR_SMALL_STARS || (this.d.thin !== undefined && this.d.thin(g.uid))
  }

  private open(uid: number): boolean {
    return this.fresh(`g${uid}`) && this.d.galaxies.list.some((g) => g.uid === uid && litGalaxy(g))
  }

  private visitGalaxy(uid: number, at: number): void {
    const caption = this.galaxyCaption(uid)
    if (caption === null) {
      return
    }
    this.clearForFlight()
    this.d.flyGalaxy(uid)
    this.begin({ kind: 'galaxy', key: `g${uid}`, caption, uid }, at)
  }

  private galaxyCaption(uid: number): string | null {
    const g = this.d.galaxies.list.find((item) => item.uid === uid)
    if (g === undefined) {
      return null
    }
    const morph = this.d.morphOf?.(g) ?? this.d.galaxyWatch.chronicleView(uid)?.type ?? g.morph
    return `${g.name} · ${morphLabel(morph, g.size).toLowerCase()}`
  }

  private refreshCaption(at: number): void {
    const target = this.current
    if (target === null || target.kind !== 'galaxy' || this.touring || at < this.captionAt) {
      return
    }
    this.captionAt = at + CAPTION_MS
    const caption = this.galaxyCaption(target.uid)
    if (caption !== null && caption !== target.caption) {
      this.current = { ...target, caption }
      this.line.textContent = tourCaption(caption)
    }
  }

  private clearForFlight(): void {
    this.d.clearSelection()
  }

  private begin(target: TourTarget, at: number): void {
    this.remember(target)
    this.aftermath = false
    this.holdMs = target.kind === 'star' ? STAR_HOLD_MS : HOLD_MS * HOLD_SHAPE[this.stops % HOLD_SHAPE.length]
    this.stops++
    this.sinceStar = target.kind === 'star' ? 0 : this.sinceStar + 1
    this.sinceWorld = target.kind === 'world' ? 0 : this.sinceWorld + 1
    this.current = target
    this.touring = this.d.flying()
    this.line.textContent = tourCaption(this.touring ? null : target.caption)
    if (!this.touring) {
      this.holdUntil = at + RETRY_MS
    }
  }

  /* Not among the last few stops; with few galaxies to go round, only the stop just made is held back. */
  private fresh(key: string): boolean {
    const spare = this.d.galaxies.list.filter(litGalaxy).length - 1
    const window = Math.max(1, Math.min(RECENT_LIMIT, spare))
    return !this.recent.slice(-window).some((stop) => stop.key === key || stop.home === key)
  }

  private remember(target: TourTarget): void {
    this.recent.push({ key: target.key, home: target.kind === 'star' ? `g${target.uid}` : target.key })
    if (this.recent.length > RECENT_LIMIT) {
      this.recent.shift()
    }
  }

  private fade(): void {
    if (this.faded) {
      return
    }
    this.faded = true
    this.d.ui.classList.add('tour-fade')
    this.d.holdHint(true)
    this.line.hidden = false
  }

  private restore(): void {
    if (!this.faded) {
      return
    }
    this.faded = false
    this.d.ui.classList.remove('tour-fade')
    this.d.holdHint(false)
    this.line.hidden = true
  }

  private letGo(): void {
    if (this.current !== null) {
      this.current = null
      this.line.textContent = tourCaption(null)
      this.d.letGo()
    }
  }

  private stand(): void {
    this.restore()
    this.letGo()
    if (this.touring) {
      this.touring = false
      this.holdUntil = null
      this.d.cancelMotion()
    }
  }
}
