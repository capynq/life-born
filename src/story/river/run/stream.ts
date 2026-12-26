import { clamp } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { bankAt } from '../keep/course'
import type { Brush } from './brush'
import { notchesAt } from './cut'
import type { Drain } from './drain'
import { Hollow } from './hollow'
import { hollowAt } from './shore'
import { HOLLOW, RUN } from '../river.constants'
import type { Wets } from './soak'

/* A place of its way, how steeply it falls there, and how low its bed was cut. */
export interface Bend extends Cell {
  fall: number
  bed?: number
}

/* So many places back its fall is felt. */
const FALLS = 5

/* What a stream runs over. */
export interface Bed {
  drain: Drain
  brush: Brush
  soak: Wets
}

/* A lake that a stream runs out of. */
interface Source {
  readonly beyond: Uint8Array
  isBy(o: number): boolean
  bed(o: number, floor: number): number
}

/* Water that runs: its head goes down the ground as the ground goes, follows a furrow where one is laid for it, fills what lies in its way, and ends in the sea or where its water does. */
export class Stream {
  readonly way: Bend[] = []
  /* How much water waits behind its head. */
  water = 0
  /* It has come to the sea, or out of sight. */
  over = false
  /* Its head as it is now, and which way it goes. */
  readonly head: Cell
  vx = 0
  vy = 0
  speed = 0
  long = 0
  /* Drops owed to the air. */
  spray = 0
  hollow: { is: Hollow; high: number; out: Cell } | null = null
  readonly pools: Hollow[] = []
  /* Where its way begins anew behind a hollow. */
  readonly breaks: number[] = []
  /* The most of a lake that came down it, 0 to 1. */
  flood = 0
  /* All of it is written down. */
  told = ''
  private due = 0
  /* How far along a furrow it is, or null where it finds its own way. */
  private along: number | null = null
  private used = 0
  /* Her fire burns before it: it stays behind her and goes where she goes. */
  led = false

  /* The way out of the hills of its lake, which it takes before it finds its own. */
  trail: Cell[] = []
  /* The lake it runs out of: no water stands about that. */
  source: Source | null
  /* It has come over dry land: one that begins in another water does not end there. */
  private dry = false

  /* How high its spring lies, and how low its bed has come from there. */
  private readonly rise: number
  private low: number

  constructor(private bed: Bed, readonly spring: Cell, source: Source | null = null) {
    this.source = source
    this.head = { col: spring.col, row: spring.row }
    this.rise = this.floor
    this.low = this.bedAt(this.cell, bed.brush.g.floor)
    this.lay()
  }

  private get floor(): number {
    const { g } = this.bed.brush
    return g.floor[this.cell]
  }

  private get cell(): number {
    const { g } = this.bed.brush
    return Math.round(this.head.row) * g.w + Math.round(this.head.col)
  }

  get runs(): boolean {
    return !this.over && this.water > 0
  }

  step(dt: number, track: readonly Cell[]): void {
    if (!this.runs) {
      this.speed = 0
      return
    }
    if (this.hollow !== null) {
      this.fill(dt, this.hollow)
      return
    }
    const furrow = this.leaves() ?? this.follow(track)
    if (furrow === null && this.led) {
      this.speed = 0
      return
    }
    const to = furrow ?? this.downhill()
    if (to === null) {
      this.over = true
      return
    }
    const dx = to.col - this.head.col
    const dy = (to.row - this.head.row) / FORE
    const d = Math.hypot(dx, dy) || 1
    const ease = 1 - Math.exp(-dt * RUN.turn * Math.max(1, this.speed / RUN.pace))
    this.vx += (dx / d - this.vx) * ease
    this.vy += (dy / d - this.vy) * ease
    const n = Math.hypot(this.vx, this.vy) || 1
    const fall = this.way.at(-1)?.fall ?? 0
    this.speed = clamp(RUN.pace + fall * RUN.steep + Math.min(1, this.water / RUN.strong) * RUN.press, RUN.pace * 0.6, RUN.most)
    for (let left = this.speed * dt; left > 0 && this.runs; left -= 1) {
      const step = Math.min(1, left)
      this.head.col += (this.vx / n) * step
      this.head.row += (this.vy / n) * step * FORE
      this.long += step
      this.due += step
      if (this.due >= 1) {
        this.due -= 1
        this.lay()
      }
    }
  }

  /* The ground was made anew under it: all of its water comes back at once. */
  renew(bed: Bed): void {
    this.bed = bed
    this.pools.splice(0).forEach(({ cells, level, full }) => {
      const is = new Hollow(bed.brush, cells, full)
      is.to(level, bed.soak)
      this.pools.push(is)
    })
    if (this.hollow !== null) {
      this.hollow.is = this.pools[this.pools.length - 1]
    }
    this.cuts(this.rise)
    this.wets(this.way.length)
  }

  /* All of its bed is cut anew from its spring on, whose water stands so high by now, as far as that is lower than it was. */
  cuts(high: number, least = this.way.length): void {
    const { brush } = this.bed
    const { floor, w } = brush.g
    let low = high
    let leg = 0
    for (let k = 0; k < this.way.length; k++) {
      const at = this.way[k]
      if (k === this.breaks[leg]) {
        low = this.pools[leg++].full
      }
      low = Math.min(low, this.bedAt(Math.round(at.row) * w + Math.round(at.col), floor))
      if (k >= least && at.bed !== undefined && at.bed <= low) {
        return
      }
      at.bed = low
      brush.cut({ at, back: this.way[Math.max(0, k - RUN.back)], low, r: bankAt(k, this.flood) + 1 }, k < least)
    }
    this.low = low
  }

  /* Its lake has run out: what that left lower than the bed beside its way fills with its water. */
  brims(): void {
    const { brush } = this.bed
    const lay = this.source?.beyond
    this.way.forEach((at, k) => {
      const { bed } = at
      if (lay !== undefined && bed !== undefined) {
        notchesAt(brush.g, { at, low: bed, r: bankAt(k, this.flood) + 1 }, lay, (o, d) => brush.pool(o, bed, d))
      }
    })
  }

  private bedAt(o: number, floor: ArrayLike<number>): number {
    return this.source?.bed(o, floor[o]) ?? floor[o]
  }

  /* The first cells of its way are wet anew. */
  wets(many: number): void {
    const { soak, brush: { g } } = this.bed
    this.way.slice(0, many).forEach(({ col, row }, k) => soak.seed(Math.round(row) * g.w + Math.round(col), bankAt(k, this.flood)))
  }

  /* Straight to a place at once. */
  reach(to: Cell): void {
    const { head } = this
    const x = to.col - head.col
    const y = (to.row - head.row) / FORE
    const n = Math.ceil(Math.hypot(x, y))
    this.vx = x / (n || 1)
    this.vy = y / (n || 1)
    for (let k = 0; k < n; k++) {
      head.col += x / n
      head.row += (y / n) * FORE
      this.long++
      this.lay()
    }
  }

  /* A cell further: its bed is wet from here on. */
  private lay(): void {
    const { g } = this.bed.brush
    const { head, long, way } = this
    if (head.col < 3 || head.row < 3 || head.col > g.w - 4 || head.row > g.rows - 4) {
      this.over = true
      return
    }
    const o = this.cell
    const sea = this.bed.brush.isSea(o)
    if (sea && this.dry) {
      this.over = true
      return
    }
    this.dry ||= !sea
    this.low = Math.min(this.low, this.bedAt(o, g.floor))
    this.bed.brush.cut({ at: head, back: way[way.length - RUN.back] ?? head, low: this.low, r: bankAt(long, this.flood) + 1 })
    const back = way[way.length - 1 - FALLS]
    const fall = back === undefined ? 0 : Math.max(0, (g.floor[Math.round(back.row) * g.w + Math.round(back.col)] - g.floor[o]) / 2)
    way.push({ col: head.col, row: head.row, fall, bed: this.low })
    this.flood = Math.max(this.flood, Math.min(1, this.water / RUN.lake))
    this.water -= RUN.cost
    this.bed.soak.seed(o, bankAt(long, this.flood))
  }

  /* Down as the ground lies: a few squares ahead, or into a hollow first. */
  private downhill(): Cell | null {
    const { drain } = this.bed
    let k = drain.at(this.head)
    if (drain.next[k] === k) {
      return null
    }
    if (drain.full[k] - this.floor >= HOLLOW.deep + 1 && this.sinks(k)) {
      return this.head
    }
    for (let q = 0; q < RUN.ahead; q++) {
      k = drain.next[k]
    }
    return drain.cell(k)
  }

  private sinks(from: number): boolean {
    const { drain, brush } = this.bed
    const to = this.brimful(Math.floor(drain.full[from]) - 1)
    if (to === null) {
      return false
    }
    let k = from
    while (drain.next[k] !== k && drain.full[drain.next[k]] >= drain.full[from] - 0.001) {
      k = drain.next[k]
    }
    const is = new Hollow(brush, to.cells, to.level)
    this.pools.push(is)
    this.hollow = { is, high: is.level, out: drain.cell(drain.next[k]) }
    return true
  }

  /* The hollow about its head as high as it holds water: the ground is uneven, so its brim may lie a little lower than was thought. */
  private brimful(most: number): { cells: Int32Array; level: number } | null {
    const { drain, brush: { g: { w, rows, floor }, old } } = this.bed
    for (let level = most; level > most - HOLLOW.brims && level - this.floor >= HOLLOW.deep; level--) {
      /* What it has wetted itself on its way is no shore. */
      const cells = hollowAt({ w, rows, floor, wet: old }, this.cell, level)
      if (cells.length >= 60 && cells.length < HOLLOW.most && !cells.some((o) => drain.isOff(o) || this.source?.isBy(o) === true)) {
        return { cells, level }
      }
    }
    return null
  }

  private fill(dt: number, hollow: { is: Hollow; high: number; out: Cell }): void {
    const { is } = hollow
    const all = is.cells.length
    const rise = (dt * HOLLOW.rate * is.deep) / Math.max(all, HOLLOW.rate)
    hollow.high = Math.min(is.full, hollow.high + rise)
    this.water -= (rise / is.deep) * all * HOLLOW.cost
    this.speed = 0
    if (Math.floor(hollow.high) > is.level) {
      is.to(Math.floor(hollow.high), this.bed.soak)
    }
    if (hollow.high >= is.full) {
      this.hollow = null
      this.breaks.push(this.way.length)
      this.low = is.full
      Object.assign(this.head, hollow.out)
      this.lay()
    }
  }

  private leaves(): Cell | null {
    while (this.trail.length > 0 && Math.hypot(this.trail[0].col - this.head.col, (this.trail[0].row - this.head.row) / FORE) < RUN.near) {
      this.trail.shift()
    }
    return this.trail[0] ?? null
  }

  /* Along the furrow from the place of it that is nearest, as long as it does not climb. */
  private follow(track: readonly Cell[]): Cell | null {
    const { g } = this.bed.brush
    const near = (k: Cell): number => Math.hypot(k.col - this.head.col, (k.row - this.head.row) / FORE)
    if (this.along === null) {
      let best = -1
      track.forEach((k, i) => {
        best = i >= this.used && near(k) < RUN.track ? i : best
      })
      this.along = best < 0 ? null : best
    }
    if (this.along === null) {
      return null
    }
    while (this.along < track.length && near(track[this.along]) < RUN.near) {
      this.along++
    }
    this.used = this.along
    const to = track[this.along]
    if (to === undefined || near(to) > RUN.track * 3 || g.floor[Math.round(to.row) * g.w + Math.round(to.col)] > Math.max(this.floor, this.rise) + RUN.climb) {
      this.along = null
      return null
    }
    return to
  }
}
