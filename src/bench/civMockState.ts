import type { CivEvent, MockData } from './civMockData'

/* The civ map's truth at a game time, folded from the event file: the `owner` rows give each light's civ, `found` the home light, `patternStart`, `patternPhase` and `patternEnd` each civ's star pattern, `ended` its end. Seeking backward rebuilds from the first row; the sink hears the rows only while time runs forward. */

export interface CivInfo {
  civ: number
  hue: number
  home: number
  born: number
  ended: number
  parent: number
  pattern: string
  phase: number
  lights: number
}

export interface Sink {
  owner(light: number, civ: number, from: number, ended: boolean): void
  found(civ: CivInfo): void
  ended(civ: CivInfo): void
  pattern(civ: CivInfo, name: string, kind: string, star: boolean): void
  contact(a: CivInfo, b: CivInfo): void
  split(parent: CivInfo, child: CivInfo | undefined): void
  probeFade(light: number, hue: number): void
}

export interface Flight {
  from: number
  to: number
  hue: number
  t0: number
  t1: number
}

const UNMARKED_S = 10

export class CivState {
  readonly flights = new Map<string, Flight>()
  private readonly arrivals = new Map<string, number>()
  readonly owner: Int32Array
  readonly mark: Int32Array
  readonly markHue: Int32Array
  readonly civs = new Map<number, CivInfo>()
  skipped = 0
  private cursor = 0
  private time = -Infinity

  constructor(
    private readonly data: MockData,
    private readonly indexOfSys: Map<number, number>,
    count: number,
  ) {
    this.owner = new Int32Array(count).fill(-1)
    this.mark = new Int32Array(count).fill(-1)
    this.markHue = new Int32Array(count)
    for (const e of data.events) {
      if (e.kind === 'probeMark') {
        const key = this.flightKey(e)
        if (!this.arrivals.has(key)) {
          this.arrivals.set(key, e.t)
        }
      }
    }
  }

  private flightKey(row: CivEvent): string {
    return `${row.civ}:${this.lightOf(row, 'from', 'fromSys')}:${this.lightOf(row, 'to', 'toSys')}`
  }

  reset(): void {
    this.owner.fill(-1)
    this.mark.fill(-1)
    this.flights.clear()
    this.civs.clear()
    this.cursor = 0
    this.time = -Infinity
    this.skipped = 0
  }

  get now(): number {
    return this.time
  }

  private civ(row: CivEvent): CivInfo {
    let info = this.civs.get(row.civ)
    if (info === undefined) {
      info = { civ: row.civ, hue: row.hue, home: -1, born: row.t, ended: -1, parent: -1, pattern: '', phase: 0, lights: 0 }
      this.civs.set(row.civ, info)
    }
    return info
  }

  advance(t: number, sink: Sink | null): void {
    if (t < this.time) {
      this.reset()
    }
    const events = this.data.events
    while (this.cursor < events.length && events[this.cursor].t <= t) {
      this.apply(events[this.cursor++], sink)
    }
    this.time = t
  }

  private lightOf(row: CivEvent, ...fields: string[]): number {
    for (const field of [...fields, 'sys']) {
      const sys = row[field]
      if (typeof sys === 'number') {
        return this.indexOfSys.get(sys) ?? -1
      }
    }
    return -1
  }

  private apply(row: CivEvent, sink: Sink | null): void {
    switch (row.kind) {
      case 'found': {
        const info = this.civ(row)
        info.parent = Number(row.parent)
        info.born = row.t
        info.home = this.indexOfSys.get(Number(row.sys)) ?? -1
        sink?.found(info)
        return
      }
      case 'owner': {
        const light = this.indexOfSys.get(Number(row.sys))
        if (light === undefined) {
          this.skipped++
          return
        }
        const from = this.owner[light]
        if (from >= 0) {
          const old = this.civs.get(from)
          if (old !== undefined) {
            old.lights--
          }
        }
        this.owner[light] = row.civ
        if (row.civ >= 0) {
          this.civ(row).lights++
        }
        const was = from >= 0 ? this.civs.get(from) : undefined
        sink?.owner(light, row.civ, from, was !== undefined && was.ended >= 0)
        return
      }
      case 'ended': {
        const info = this.civ(row)
        info.ended = row.t
        info.pattern = ''
        sink?.ended(info)
        return
      }
      case 'patternStart':
      case 'patternPhase':
      case 'patternEnd': {
        const info = this.civ(row)
        const star = Number(row.star) === 1
        if (star) {
          info.pattern = row.kind === 'patternEnd' ? '' : String(row.pattern)
          info.phase = row.kind === 'patternPhase' ? 1 : 0
        }
        sink?.pattern(info, String(row.pattern), row.kind, star)
        return
      }
      case 'contact': {
        const other = this.civs.get(Number(row.other))
        if (other !== undefined) {
          sink?.contact(this.civ(row), other)
        }
        return
      }
      case 'split':
        sink?.split(this.civ(row), this.civs.get(Number(row.child)))
        return
      case 'probeLaunch': {
        const from = this.lightOf(row, 'from', 'fromSys')
        const to = this.lightOf(row, 'to', 'toSys')
        if (from >= 0 && to >= 0) {
          const key = this.flightKey(row)
          this.flights.set(key, { from, to, hue: row.hue, t0: row.t, t1: this.arrivals.get(key) ?? row.t + UNMARKED_S })
        }
        return
      }
      case 'probeMark': {
        this.flights.delete(this.flightKey(row))
        const light = this.lightOf(row, 'to', 'toSys')
        if (light >= 0) {
          this.mark[light] = row.civ
          this.markHue[light] = row.hue
        }
        return
      }
      case 'probeFade': {
        const light = this.lightOf(row, 'to', 'toSys')
        if (light >= 0 && this.mark[light] >= 0) {
          this.mark[light] = -1
          sink?.probeFade(light, row.hue)
        }
        return
      }
      default:
    }
  }
}
