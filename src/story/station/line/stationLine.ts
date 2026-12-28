import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import { INK, LINE as PIECE } from '../../line/line.constants'
import { Rope } from '../../line/rope'
import { Shot } from '../../line/shot'
import { fast, Swing, type End } from '../../line/swing'
import { Wrap } from '../../line/wrap'
import type { StuckDoor } from '../faults/door'
import { haul } from '../faults/haul'
import type { Lying } from '../loads/lying'
import type { Spot } from '../plans/plan'
import type { Asked, Walker } from '../walk/walker'
import { Aim, type Ringed } from './aim'
import { Bits } from './bits'
import { BITS, GRIPS, LIFTS, LINE, SAVES_S } from './line.constants'
import { LineFind, type Worn } from './find'
import { braces, drags, pushes, tugs, type Held } from './held'
import { Scrap } from './scrap'

interface With {
  walker: Walker
  input: Input
  lying: Lying
  /* A door that only his line can draw up. */
  door: StuckDoor | null
  /* What else in a room a hook can hold on to just now. */
  rails?: () => readonly Spot[] | undefined
  /* The old one of a dead station, as far as a hook finds it, and what comes of that. */
  prey?: () => Spot | null
  trips?: (from: Spot) => void
  /* What he wears. */
  gear: Worn | undefined
  calm: boolean
  /* Where the pointer lies on the station while it leads, else null. */
  points?(): Spot | null
  /* Whether a thing of that size there is in the picture. */
  sees(x: number, y: number, r: number): boolean
  /* The key is the flame's just now. */
  flames(): boolean
  did(act: 'take' | 'reel' | 'line'): void
}

/* His line out in space: he shoots it at what is ringed, hangs on it with all his speed, draws himself in or lets himself out, and flies straight on where he lets go. */
export class StationLine {
  readonly shot = new Shot()
  readonly rope = new Rope()
  readonly bits = new Bits()
  readonly scrap: Scrap
  readonly aim: Aim
  readonly find: LineFind
  held: Held | null = null
  /* It is in the stuck door, and he draws at that. */
  hauls = false
  /* His own body as the rope has it. */
  private readonly him: End = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: 1 }
  private readonly shown = { chosen: PIECE, reel: this.shot }
  private shotAt: Ringed | null = null
  private skidS = 0
  /* How he went before he moved. */
  private readonly was = { vx: 0, vy: 0 }

  constructor(private readonly at: With) {
    this.scrap = new Scrap(at.walker.on, at.calm)
    this.find = new LineFind(at.walker.on, at.gear)
    this.aim = new Aim(at.walker, this.scrap, at.lying, at.door, at.points, at.rails, at.prey)
  }

  get worn(): boolean {
    return this.at.gear?.wears(PIECE) === true
  }

  /* It as the picture beside the key shows it, or null without one. */
  get tool(): { chosen: string; reel: Shot } | null {
    return this.worn ? this.shown : null
  }

  /* Where the rope leaves his hand. */
  get hand(): Spot {
    const { walker } = this.at
    const { x, y } = walker.middle
    const far = walker.roped === null ? 3 : 13
    return { x: x + Math.sin(walker.turn) * far, y: y - Math.cos(walker.turn) * far }
  }

  /* It is wound, and the key is the line's. */
  get free(): boolean {
    return this.worn && this.shot.ready && !this.at.flames()
  }

  /* What is ringed now, or null: just what the key would take. */
  get ringed(): Ringed | null {
    return this.free ? this.aim.now : null
  }

  /* He pulls the hook out of the hull and has the line on: it winds itself up at once. */
  takes(): void {
    const { find, shot, rope, bits, at: { did } } = this
    const { bit, reel } = find
    find.take()
    rope.begin(bit)
    rope.whip(-0.5, reel, 1.6)
    shot.winds(bit)
    bits.throw(bit, -Math.PI / 2, 1.2, BITS.breaks, INK.spark)
    did('reel')
  }

  /* It may still bring him back: nobody else has to come yet. */
  get saves(): boolean {
    const { shot, aim, at: { walker } } = this
    return this.worn && walker.lostS < SAVES_S && (!shot.ready || aim.now !== null)
  }

  /* He drifts away, and it may still save him: then its key is its own. */
  get rescues(): boolean {
    const { lostS, body: { mode } } = this.at.walker
    return this.saves && (lostS > 0 || mode === 'lost')
  }

  /* The scene begins anew. */
  rest(): void {
    this.lets()
    this.shot.rest()
    this.shotAt = null
  }

  /* The flame or the drone has him: he lets go, and the reel winds on. */
  stops(dt: number): void {
    this.lets()
    this.shotAt = null
    this.shot.back()
    this.shot.step(dt, this.hand)
  }

  /* Before he moves. True while it holds: then the keys are the line's. */
  before(dt: number, { side, up }: Asked): boolean {
    const { shot, at: { input, walker } } = this
    if (!this.worn) {
      return false
    }
    if (input.took(KEYS.tool[0])) {
      this.fires(side, up)
    }
    if (input.down(KEYS.tool[0]) === 0) {
      this.lets()
      this.shotAt = null
      shot.loose()
    }
    if (this.shotAt?.is === 'scrap') {
      shot.aims(this.shotAt.piece)
    } else if (this.shotAt?.is === 'guard') {
      shot.aims(this.at.prey?.() ?? this.shotAt)
    }
    if (shot.step(dt, this.hand)) {
      this.bites()
    } else if (this.held !== null && !this.keeps()) {
      this.lets()
      shot.loose()
    }
    if (this.hauls) {
      if (!haul(dt, up, this.at.door, walker, shot.tip)) {
        this.lets()
        shot.loose()
      }
    } else if (this.held !== null) {
      this.draws(dt, this.held, side, up)
    } else {
      this.aim.step(dt, side, up)
    }
    Object.assign(this.was, { vx: walker.body.vx, vy: walker.body.vy })
    walker.roped = this.held === null || this.held.braced ? null : { x: this.held.swing.far.x, y: this.held.swing.far.y }
    return this.held !== null || this.hauls
  }

  private fires(side: number, up: number): void {
    const { shot, aim, at: { walker } } = this
    if (shot.ready) {
      aim.look(side, up)
    }
    const { now } = aim
    const m = walker.middle
    if (now === null && walker.inside) {
      shot.click()
      return
    }
    const way = aim.way(side, up)
    const led = aim.toward(m)
    const to = now ?? led ?? { x: m.x + way.x * LINE.miss, y: m.y + way.y * LINE.miss }
    if (shot.fire(m, to, now !== null)) {
      this.shotAt = now
      walker.left = led === null ? walker.left : to.x < m.x
      this.rope.begin(m)
      this.rope.whip(Math.atan2(to.y - m.y, to.x - m.x), m)
    }
  }

  private bites(): void {
    const { shot, shotAt: what, him, at: { walker, lying, did } } = this
    this.shotAt = null
    if (what === null) {
      shot.loose()
      return
    }
    const { tip } = shot
    const m = walker.middle
    this.bits.throw(tip, Math.atan2(m.y - tip.y, m.x - tip.x), 1.1, BITS.bite, INK.spark)
    if (what.is === 'load') {
      if (lying.take(what.load, tip, { x: tip.x, y: tip.y })) {
        did('take')
      }
      shot.loose()
      return
    }
    if (what.is === 'guard') {
      if (this.at.prey?.() != null) {
        this.at.trips?.(m)
        did('line')
      }
      shot.loose()
      return
    }
    if (what.is === 'grip') {
      this.hauls = true
      did('line')
      return
    }
    const prey = what.is === 'scrap' ? what.piece : null
    const braced = prey !== null && braces(walker.body.mode)
    this.body()
    him.mass = braced ? Infinity : 1
    const far = prey ?? fast(tip.x, tip.y)
    const swing = new Swing(far, him, Math.hypot(m.x - far.x, m.y - far.y))
    const wrap = prey === null ? new Wrap((x, y) => walker.on.hard(x, y), { x: tip.x, y: tip.y }, m) : null
    this.held = { what, swing, wrap, prey, braced, own: true, first: swing.long, sense: 0, side: 0, reel: 0, hard: 0 }
    tugs(swing)
    if (!braced) {
      this.gives()
      walker.rope(far)
    }
    did('line')
  }

  /* Whether there is still something to hold on to, and to hold with. */
  private keeps(): boolean {
    const { held, at: { walker } } = this
    if (held === null) {
      return false
    }
    const { mode } = walker.body
    return held.prey === null ? mode === 'air' && held.wrap?.slips !== true : !held.prey.broken && (mode === 'air' || (held.braced && braces(mode)))
  }

  /* The keys on the rope: W draws him in and S lets him out, A and D push him round. */
  private draws(dt: number, held: Held, side: number, up: number): void {
    const { him } = this
    const { swing } = held
    this.body()
    held.own &&= up === 0
    const wants = up > 0 ? LINE.in : up < 0 ? -LINE.out : held.own && swing.long > Math.max(LINE.rests, held.first * LINE.left) ? LINE.own : 0
    held.reel += (wants - held.reel) * (1 - Math.exp(-dt * LINE.eases))
    pushes(dt, held, side)
    swing.pull(dt, held.reel, this.least(held), LINE.reach)
    for (const end of [swing.far, him]) {
      const v = Math.hypot(end.vx, end.vy)
      if (v > LINE.most) {
        end.vx *= LINE.most / v
        end.vy *= LINE.most / v
      }
    }
    if (held.braced) {
      this.strains(dt, held)
      return
    }
    this.gives()
  }

  /* A mast he is drawn right up to, for it goes into his hands. */
  private least({ what, prey }: Held): number {
    return what.is === 'mast' ? LINE.mast : LINE.least + (prey?.r ?? 0)
  }

  /* He feels what he swings: it slides him along, and what is too much for his boots takes him with it. */
  private strains(dt: number, held: Held): void {
    const { him, at: { walker, walker: { body } } } = this
    held.hard += (held.swing.strain - held.hard) * Math.min(1, dt * LIFTS.feels)
    if (held.hard > LIFTS.at || body.mode === 'air') {
      held.braced = false
      him.mass = 1
      walker.leans = 0
      walker.rope(held.swing.far)
      return
    }
    const { slides, leans } = drags(dt, held)
    walker.leans = leans
    body.vx += body.mode === 'stand' ? slides : 0
  }

  /* From his body to the rope's end, and back. */
  private body(): void {
    const { walker: { middle, body } } = this.at
    Object.assign(this.him, middle, { vx: this.held?.braced === true ? 0 : body.vx, vy: this.held?.braced === true ? 0 : body.vy })
  }

  private gives(): void {
    const { him, at: { walker: { body } } } = this
    body.vx = him.vx
    body.vy = him.vy
  }

  /* After he has moved, and all that floats has. */
  after(dt: number): void {
    const { walker } = this.at
    const { body, middle } = walker
    const me = { ...middle, vx: body.vx, vy: body.vy, braced: braces(body.mode) }
    const { held, shotAt, at: { sees } } = this
    this.scrap.step(dt, me, { held: held?.prey ?? (shotAt?.is === 'scrap' ? shotAt.piece : null), sees })
    if (!me.braced) {
      body.vx = me.vx
      body.vy = me.vy
    }
    if (held !== null) {
      this.holds(dt, held)
      if (!held.braced) {
        this.bits.hit(walker.middle, body.vx - this.was.vx, body.vy - this.was.vy, this.him)
      }
    }
    this.seen(dt)
  }

  private holds(dt: number, held: Held): void {
    const { shot, him, at: { walker, walker: { body, on } } } = this
    const { swing, wrap, prey } = held
    this.body()
    const off = swing.short()
    if (off !== null) {
      if (!held.braced) {
        const [x, y] = [body.x + off.b.x, body.y + off.b.y]
        if (on.free(x, y)) {
          body.x = x
          body.y = y
        }
      }
      if (prey !== null && !on.hard(prey.x + off.a.x, prey.y + off.a.y)) {
        prey.x += off.a.x
        prey.y += off.a.y
      }
      Object.assign(him, walker.middle)
      swing.gives()
    }
    if (wrap !== null) {
      const laid = wrap.step(him, dt)
      swing.long = Math.max(this.least(held), swing.long - laid)
      Object.assign(swing.far, { x: wrap.last.x, y: wrap.last.y })
      this.grips(held)
    } else if (prey !== null) {
      Object.assign(shot.tip, { x: prey.x, y: prey.y })
    }
  }

  /* Drawn up to a mast he takes it in his hands. */
  private grips({ what, swing, reel }: Held): void {
    const { walker, walker: { body, on } } = this.at
    const { x, y } = walker.middle
    if (what.is === 'mast' && reel > LINE.own && swing.apart < GRIPS.near && Math.hypot(body.vx, body.vy) < GRIPS.slow && on.byMast(x, y)) {
      Object.assign(body, { mode: 'mast', vx: 0, vy: 0, edge: NaN })
    }
  }

  private lets(): void {
    this.held = null
    this.hauls = false
    Object.assign(this.at.walker, { roped: null, leans: 0 })
  }

  /* What is only seen. */
  private seen(dt: number): void {
    const { shot, rope, bits, scrap, held, at: { walker: { body, on }, calm } } = this
    bits.struck(scrap.struck)
    this.skidS = body.mode === 'stand' && Math.abs(body.vx) > 70 ? this.skidS + dt : 0
    if (this.skidS > BITS.skid) {
      this.skidS = 0
      bits.throw({ x: body.x - Math.sign(body.vx) * 3, y: body.y - 1 }, Math.atan2(-0.35, -Math.sign(body.vx)), 0.5, 2, INK.spark, { pace: 50, lasts: 0.35 })
    }
    bits.step(dt)
    this.find.t += calm ? 0 : dt
    if (shot.out) {
      const { hand } = this
      const far = held === null ? shot.tip : held.swing.far
      const apart = Math.hypot(far.x - hand.x, far.y - hand.y)
      const how = held === null ? 0 : Math.max(0, (held.swing.tight - 0.9) * 10)
      rope.step(dt, far, hand, held === null ? apart * (calm ? 1 : 1.02) : Math.max(apart, held.swing.long - 8), on.drawAt(body.x, body.y, true) * 0.5, how)
    }
  }
}
