import type { Galaxy } from '../galaxies/tracker'
import { morphLabel, type Morphology } from '../galaxies/morphology'
import { element } from '../ui/dom'
import type { FirstGalaxy } from './galaxySpots'

export const IDLE_MS = 30000
export const FIRST_IDLE_MS = 10000
export const FIRST_WINDOW_MS = 30000
export const HOLD_MS = 25000
export const RETRY_MS = 5000
export const NOTABLE_WINDOW_S = 60
export const RECENT_LIMIT = 4
/* A small young galaxy fits at zoom 2 to 5, which blows its few stars into discs; the tour stays at the zoom where stars are dots. */
export const TOUR_MAX_ZOOM = 0.6
/* A galaxy with fewer living stars than this draws next to nothing, so the tour does not go there. */
export const TOUR_MIN_STARS = 6
export const TOUR_TAIL = 'move the mouse or press a key'
const INPUT_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const
const CAPTION_MS = 1000
const MOUSE_EVENTS: ReadonlySet<string> = new Set(['pointerdown', 'pointermove', 'wheel', 'touchstart'])

function litGalaxy(g: Galaxy): boolean {
  return g.established !== false && g.stars >= TOUR_MIN_STARS
}

export function tourCaption(caption: string | null): string {
  return caption === null ? `Idle tour · ${TOUR_TAIL}` : `Idle tour · ${caption} · ${TOUR_TAIL}`
}

export type TourTarget =
  | { kind: 'galaxy'; key: string; caption: string; uid: number }
  | { kind: 'world'; key: string; caption: string; starId: number; planetIndex: number; name: string }

export interface IdleTourDeps {
  ui: HTMLElement
  reduced: boolean
  param: boolean
  setting: boolean
  now: () => number
  galaxies: { readonly list: readonly Galaxy[] }
  galaxyWatch: { notableUids(simTime: number, windowS: number): number[]; youngestUid(): number | null; chronicleView(uid: number): { type: Morphology } | undefined; firstFresh?(): FirstGalaxy | null }
  holdHint: (on: boolean) => void
  worlds: boolean
  tourWorld: () => TourTarget | null
  flyGalaxy: (uid: number) => void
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
  private faded = false
  private touring = false
  private holdUntil: number | null = null
  private recent: string[] = []
  private current: TourTarget | null = null
  private captionAt = Number.NEGATIVE_INFINITY
  private firstDone = false

  constructor(deps: IdleTourDeps) {
    this.d = deps
    this.setting = deps.setting
    this.lastInput = deps.now()
    this.line = element('div', 'tour-line', tourCaption(null))
    this.line.hidden = true
    deps.ui.append(this.line)
    for (const type of INPUT_EVENTS) {
      window.addEventListener(type, this.onInput, { capture: true, passive: true })
    }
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
      this.moveOn(c)
      return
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
      this.holdUntil = c.at + HOLD_MS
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
    return this.d.galaxies.list.some(litGalaxy) || (this.d.worlds && this.d.tourWorld() !== null)
  }

  private targetGone(): boolean {
    const target = this.current
    return target !== null && target.kind === 'galaxy' && !this.d.galaxies.list.some((g) => g.uid === target.uid)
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
    const notable = this.d.galaxyWatch.notableUids(c.simTime, NOTABLE_WINDOW_S).find((uid) => this.open(uid))
    if (notable !== undefined) {
      this.visitGalaxy(notable, c.at)
      return
    }
    const world = this.d.worlds ? this.d.tourWorld() : null
    if (world !== null) {
      this.clearForFlight()
      this.begin(world, c.at)
      return
    }
    const young = this.d.galaxyWatch.youngestUid()
    if (young !== null && this.open(young)) {
      this.visitGalaxy(young, c.at)
      return
    }
    const big = this.biggest()
    if (big !== null) {
      this.visitGalaxy(big, c.at)
      return
    }
    this.holdUntil = c.at + RETRY_MS
  }

  private biggest(): number | null {
    let best: Galaxy | undefined
    for (const g of this.d.galaxies.list) {
      if (litGalaxy(g) && this.fresh(`g${g.uid}`) && (best === undefined || g.count > best.count)) {
        best = g
      }
    }
    return best === undefined ? null : best.uid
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
    const morph = this.d.galaxyWatch.chronicleView(uid)?.type ?? g.morph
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
    this.remember(target.key)
    this.current = target
    this.touring = this.d.flying()
    this.line.textContent = tourCaption(this.touring ? null : target.caption)
    if (!this.touring) {
      this.holdUntil = at + RETRY_MS
    }
  }

  private fresh(key: string): boolean {
    return !this.recent.includes(key)
  }

  private remember(key: string): void {
    this.recent.push(key)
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
