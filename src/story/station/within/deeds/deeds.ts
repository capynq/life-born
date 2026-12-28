import { clamp } from '../../../base/math'
import type { Spot } from '../../plans/plan'
import { roomAt } from '../folk/dwellers'
import type { RoomName } from '../rooms.constants'
import type { Dweller } from '../folk/dweller'
import { MEETS } from '../folk/folk.constants'
import type { Dwellers } from '../folk/dwellers'
import { Ball } from '../../ball/ball'
import type { Breach } from '../../breach/breach'
import { HOLE, PLIGHT, REACHES } from '../../breach/breach.constants'
import { GARDEN, LANTERNS, LEAK, REACH, SWITCHES, VISTA, type Deed } from './deeds.constants'
import { newHome, type HomeKept } from './kept'
import { PLACES } from '../places.constants'

/* `under`: so much hangs over it by now, in cells, that its key has to stand higher. `off`: how near it was when it was last looked for. */
export interface ToDo extends Spot { job: Deed; under?: number; off?: number }

/* Which way he faces, and what is looked for about him: things so far off as well, or one kind alone. */
export interface Seek { left?: boolean; reach?: number; only?: string }

const FLOOR = 44
/* The top of the table, before it is on the wall. */
const TOP: Spot = { x: (PLACES.table.x0 + PLACES.table.x1) / 2, y: PLACES.table.y }
/* What the bad night has for his hand goes before all else. */
const URGENT: ReadonlySet<string> = new Set<Deed>(['slab', 'haul'])
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

/* What he can do in the rooms, and what comes of it. Most of it is still so when he comes again. */
export class Deeds {
  readonly ball: Ball
  /* What the rock has done to them, and what there is to do about it. */
  breach: Breach | null = null
  /* He has a ripe one with him. */
  fruit = false
  /* He has spoken to one of them: he knows how that is done. */
  met = false
  /* How far the garden seems to be, how long it is watered yet. */
  grown: number
  pours = 0
  /* How far the window has turned on to the next world, 0 to 1, and how the wheel stands. */
  turns = 1
  wheel = 0
  /* How far the pipe is closed, and whether a flame is on it now. */
  shut: number
  burns = false
  /* How long since the last lantern was hung. */
  hung = Infinity
  /* He asked for more while the water still ran or the window still turned: it is done as soon as that is over, if his hand would still do just that. */
  private next: ToDo | null = null
  private readonly live: { [K in Deed]?: ToDo } = {}
  private readonly found: ToDo[] = []

  /* `saves`: told once there is something to keep. */
  constructor(readonly kept: HomeKept = newHome(), private readonly folk: Dwellers, private readonly saves: (k: HomeKept) => void, calm = false) {
    this.ball = new Ball(folk, calm)
    this.grown = kept.grown
    this.shut = kept.whole ? 1 : 0
  }

  get lanterns(): number {
    return Math.min(LANTERNS.most, LANTERNS.first + this.kept.gave)
  }

  /* `left`: he faces that way. */
  step(dt: number, him: Spot | null, left = false): void {
    this.pours = Math.max(0, this.pours - dt)
    this.hung += dt
    if (this.pours < GARDEN.pourS * 0.6) {
      this.grown += clamp((this.kept.grown - this.grown), -dt / GARDEN.growS, dt / GARDEN.growS)
    }
    if (this.turns < 1) {
      this.turns = Math.min(1, this.turns + dt / VISTA.turnS)
      this.wheel += dt * VISTA.spins * Math.sin(this.turns * Math.PI)
    }
    this.goesOn(him, left)
  }

  private goesOn(him: Spot | null, left: boolean): void {
    const { next } = this
    if (next === null || (next.job === 'wheel' ? this.turns < 1 : this.pours > 0)) {
      return
    }
    this.next = null
    const now = him === null ? null : this.near(him, { left })
    if (him !== null && now !== null && now.job === next.job && now.x === next.x) {
      this.does(now, him)
    }
  }

  /* All there is to do now. */
  get all(): readonly ToDo[] {
    const { found, ball, kept } = this
    found.length = 0
    const night = this.breach?.open === true
    if (night) {
      this.nightly()
    }
    for (const at of SWITCHES) {
      if (night && at.room === 'living') {
        continue
      }
      found.push(this.of('lamp', at.x, at.y, at.room))
    }
    if (!night && kept.grown < GARDEN.steps) {
      found.push(this.of('water', GARDEN.x, GARDEN.hand))
    } else if (!night && !this.fruit) {
      found.push(this.of('pick', GARDEN.x, GARDEN.hand))
    }
    found.push(this.of('wheel', PLACES.wheel.x, PLACES.wheel.y))
    /* While the wind has it, it is not to be caught. */
    if (ball.his || (ball.lost === 0 && !(this.breach?.phase === 'blows' && roomAt(ball.x) === 'living'))) {
      found.push(this.of(ball.his ? 'drop' : 'ball', ball.x, ball.y))
    }
    if (this.shut < 1) {
      found.push(this.of('leak', LEAK.x, LEAK.y))
    }
    for (const q of this.folk.all) {
      if (q.awake && q.eats <= 0 && q.led === null && !(night && roomAt(q.x) === 'living')) {
        found.push(this.of(this.fruit ? 'give' : 'greet', q.x + q.aside, q.y - 10, q.id, q.asks * MEETS.bubble))
      }
    }
    return found
  }

  /* What the bad night has for his flame and for his hand. */
  private nightly(): void {
    const { found, breach } = this
    found.push(this.of('hole', HOLE.x, HOLE.y))
    if (breach?.ready === false) {
      found.push(this.of('slab', TOP.x, TOP.y))
    }
    if (breach?.plight.hangs === true) {
      found.push(this.of('haul', PLIGHT.rail.x, PLIGHT.rail.y + 8))
    }
  }

  /* One of each kind and place is kept, so that asking makes nothing new. */
  private of(job: Deed, x: number, y: number, of: string | number = '', under = 0): ToDo {
    const live = this.live as Record<string, ToDo>
    const k = (live[`${job}${of}`] ??= { job, x, y, under })
    k.under = under
    k.x = x
    k.y = y
    return k
  }

  private static reach({ job }: ToDo): number {
    return job === 'hole' ? REACHES.far : job === 'haul' ? PLIGHT.reach : job === 'ball' ? REACH.ball : job === 'greet' || job === 'give' ? REACH.greet : REACH.hand
  }

  /* By the hole he has the top in reach too, wherever the table stands, and no ball. */
  private within(k: ToDo, m: Spot, reach = Deeds.reach(k)): boolean {
    const by = this.breach?.near(m) === true
    return (by && k.job === 'slab') || (far(k, m) < reach && !(by && k.job === 'ball'))
  }

  /* How near it is to him: by the column, for one thing hangs high and another stands low. */
  private static off(k: ToDo, m: Spot, left: boolean): number {
    const ahead = (k.x - m.x) * (left ? -1 : 1)
    return (k.job === 'ball' ? far(k, m) : Math.abs(ahead)) - (k.job === 'haul' ? PLIGHT.first : k.job === 'slab' ? PLIGHT.first / 2 : ahead > -REACH.before ? REACH.faces : 0)
  }

  /* What his hand does here: the nearest, be it a thing or one of them. The pipe is for the flame, and nobody is greeted from afar. */
  near(m: Spot, { left = false, reach, only }: Seek = {}): ToDo | null {
    let best: ToDo | null = null
    let least = Infinity
    for (const k of this.all) {
      /* With the ball in it his hand does nothing but lay that down. */
      if (only === undefined && (k.job === 'drop' || (this.ball.his && !URGENT.has(k.job)))) {
        continue
      }
      if (only === undefined ? k.job === 'leak' || k.job === 'hole' || (reach !== undefined && k.job === 'greet') : k.job !== only) {
        continue
      }
      const off = Deeds.off(k, m, left)
      k.off = off
      if (off < least && this.within(k, m, reach)) {
        best = k
        least = off
      }
    }
    return best ?? (only === undefined && reach === undefined && this.ball.his ? this.that('drop', this.ball) : null)
  }

  over(at: Spot): ToDo | undefined {
    let best: ToDo | undefined
    let least = 1
    for (const k of this.all) {
      if (k.job === 'drop') {
        continue
      }
      const share = far(k, at) / (k.job === 'ball' ? REACH.catches : REACH.point)
      if (share < least) {
        best = k
        least = share
      }
    }
    return best
  }

  /* What he took hold of there, wherever it has gone since: the ball and the people do not wait for him. */
  that(job: Deed, at: Spot): ToDo | null {
    let best: ToDo | null = null
    let least: number = job === 'ball' ? Infinity : REACH.point
    for (const k of this.all) {
      if (k.job === job && far(k, at) < least) {
        best = k
        least = far(k, at)
      }
    }
    return best
  }

  reaches(k: ToDo, m: Spot): boolean {
    return this.within(k, m)
  }

  /* Where he stands for it. */
  static stand({ job, x, y }: ToDo): Spot {
    return job === 'ball' ? { x, y } : { x: x + (job === 'water' || job === 'pick' ? -12 : job === 'greet' || job === 'give' ? -13 : 0), y: FLOOR }
  }

  /* True if it came to something. */
  does(k: ToDo, him: Spot): boolean {
    const { kept } = this
    this.next = null
    switch (k.job) {
      case 'lamp': this.lamp(k.x === SWITCHES[0].x ? 'living' : 'bridge'); return true
      case 'water':
        if (this.pours > 0) {
          this.next = k
          return false
        }
        this.pours = GARDEN.pourS
        kept.grown++
        if (kept.breach !== undefined) {
          kept.breach.limp = false
        }
        this.folk.cheer(k, kept.grown === GARDEN.steps ? 40 : 0)
        break
      case 'pick':
        this.fruit = true
        kept.grown = GARDEN.steps - 1
        break
      case 'give': this.gives(this.folk.near(k, 6)); break
      case 'greet': this.greets(this.folk.near(k, 6), him); return true
      case 'wheel':
        if (this.turns < 1) {
          this.next = k
          return false
        }
        this.turns = 0
        kept.world++
        break
      case 'ball': this.ball.take(); return true
      case 'drop': this.ball.drops(); return true
      case 'slab':
        this.ball.drops()
        this.breach?.slaps()
        return true
      case 'haul':
        this.ball.drops()
        this.breach?.plight.helped()
        return true
      case 'hole':
      case 'leak': return false
    }
    this.saves(kept)
    return true
  }

  /* Out, or lit again: by him, or by one who lives there. */
  lamp(room: RoomName): void {
    const { kept } = this
    kept.out = kept.out.includes(room) ? kept.out.filter((k) => k !== room) : [...kept.out, room]
    this.saves(kept)
  }

  private gives(q: Dweller | null): void {
    if (q !== null) {
      this.fruit = false
      this.kept.gave++
      this.hung = 0
      q.gets()
    }
  }

  /* He lifts a hand, and shows what he would like. */
  private greets(q: Dweller | null, him: Spot): void {
    if (q !== null) {
      this.met = true
      q.waves = MEETS.waveS
      q.shows = MEETS.showS
      if (q.want.sits === 0 && q.there) {
        q.left = him.x < q.x
      }
    }
  }

  leaks(m: Spot): boolean {
    return this.shut < 1 && far(LEAK, m) < REACH.hand + 4
  }

  /* His flame on the pipe, as long as he holds it there. True while he does. */
  welds(dt: number, on: boolean, m: Spot): boolean {
    this.burns = on && this.leaks(m)
    if (this.burns) {
      this.shut = Math.min(1, this.shut + dt / LEAK.closeS)
      if (this.shut === 1) {
        this.kept.whole = true
        this.saves(this.kept)
        this.folk.cheer(LEAK, 90)
      }
    }
    return this.burns
  }
}
