import { clamp } from '../../base/math'
import type { Lies } from '../loads/lying'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { about } from './boxes'
import { FED, type Fault } from './faultPlan'
import type { Faults } from './faults'
import { SOCKET, TRAIL } from './faults.constants'
import { wayTo } from './look/trail'

/* The cells that lie about in a dead station, the boxes that want them, and what waits in its lock. */
export class Cells {
  /* How long a hungry box still swells since he asked it. */
  askedS = 0
  private readonly taken: number[] = []
  /* What the cell on its way from his hand is for. */
  private feeds: Fault | null = null

  /* Where the points go just now, and how much one sees of them. */
  leads: { box: Fault | null; to: Spot | null; way: readonly Spot[]; a: number } = { box: null, to: null, way: [], a: 0 }
  /* What was in the safe is on his cord. */
  private lifted = false

  constructor(private readonly of: Faults) {}

  /* It is still in the safe. */
  get waits(): boolean {
    return !this.lifted && !this.of.at.got.includes(this.of.broken.lock.holds)
  }

  /* He has it out of the safe, and its light goes with him. */
  lifts(): void {
    this.lifted = true
    this.of.glimmers()
  }

  /* While he stands by an empty box and has no cell, a way leads from it to the nearest one. */
  step(dt: number, { middle }: Walker): void {
    this.askedS = Math.max(0, this.askedS - dt)
    const box = this.taken.length > 0 ? null : this.hungry(middle, SOCKET.near)
    const cell = box === null ? null : this.nearest(box.at)
    if (box !== null && cell !== null && (this.leads.to !== cell || this.leads.box !== box)) {
      this.leads = { box, to: cell, way: wayTo(this.of.laid.plan, box.at, cell), a: this.leads.a }
    }
    this.leads.a = clamp(this.leads.a + (cell === null ? -dt : dt) / TRAIL.eases)
  }

  /* The nearest cell that can be come by from there. */
  private nearest(from: Spot): Spot | null {
    const { of: { broken: { cells }, at: { kept }, door } } = this
    const near = cells.filter((c, n) => !kept.used.includes(n) && (door === null || door.open || from.x < door.box.x0 === c.x < door.box.x0))
    return near.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0] ?? null
  }

  /* What lies there for him: the cells he has not taken, and what is in the lock once that is open. */
  get lies(): readonly Lies[] {
    const { taken, of: { broken: { cells, lock }, at: { kept }, lid } } = this
    const all: Lies[] = cells.map((c, n) => ({ load: 'cell' as const, ...c, n })).filter(({ n }) => !taken.includes(n) && !kept.used.includes(n))
    return lid < 1 || !this.waits ? all : [...all, { load: lock.holds, ...lock.at, rests: true }]
  }

  /* He has that cell on his cord. */
  takes(n: number): void {
    this.taken.push(n)
  }

  /* An empty box that wants a cell, so near a place. */
  hungry({ x, y }: Spot, r: number = SOCKET.reach): Fault | null {
    const near = this.of.broken.faults.filter((k) => FED.has(k.is) && !this.of.mended(k) && k !== this.feeds && !(k.is === 'door' && this.of.door?.fed === true) && Math.hypot(k.at.x - x, k.at.y - y) < r && this.sees(k, x))
    return near.sort((a, b) => Math.hypot(a.at.x - x, a.at.y - y) - Math.hypot(b.at.x - x, b.at.y - y))[0] ?? null
  }

  /* The box of a shut door is not reached from behind a wall. */
  private sees({ at }: Fault, x: number): boolean {
    const { door } = this.of
    return door === null || door.open || at.x < door.box.x0 === x < door.box.x0
  }

  /* A cell goes from his hand to where it is wanted. */
  feed(k: Fault): void {
    this.feeds = k
  }

  /* It is in its box. */
  seated(): void {
    const { feeds, taken } = this
    const n = taken.shift()
    if (n !== undefined) {
      this.of.at.kept.used.push(n)
    }
    this.feeds = null
    if (feeds !== null) {
      this.of.motes.sparks(feeds.at, 8, 26)
      this.of.mend(feeds)
      this.of.relays(about(feeds.at, 20))
    }
  }

  /* He has nothing for it: it only swells once and tells what it wants. */
  asks(at: Spot): boolean {
    const near = this.hungry(at)
    this.askedS = near === null ? this.askedS : SOCKET.asks
    return near !== null
  }

  /* Whatever else can put life into a thing begins here: a spark that falls near what starves does what a cell does. True when it took it. */
  wake(at: Spot): boolean {
    const k = this.hungry(at)
    if (k !== null) {
      this.of.mend(k)
      this.of.motes.sparks(k.at, 8, 26)
    }
    return k !== null
  }
}
