import { wrap } from './civMockTrack'
import type { CivInfo, CivState, Sink } from './civMockState'
import { BASE_LEVEL, TINT_LEVEL, nameOf, patternLine } from './civMockText'

/* Short-lived overlays. Every life is in wall seconds, so what the player sees per event does not change with the years-per-second pick; only how many events land in a second does. */

export const LIFE = { pulse: 1.1, found: 2.6, ember: 7, ship: 1.3, caption: 6.5, fade: 0.7, level: 0.8, fadeMark: 3 }

export interface Pulse {
  light: number
  hue: number
  kind: 'settle' | 'lose' | 'found' | 'split' | 'meet'
  age: number
  life: number
}

export interface Ember {
  light: number
  hue: number
  age: number
}

export interface Ship {
  from: number
  to: number
  hue: number
  age: number
}

export interface Fade {
  light: number
  hue: number
  age: number
}

export interface Caption {
  text: string
  hue: number
  civ: number
  age: number
}

const MAX_SHIPS = 80
const MAX_CAPTIONS = 5

export class Fx implements Sink {
  pulses: Pulse[] = []
  embers: Ember[] = []
  ships: Ship[] = []
  fades: Fade[] = []
  captions: Caption[] = []
  readonly fade: Float32Array
  readonly levels = new Map<number, number>()
  showHome = false
  size = 1e9
  clockMin = 0

  constructor(
    private readonly state: CivState,
    private readonly x: Float64Array,
    private readonly y: Float64Array,
    private readonly alive: Uint8Array,
  ) {
    this.fade = new Float32Array(state.owner.length)
  }

  reset(): void {
    this.pulses = []
    this.embers = []
    this.ships = []
    this.fades = []
    this.captions = []
    this.levels.clear()
    for (let i = 0; i < this.fade.length; i++) {
      this.fade[i] = this.state.owner[i] >= 0 ? 1 : 0
    }
    for (const info of this.state.civs.values()) {
      this.levels.set(info.civ, this.targetOf(info))
    }
  }

  targetOf(info: CivInfo): number {
    if (info.ended >= 0) {
      return 0
    }
    return TINT_LEVEL[info.pattern]?.[info.phase] ?? BASE_LEVEL
  }

  levelOf(civ: number): number {
    return this.levels.get(civ) ?? BASE_LEVEL
  }

  update(dt: number): void {
    const owner = this.state.owner
    for (let i = 0; i < owner.length; i++) {
      this.fade[i] = owner[i] >= 0 ? Math.min(1, this.fade[i] + dt / LIFE.fade) : 0
    }
    for (const info of this.state.civs.values()) {
      const now = this.levels.get(info.civ) ?? this.targetOf(info)
      const target = this.targetOf(info)
      const step = dt / LIFE.level
      this.levels.set(info.civ, now + Math.max(-step, Math.min(step, target - now)))
    }
    for (const p of this.pulses) {
      p.age += dt
    }
    for (const e of this.embers) {
      e.age += dt
    }
    for (const s of this.ships) {
      s.age += dt
    }
    for (const c of this.captions) {
      c.age += dt
    }
    for (const f of this.fades) {
      f.age += dt
    }
    this.pulses = this.pulses.filter((p) => p.age < p.life)
    this.embers = this.embers.filter((e) => e.age < LIFE.ember)
    this.ships = this.ships.filter((s) => s.age < LIFE.ship)
    this.captions = this.captions.filter((c) => c.age < LIFE.caption)
    this.fades = this.fades.filter((f) => f.age < LIFE.fadeMark)
  }

  private say(text: string | null, hue: number, civ: number): void {
    if (text === null) {
      return
    }
    this.captions.push({ text, hue, civ, age: 0 })
    if (this.captions.length > MAX_CAPTIONS) {
      this.captions.shift()
    }
  }

  private nearestOwned(civ: number, light: number): number {
    const owner = this.state.owner
    let best = -1
    let bestD = Infinity
    for (let i = 0; i < owner.length; i++) {
      if (i === light || owner[i] !== civ || this.alive[i] === 0) {
        continue
      }
      const d = Math.hypot(wrap(this.x[i] - this.x[light], this.size), wrap(this.y[i] - this.y[light], this.size))
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  owner(light: number, civ: number, from: number, ended: boolean): void {
    const info = civ >= 0 ? this.state.civs.get(civ) : this.state.civs.get(from)
    const hue = info?.hue ?? 0
    if (civ >= 0) {
      this.pulses.push({ light, hue, kind: 'settle', age: 0, life: LIFE.pulse })
      if (from < 0 && this.ships.length < MAX_SHIPS) {
        const source = this.nearestOwned(civ, light)
        if (source >= 0) {
          this.ships.push({ from: source, to: light, hue, age: 0 })
        }
      }
      return
    }
    if (ended) {
      this.embers.push({ light, hue, age: 0 })
    } else {
      this.pulses.push({ light, hue, kind: 'lose', age: 0, life: LIFE.pulse })
    }
  }

  found(civ: CivInfo): void {
    if (civ.home >= 0) {
      this.pulses.push({ light: civ.home, hue: civ.hue, kind: civ.parent >= 0 ? 'split' : 'found', age: 0, life: LIFE.found })
    }
    if (civ.parent < 0) {
      this.say(`THE ${nameOf(civ.hue)} ARISE`, civ.hue, civ.civ)
    }
  }

  ended(civ: CivInfo): void {
    if (civ.home >= 0) {
      this.embers.push({ light: civ.home, hue: civ.hue, age: 0 })
    }
    this.say(`THE ${nameOf(civ.hue)} ARE LOST`, civ.hue, civ.civ)
  }

  pattern(civ: CivInfo, name: string, kind: string, star: boolean): void {
    if (star || this.showHome) {
      this.say(patternLine(name, kind, star, civ.hue), civ.hue, civ.civ)
    }
  }

  contact(a: CivInfo, b: CivInfo): void {
    for (const c of [a, b]) {
      if (c.home >= 0) {
        this.pulses.push({ light: c.home, hue: c.hue, kind: 'meet', age: 0, life: LIFE.found })
      }
    }
    this.say(`THE ${nameOf(a.hue)} MEET THE ${nameOf(b.hue)}`, a.hue, a.civ)
  }

  probeFade(light: number, hue: number): void {
    this.fades.push({ light, hue, age: 0 })
  }

  split(_parent: CivInfo, child: CivInfo | undefined): void {
    if (child !== undefined && child.home >= 0) {
      this.pulses.push({ light: child.home, hue: child.hue, kind: 'split', age: 0, life: LIFE.found })
    }
  }
}
