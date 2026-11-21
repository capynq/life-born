import { element, setText } from './dom'

export interface TitleBeat {
  title: string
  sub: string
  first: boolean
  bang?: boolean
  action?: () => void
}

export const TITLE_FADE_IN_MS = 400
export const TITLE_HOLD_MS = 2200
export const TITLE_FADE_OUT_MS = 1000
export const TITLE_TOTAL_MS = TITLE_FADE_IN_MS + TITLE_HOLD_MS + TITLE_FADE_OUT_MS
export const TITLE_GAP_MS = 8000
export const TITLE_QUEUE_MAX = 4
export const TITLE_QUEUED_GAP_MS = 0

export const BIG_BANG: TitleBeat = { title: 'THE BIG BANG', sub: 'matter rushes outward', first: true, bang: true }
export const COSMOS_BIG_BANG: TitleBeat = { title: 'THE BIG BANG', sub: 'space itself begins to stretch', first: true, bang: true }
export const FIRST_STAR: TitleBeat = { title: 'FIRST STAR', sub: 'a star ignites', first: true }
export const FIRST_GALAXY: TitleBeat = { title: 'FIRST GALAXY', sub: 'matter gathers into a galaxy', first: true }
export function firstGalaxyBeat(count: number): TitleBeat {
  return count > 1 ? { title: 'FIRST GALAXIES', sub: `${count} galaxies gather at once`, first: true } : FIRST_GALAXY
}

export const FIRST_WORLD: TitleBeat = { title: 'FIRST HABITABLE WORLD', sub: 'a place where life could begin', first: true }
export const FIRST_CLOSEUP: TitleBeat = { title: 'FIRST CLOSE-UP', sub: 'the surface of a world, up close', first: true }

export function titleOpacity(elapsed: number): number {
  if (elapsed < 0 || elapsed >= TITLE_TOTAL_MS) {
    return 0
  }
  if (elapsed < TITLE_FADE_IN_MS) {
    return elapsed / TITLE_FADE_IN_MS
  }
  if (elapsed < TITLE_FADE_IN_MS + TITLE_HOLD_MS) {
    return 1
  }
  return 1 - (elapsed - TITLE_FADE_IN_MS - TITLE_HOLD_MS) / TITLE_FADE_OUT_MS
}

export interface TitleFrame {
  beat: TitleBeat
  opacity: number
}

export class TitleScheduler {
  private queue: TitleBeat[] = []
  private current: { beat: TitleBeat; started: number } | null = null
  private lastStart = Number.NEGATIVE_INFINITY

  request(beat: TitleBeat, at: number, urgent = false): void {
    if (urgent) {
      this.queue = this.queue.filter((queued) => queued.first)
      this.start(beat, at)
      return
    }
    if (this.queue.length >= TITLE_QUEUE_MAX && !beat.first) {
      return
    }
    this.queue.push(beat)
    this.update(at)
  }

  update(at: number): TitleFrame | null {
    if (this.current !== null && at - this.current.started >= TITLE_TOTAL_MS) {
      this.current = null
    }
    const gap = this.queue.some((beat) => beat.first) ? TITLE_QUEUED_GAP_MS : TITLE_GAP_MS
    if (this.current === null && this.queue.length > 0 && at - this.lastStart >= gap) {
      const next = this.queue.shift()
      if (next !== undefined) {
        this.start(next, at)
      }
    }
    if (this.current === null) {
      return null
    }
    return { beat: this.current.beat, opacity: titleOpacity(at - this.current.started) }
  }

  private start(beat: TitleBeat, at: number): void {
    this.current = { beat, started: at }
    this.lastStart = at
  }
}

export class TitleCard {
  private readonly root: HTMLDivElement
  private readonly title: HTMLDivElement
  private readonly sub: HTMLDivElement
  private readonly scheduler = new TitleScheduler()
  private action: (() => void) | null = null

  constructor(parent: HTMLElement) {
    this.root = element('div', 'title-card')
    this.root.hidden = true
    this.root.setAttribute('aria-hidden', 'true')
    this.title = element('div', 'title-card-title')
    this.sub = element('div', 'title-card-sub')
    this.root.append(this.title, this.sub)
    this.root.addEventListener('click', () => {
      this.action?.()
    })
    parent.append(this.root)
  }

  request(beat: TitleBeat, at: number, urgent = false, action?: () => void): void {
    this.scheduler.request(action === undefined ? beat : { ...beat, action }, at, urgent)
  }

  setCompact(on: boolean): void {
    this.root.classList.toggle('title-card-compact', on)
  }

  update(at: number): void {
    const frame = this.scheduler.update(at)
    if (frame === null) {
      this.root.hidden = true
      return
    }
    setText(this.title, frame.beat.title)
    setText(this.sub, frame.beat.sub)
    this.root.classList.toggle('title-card-bang', frame.beat.bang === true)
    this.action = frame.beat.action ?? null
    this.root.classList.toggle('is-action', this.action !== null)
    this.root.style.opacity = String(frame.opacity)
    this.root.hidden = false
  }
}
