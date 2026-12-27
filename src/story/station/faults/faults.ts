import { clamp } from '../../base/math'
import type { Input } from '../../flight/input'
import type { BrokenKept } from '../kept'
import type { Flaming } from '../loads/byHand'
import type { Load } from '../loads/carry.constants'
import type { Lamp } from '../look/lights'
import { PRIZE_LIGHT } from '../look/prizes'
import type { Box, Plan, Spot } from '../plans/plan'
import type { Laid } from '../view/sheets'
import type { Walker } from '../walk/walker'
import { Crumbs } from '../weight/crumbs'
import type { Dim, Weight } from '../weight/weight.constants'
import { about, meets, wide } from './boxes'
import { Cells } from './cells'
import { StuckDoor } from './door'
import { brokenOf, type Broken, type Fault } from './faultPlan'
import { DOOR, FLAME, LIVES, SAFE_LIGHT } from './faults.constants'
import { Harms } from './harms'
import { Life } from './life'
import { Dressed } from './look/dressed'
import { layAll } from './look/fixtures'
import { Motes } from './look/motes'
import { Torch } from './torch'
import type { Hurts } from '../../hurt/hurts'
import { Unease } from '../unease/unease'

interface With {
  kept: BrokenKept
  got: readonly Load[]
  calm: boolean
  /* It costs him so much of his air. */
  airs?: (much: number) => void
  /* What blows leave on him. */
  hurts?: Hurts
  /* An act the hints show was done. */
  did(act: 'weld'): void
}

const STEPS = 8

/* All that is wrong with a dead station, what he does about it, and what comes back. */
export class Faults {
  readonly broken: Broken
  readonly laid: Dressed
  readonly motes: Motes
  readonly torch = new Torch()
  readonly door: StuckDoor | null
  t = 0
  readonly harms: Harms
  readonly cells: Cells
  readonly unease: Unease
  readonly lives: Life[]
  private readonly doors: Box[]
  private readonly gloom: Dim[]
  readonly parts: { box: Box; now: Weight }[]
  private lockS: number
  private readonly lays = this.laying()
  walker: Walker | null = null
  /* What lies about in the room whose drive starves. */
  crumbs: Crumbs | null = null

  constructor(base: Laid, readonly at: With) {
    const { plan } = base
    const { kept, calm } = at
    this.broken = brokenOf(plan, kept.seed)
    const { faults, dead, lock } = this.broken
    this.motes = new Motes(calm)
    this.lives = dead.filter(({ room }) => this.whole(room)).map((k) => new Life(k, 1e3))
    this.lockS = this.livesIn(lock.room) === null ? 0 : 1e3
    const stuck = faults.find((k) => k.is === 'door')
    this.door = stuck === undefined ? null : new StuckDoor(stuck.box, this.mended(stuck))
    this.doors = plan.doors.filter((d) => stuck === undefined || d !== stuck.box || this.mended(stuck))
    this.gloom = dead.filter(({ room }) => this.livesIn(room) === null).map(({ room, lamps }) => this.dimOf(plan, room, lamps))
    this.parts = faults.filter((k) => k.is === 'weight').map((k) => ({ box: k.box, now: this.mended(k) ? 'full' : 'none' }))
    this.laid = new Dressed(base, { ...plan, doors: this.doors, gloom: this.gloom, weighs: { ...plan.weighs, parts: this.parts } })
    this.harms = new Harms(this)
    this.cells = new Cells(this)
    this.unease = new Unease({ seed: kept.seed, kind: plan.kind, calm, rooms: plan.rooms, motes: this.motes, dead: () => this.gloom.map((d) => d.room) })
  }

  /* Only what starves has a lamp that still tries to burn. */
  private dimOf({ rooms }: Plan, room: number, lamps: readonly Spot[]): Dim {
    const is = this.broken.faults.find((k) => k.room === room && k.is !== 'door')?.is
    return { room: rooms[room], ...(is === 'lamp' ? { lamp: lamps[lamps.length - 1] } : {}), ...(is === 'air' ? { airless: true } : {}) }
  }

  bears(w: Walker): void {
    this.walker = w
    this.crumbs = this.parts.length === 0 ? null : new Crumbs(this.parts[0].box, w.on, this.parts[0].now)
  }

  mended = (k: Fault): boolean => this.at.kept.mended.includes(this.broken.faults.indexOf(k))

  private whole(room: number): boolean {
    return this.broken.faults.every((k) => k.room !== room || k.is === 'door' || this.mended(k))
  }

  livesIn(room: number): Life | null {
    return this.lives.find((k) => k.dead.room === room) ?? null
  }

  /* He is about to step out: its rooms are laid as they are, if they are painted, and whatever is left of that is done at once. */
  begins(): void {
    while (this.laid.ready && this.lays.next().done !== true) {
      /* Each step lays one room. */
    }
  }

  /* The same a room a step, before he comes. */
  *readies(): Generator<void> {
    while (this.lays.next().done !== true) {
      yield
    }
  }

  private *laying(): Generator<void> {
    const { laid, broken: { dead }, laid: { plan: { rooms } } } = this
    if (!laid.dress()) {
      return
    }
    yield
    for (const r of rooms) {
      this.relays(wide(r, LIVES.pad.x, LIVES.pad.y))
      yield
    }
    for (const { room } of dead) {
      this.shines(room)
      yield
    }
  }

  /* One piece of the wall as it is now. */
  relays(at: Box): void {
    const { broken, mended, door, lid } = this
    this.laid.again(at, (p) => layAll(p, { broken, mended, slab: door?.f ?? 1, lid, frost: (k) => this.livesIn(k.room)?.frost ?? 1 }), this.lampsIn(at))
  }

  private lampsIn(at: Box): Lamp[] {
    const { rooms } = this.laid.plan
    const { at: lock } = this.broken.lock
    const light = meets(about(lock, SAFE_LIGHT.r), at) ? this.prizeLight : null
    return [...this.lives.filter((k) => meets(rooms[k.dead.room], at)).flatMap((k) => k.lamps), ...(light === null ? [] : [light])]
  }

  /* What waits in the open safe lights the wall about it, until he has it. */
  private get prizeLight(): Lamp | null {
    const { lid, cells, broken: { lock: { holds, at: { x, y } } } } = this
    return lid === 0 || !cells.waits ? null : { ...SAFE_LIGHT, x, y: y - 1, c: PRIZE_LIGHT[holds], a: SAFE_LIGHT.a * lid }
  }

  /* The wall about the safe takes up its light, or loses it. */
  glimmers(): void {
    const at = about(this.broken.lock.at, SAFE_LIGHT.r)
    this.laid.light(at, this.lampsIn(at), false)
  }

  private shines(room: number): void {
    const life = this.livesIn(room)
    if (life !== null) {
      const light = room === this.broken.lock.room ? this.prizeLight : null
      this.laid.light(wide(this.laid.plan.rooms[room], LIVES.pad.x, LIVES.pad.y), light === null ? life.lamps : [...life.lamps, light], true)
    }
  }

  step(dt: number, w: Walker): void {
    this.t += dt
    this.motes.step(dt)
    this.cells.step(dt, w)
    this.harms.step(dt, w)
    this.crumbs?.step(dt, this.parts[0].now)
    this.unease.step(dt, w)
    this.slides(dt)
    this.comes(dt)
  }

  private slides(dt: number): void {
    const { door } = this
    if (door === null || door.open) {
      return
    }
    const was = Math.round(door.f * DOOR.steps)
    const opens = door.step(dt)
    if (opens) {
      this.doors.splice(1, 0, door.box)
      this.walker?.renew(door.box.x0, door.box.x1)
      this.keep(this.broken.faults.findIndex((k) => k.is === 'door'))
    }
    if (opens || Math.round(door.f * DOOR.steps) !== was) {
      this.relays(wide(door.box, 1))
      this.motes.dust({ ...door.box, y1: door.box.y0 + 3 }, opens ? 12 : 1)
    }
  }

  /* Whatever lives comes up a little more, and in the end the safe of the last room opens. */
  private comes(dt: number): void {
    const { rooms } = this.laid.plan
    for (const life of this.lives) {
      const was = life.frost
      if (life.forS < LIVES.meltsS + life.lastS && life.step(dt)) {
        if (life.frost !== was && this.broken.faults.some((k) => k.is === 'air' && k.room === life.dead.room)) {
          this.relays(wide(rooms[life.dead.room], LIVES.pad.x, LIVES.pad.y))
        }
        this.shines(life.dead.room)
      }
    }
    const { lock } = this.broken
    if (this.livesIn(lock.room)?.all === true && this.lid < 1) {
      const was = Math.floor(this.lid * STEPS)
      this.lockS += dt
      if (Math.floor(this.lid * STEPS) !== was || this.lid === 1) {
        this.relays(about(lock.at, 26))
        this.glimmers()
      }
    }
  }

  /* How far the safe is open, 0 to 1. */
  get lid(): number {
    return clamp((this.lockS - LIVES.lockS) / LIVES.lockSlides)
  }

  private keep(n: number): void {
    const { mended } = this.at.kept
    if (!mended.includes(n)) {
      mended.push(n)
    }
  }

  /* It is mended for good, and its room lives. */
  mend(k: Fault): void {
    if (this.mended(k)) {
      return
    }
    this.keep(this.broken.faults.indexOf(k))
    if (k.is === 'door') {
      if (this.door !== null) {
        this.door.fed = true
      }
      return
    }
    const { rooms } = this.laid.plan
    const dead = this.broken.dead.find((q) => q.room === k.room)
    if (dead === undefined || !this.whole(k.room)) {
      return
    }
    this.lives.push(new Life(dead, 0))
    this.gloom.splice(this.gloom.findIndex((d) => d.room === rooms[k.room]), 1)
    const { x0, x1, y0 } = rooms[k.room]
    this.motes.dust({ x0: x0 + 6, x1: x1 - 6, y0: y0 + 1, y1: y0 + 5 }, 36)
    this.relays(wide(rooms[k.room], LIVES.pad.x, LIVES.pad.y))
    this.shines(k.room)
  }

  /* What his flame could close from where he stands, or, with `far`, what he sees that it could. */
  torn(w: Walker, far: number = FLAME.reach): Fault | null {
    return this.broken.faults.find((k) => (k.is === 'cable' || k.is === 'air') && !this.mended(k) && Torch.sees(w, k, far)) ?? null
  }

  /* What is torn under a place of the picture. */
  tornAt(at: Spot, r: number): Fault | null {
    return this.broken.faults.find((k) => (k.is === 'cable' || k.is === 'air') && !this.mended(k) && Math.hypot(k.at.x - at.x, k.at.y - at.y) < r) ?? null
  }

  /* The key of his tool is the flame's here, unless his hook is out. */
  flames(w: Walker, free: boolean): boolean {
    return free && this.torn(w) !== null
  }

  /* True while the key, or the button of his hand, is the flame's. */
  works(dt: number, input: Input, w: Walker, hand?: Flaming): boolean {
    const { torch, motes } = this
    const done = torch.step(dt, input, this.harms.stung ? null : this.torn(w), hand)
    if (torch.flame !== null) {
      w.left = torch.flame.x < w.body.x
      if (Math.floor(this.t * FLAME.sparks) !== Math.floor((this.t - dt) * FLAME.sparks)) {
        motes.sparks(torch.flame, 1, 34)
      }
    }
    if (done !== null) {
      this.mend(done)
      this.at.did('weld')
      this.relays(about(done.at, 26))
    }
    return torch.flame !== null || done !== null
  }
}
