import { PATTERN } from '../systems/civ/patterns'
import type { CivBook } from './civBook'

/* The civ layer's short-lived marks (LB-9 C4). Every life is in wall seconds, so what one event looks like does not change with the years-per-second pick; only how many land in a second does. Pulses and embers name a system (sysId), resolved to a body when drawn, so a system the page has lost is skipped. */

export const LIFE = { pulse: 1.1, found: 2.6, ember: 14, ship: 1.3, fadeIn: 0.7, level: 0.8, markFade: 3 }

export type PulseKind = 'settle' | 'lose' | 'found' | 'split' | 'meet'

export interface Pulse {
  sys: number
  civ: number
  kind: PulseKind
  born: number
}

export interface Ember {
  sys: number
  civ: number
  born: number
}

export interface Flight {
  civ: number
  from: number
  to: number
  launch: number
  arrive: number
  probe: boolean
  born: number
}

const MAX_PULSES = 64
const MAX_EMBERS = 400
const MAX_FADES = 200
const MAX_FLIGHTS = 320
const FADE_KEEP = 2000

/* Tint level by star pattern and phase (the approved mock's values): a boom brightens, a stagnation dims, a dark age sinks to embers and recovers. */
const LEVEL: Partial<Record<number, readonly [number, number]>> = {
  [PATTERN.boom]: [0.8, 0.8],
  [PATTERN.overreach]: [0.72, 0.45],
  [PATTERN.breakaway]: [0.6, 0.6],
  [PATTERN.civilWar]: [0.7, 0.7],
  [PATTERN.stagnation]: [0.42, 0.42],
  [PATTERN.tradeBoom]: [0.82, 0.55],
  [PATTERN.darkAge]: [0.16, 0.5],
  [PATTERN.golden]: [1, 1],
}
export const BASE_LEVEL = 0.6

const lightKey = (sys: number, civ: number): number => sys * 65536 + civ
const shipKey = (civ: number, from: number, to: number, arrive: number): string => `${civ}:${from}:${to}:${arrive}`

export class CivFx {
  pulses: Pulse[] = []
  embers: Ember[] = []
  fades: Ember[] = []
  readonly flights = new Map<string, Flight>()
  readonly phase = new Map<number, number>()
  readonly levels = new Map<number, number>()
  private readonly fadeIns = new Map<number, number>()
  private lastAt = Number.NaN

  pulse(sys: number, civ: number, kind: PulseKind, at: number): void {
    this.pulses.push({ sys, civ, kind, born: at })
    if (this.pulses.length > MAX_PULSES) {
      this.pulses.shift()
    }
  }

  /* The diffs of a fresh table read: new lights pulse and fade in; a light lost by a live civ pulses inward; an ended civ's lights turn to embers; a probe mark whose maker ended fades. */
  noteRead(book: CivBook, at: number): void {
    for (const change of book.added) {
      if (!change.mark) {
        this.pulse(change.sys, change.civ, 'settle', at)
        this.fadeIns.set(lightKey(change.sys, change.civ), at)
      }
    }
    const regained = new Set(book.added.filter((c) => !c.mark).map((c) => c.sys))
    for (const change of book.removed) {
      if (change.mark) {
        this.fades.push({ sys: change.sys, civ: change.civ, born: at })
      } else if (book.ended.has(change.civ) || !book.civs.has(change.civ)) {
        this.embers.push({ sys: change.sys, civ: change.civ, born: at })
      } else if (!regained.has(change.sys)) {
        this.pulse(change.sys, change.civ, 'lose', at)
      }
    }
    trim(this.embers, MAX_EMBERS)
    trim(this.fades, MAX_FADES)
    if (this.fadeIns.size > FADE_KEEP) {
      this.fadeIns.clear()
    }
    this.noteShips(book, at)
  }

  private noteShips(book: CivBook, at: number): void {
    const t = book.ships
    for (let o = 0; o + 6 <= t.length; o += 6) {
      const key = shipKey(t[o], t[o + 1], t[o + 2], t[o + 4])
      if (!this.flights.has(key) && this.flights.size < MAX_FLIGHTS) {
        this.flights.set(key, { civ: t[o], from: t[o + 1], to: t[o + 2], launch: t[o + 3], arrive: t[o + 4], probe: t[o + 5] !== 0, born: at })
      }
    }
  }

  /* How far along its path a ship is drawn: its true place by the world year, but never ahead of its wall-time glide, so a hop shorter than a frame still shows for LIFE.ship. */
  progress(f: Flight, worldYear: number, at: number): number {
    const span = Math.max(1, f.arrive - f.launch)
    const real = Math.min(1, Math.max(0, (worldYear - f.launch) / span))
    return Math.min(real, (at - f.born) / LIFE.ship)
  }

  fadeInOf(sys: number, civ: number, at: number): number {
    if (this.fadeIns.size === 0) {
      return 1
    }
    const born = this.fadeIns.get(lightKey(sys, civ))
    return born === undefined ? 1 : Math.min(1, (at - born) / LIFE.fadeIn)
  }

  targetOf(civ: number, pattern: number): number {
    const row = LEVEL[pattern]
    return row === undefined ? BASE_LEVEL : row[Math.min(1, this.phase.get(civ) ?? 0)]
  }

  /* Eases every live civ's level toward its pattern's, and drops what has run its life. */
  step(book: CivBook, at: number): void {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.max(0, Math.min(0.25, at - this.lastAt))
    this.lastAt = at
    const step = dt / LIFE.level
    for (const info of book.civs.values()) {
      const target = this.targetOf(info.id, info.pattern)
      const now = this.levels.get(info.id) ?? target
      this.levels.set(info.id, now + Math.max(-step, Math.min(step, target - now)))
    }
    for (const id of this.levels.keys()) {
      if (!book.civs.has(id)) {
        this.levels.delete(id)
        this.phase.delete(id)
      }
    }
    this.pulses = this.pulses.filter((p) => at - p.born < (p.kind === 'found' || p.kind === 'split' || p.kind === 'meet' ? LIFE.found : LIFE.pulse))
    for (const [key, born] of this.fadeIns) {
      if (at - born >= LIFE.fadeIn) {
        this.fadeIns.delete(key)
      }
    }
    this.embers = this.embers.filter((e) => at - e.born < LIFE.ember)
    this.fades = this.fades.filter((e) => at - e.born < LIFE.markFade)
    for (const [key, f] of this.flights) {
      if (this.progress(f, book.worldYear, at) >= 1 || at - f.born > 600) {
        this.flights.delete(key)
      }
    }
  }

  levelOf(civ: number): number {
    return this.levels.get(civ) ?? BASE_LEVEL
  }

  /* Civs some mark still shows for after their end. */
  holds(civ: number): boolean {
    return this.embers.some((e) => e.civ === civ) || this.fades.some((e) => e.civ === civ) || this.pulses.some((p) => p.civ === civ)
  }
}

function trim<T>(list: T[], max: number): void {
  if (list.length > max) {
    list.splice(0, list.length - max)
  }
}
