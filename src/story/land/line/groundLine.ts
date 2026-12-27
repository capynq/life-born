import type { Hands } from '../../hands/hands'
import type { Reach } from '../../hands/weld/seam'
import { otherTool, toolTaken } from '../../hands/press/tool'
import { isBall } from '../../hands/things/load'
import { seenAt } from '../../hands/bench'
import { INK, LINE as PIECE } from '../../line/line.constants'
import { Rope } from '../../line/rope'
import { Shot } from '../../line/shot'
import { Swing, type End } from '../../line/swing'
import type { Springs } from '../../leap/springs'
import { Bits } from '../../station/line/bits'
import type { Blocked } from '../footing'
import { FORE, WET } from '../ground/ground.constants'
import type { Cell } from '../here'
import { CLIMB, NAY } from '../pilot/pilot.constants'
import type { Will } from '../will'
import { Aim, type Living, type Ringed } from './aim'
import { brakes, Drag } from './heavy/drag'
import { Drifts } from './heavy/drifts'
import type { Haul } from './haul'
import { EDGED, HAND, HAUL, LINE, STRUGGLE } from './line.constants'
import { Ride } from './ride'
import { Souls } from './souls'

interface Spot { x: number; y: number }
interface Held { what: Ringed; swing: Swing; reel: number; body: End }

/* The line on the ground: what is ringed, the hook on its way, he himself on the rope, and what he draws to him. */
export class GroundLine {
  readonly shot = new Shot()
  readonly rope = new Rope()
  readonly bits = new Bits()
  readonly aim: Aim
  readonly ride: Ride
  readonly drifts: Drifts
  readonly souls: Souls
  /* Who lives here and what they paddle. */
  living: Living = { folk: () => [], boats: () => [], beasts: () => [] }
  /* What the hook sits in and the rope between. */
  held: Held | null = null
  /* How wide the picture is: nothing beyond it is ringed. */
  readonly frame = { w: Infinity, h: Infinity }
  /* It bit something just now, for whoever keeps count of what he has learned. */
  bit = false
  private flies: Ringed | null = null
  private readonly drag: Drag
  /* Seconds since he asked for it too early. */
  private asked = Infinity
  private marks = 0
  private edged = 0
  private on = false
  private readonly shown = { chosen: PIECE, reel: this.shot }

  private readonly fires = (): void => this.fire()

  constructor(readonly hands: Hands) {
    const { bench } = hands
    const living: Living = { folk: () => this.living.folk(), boats: () => this.living.boats(), beasts: () => this.living.beasts() }
    this.drag = new Drag(hands)
    this.drifts = new Drifts(bench.here, (at) => bench.yard.things.some((k) => Math.abs(k.col - at.col) < 26 && Math.abs(k.row - at.row) < 20))
    this.souls = new Souls(bench.here, bench.tracks, (who) => this.hands.loose.cheer({ x: who.col, y: seenAt(bench.here, who) - 9 }, who.row + 1, 10, 28, INK.own))
    this.aim = new Aim(bench.here, hands, this.drifts, living, this.souls, this.frame)
    this.ride = new Ride(bench.here, bench.pilot, {
      skips: (hard) => this.wets(8 + Math.min(10, hard / 14)),
      scrapes: (fast) => this.dusts(fast),
      lands: (hard) => this.hands.loose.dust(bench.pilot, 3 + Math.min(7, Math.round(hard / 30))),
    })
  }

  get worn(): boolean {
    return this.hands.gear.wears(PIECE)
  }

  /* F is the line's now, and nothing is on it. */
  get free(): boolean {
    return this.on && !this.full && this.held === null && this.flies === null
  }

  /* What F would take. */
  get ringed(): Ringed | null {
    return this.free ? this.aim.now : null
  }

  /* It as the picture beside F shows it; null where F is something else's. */
  get tool(): { chosen: string; reel: Shot } | null {
    return this.worn && (this.on || this.shot.goes) ? this.shown : null
  }

  /* Glass and water in his arms: he will not let that fall for a shot. */
  private get full(): boolean {
    const { item } = this.hands.held
    return item !== null && isBall(item.kind)
  }

  get strain(): number {
    return this.held?.swing.strain ?? 0
  }

  /* Where the rope begins, in the picture of the ground. */
  get hand(): Spot {
    const { pilot, here } = this.hands.bench
    return { x: pilot.col + Math.cos(pilot.look) * HAND.out, y: seenAt(here, pilot) - pilot.climb - HAND.up }
  }

  private spotOf({ col, row, up }: Ringed): Spot {
    return { x: col, y: seenAt(this.hands.bench.here, { col, row }) - up }
  }

  /* What is on the rope is free where it is, and the hook comes home; he himself flies on. */
  frees(): void {
    if (this.held?.what.is === 'haul') {
      Object.assign(this.held.swing.far, { vx: 0, vy: 0 })
    }
    this.lets()
    this.shot.back()
    this.drag.slides.length = 0
    this.flies = null
    this.aim.clear()
    this.asked = Infinity
  }

  clear(): void {
    this.frees()
    this.shot.rest()
    if (this.ride.on) {
      this.ride.stops()
    }
  }

  /* F: at what is ringed, or out into the air where the pointer is or the way he looks. */
  fire(): void {
    const { hands: { bench: { pilot }, held }, aim, aim: { now }, hand } = this
    if (this.full) {
      pilot.nay = NAY.s
      return
    }
    const way = pilot.look
    const point = aim.toward(hand)
    const misses = point ?? { x: hand.x + Math.cos(way) * LINE.misses, y: hand.y + HAND.up + Math.sin(way) * LINE.misses * FORE }
    const to = now === null ? misses : this.spotOf(now)
    this.asked = 0
    if (!this.shot.fire(hand, to, now !== null)) {
      return
    }
    this.asked = Infinity
    if (held.item !== null && held.item.kind !== 'gleam') {
      this.hands.lay()
    }
    this.flies = now
    if (now !== null) {
      pilot.turn(now.col - pilot.col, now.row - pilot.row)
    } else if (point !== null) {
      pilot.turn(to.x - hand.x, to.y - hand.y)
    }
    this.rope.begin(hand)
    this.rope.whip(Math.atan2(to.y - hand.y, to.x - hand.x), hand)
  }

  /* One step of time, before he walks or leaps. True while the rope, or the flight after it, has him. */
  step(dt: number, will: Will, r: Reach, springs: Springs, door: Cell, blocked: Blocked): boolean {
    this.bit = false
    this.drifts.look()
    this.bits.step(dt)
    this.drag.step(dt)
    springs.lined = this.worn
    this.hands.shoots = this.worn ? this.fires : null
    this.hands.bench.pilot.reel = this.worn ? this.shot : null
    if (!this.worn) {
      return false
    }
    const push = will.keys ? will : { x: 0, y: 0 }
    this.asked += dt
    if (springs.lost) {
      springs.hung = null
      this.on = false
      this.lets()
      this.shot.back()
      this.flies = null
      this.winds(dt)
      return false
    }
    const aloft = this.ride.on || springs.leap.aloft
    this.on = aloft ? !otherTool(this.hands) : !toolTaken(this.hands)
    if (this.held === null && this.flies === null) {
      this.aim.step(dt, push, aloft, springs.stranded ? LINE.far : LINE.reach, r.leads === true ? { x: r.x, y: r.y } : null)
    }
    if (aloft && this.on && (r.tooled === true || (this.asked < LINE.early && r.key === true && this.shot.ready))) {
      this.fire()
    }
    if (!aloft && !this.hands.busy) {
      this.cutOff(dt, push, springs)
    }
    this.goes(dt, r, springs)
    this.rides(dt, push, springs, door, blocked)
    this.winds(dt)
    springs.hung = this.ride.is === 'roped' && this.held !== null ? this.held.what : null
    return this.ride.on
  }

  /* He cannot get away from there on foot: he goes over the edge he pushes at. */
  private cutOff(dt: number, push: Spot, springs: Springs): void {
    const { pilot, here } = this.hands.bench
    const at = { col: pilot.col + push.x * EDGED.ahead, row: pilot.row + push.y * EDGED.ahead * FORE }
    const pushes = (push.x !== 0 || push.y !== 0) && Math.hypot(pilot.vx, pilot.vy) < EDGED.slow
    const down = here.height(pilot.col, pilot.row) - here.height(at.col, at.row)
    const edge = pushes && ((springs.stranded && here.wet(at.col, at.row) >= WET.deep) || (down > CLIMB.down && !here.lost(at.col, at.row)))
    this.edged = edge ? this.edged + dt : 0
    if (this.edged > EDGED.s) {
      this.edged = 0
      springs.leaves()
      this.ride.hops(push)
    }
  }

  /* The hook: out, into what it was meant for, and off it again. */
  private goes(dt: number, r: Reach, springs: Springs): void {
    const { shot } = this
    if (r.key !== true) {
      this.flies = null
      this.lets()
      shot.loose()
    }
    const { flies, held } = this
    if (flies !== null) {
      follow(flies)
      shot.aims(this.spotOf(flies))
      if (flies.is === 'haul' && !flies.haul.lasts()) {
        this.flies = null
        shot.back()
      }
    }
    if (shot.step(dt, this.hand) && this.flies !== null) {
      this.bites(this.flies, springs)
      this.flies = null
    } else if (held !== null && ((held.what.is === 'haul' && !held.what.haul.lasts()) || (held.what.is === 'fast' && this.ride.is !== 'roped'))) {
      this.lets()
    }
    if (shot.is === 'winds' || shot.is === 'rests') {
      this.flies = null
    }
  }

  private bites(what: Ringed, springs: Springs): void {
    const { bench: { pilot, here } } = this.hands
    this.bit = true
    this.bits.throw(this.shot.tip, this.shot.way + Math.PI, 1.2, 9, INK.spark)
    this.rope.whip(this.shot.way, this.hand, 0.5)
    if (what.is === 'folk') {
      this.souls.spin(what.who)
      this.shot.loose()
      return
    }
    if (what.is === 'fast') {
      springs.leaves()
      this.ride.ropes(what.col, what.row, here.height(what.col, what.row) + what.up)
      this.hands.loose.dust(pilot, 4)
      const { swing, me } = this.ride
      if (swing !== null) {
        this.held = { what, swing, reel: 0, body: me }
      }
      return
    }
    what.haul.begins()
    const { col, row } = what.haul.what
    const far: End = { x: col, y: row / FORE, z: 0, vx: 0, vy: 0, vz: 0, mass: what.haul.mass }
    const near: End = { x: pilot.col, y: pilot.row / FORE, z: 0, vx: 0, vy: 0, vz: 0, mass: HAUL.feet }
    const swing = new Swing(far, near, 0)
    swing.long = swing.apart
    this.held = { what, swing, reel: 0, body: near }
  }

  /* He lets go: he flies on, and so does what he held. */
  lets(): void {
    const { held } = this
    if (held === null) {
      return
    }
    this.held = null
    this.shot.loose()
    if (held.what.is === 'haul') {
      const { haul } = held.what
      const { vx, vy } = held.swing.far
      haul.ends(vx, vy)
      if (haul.lasts()) {
        this.drag.slides.push({ haul, vx, vy })
      }
    } else {
      this.ride.lets()
    }
  }

  private rides(dt: number, push: Spot, springs: Springs, door: Cell, blocked: Blocked): void {
    const { held, ride } = this
    if (held !== null && held.what.is === 'haul') {
      this.hauls(dt, push, held, held.what.haul)
    }
    if (!ride.on) {
      return
    }
    const end = ride.step(dt, push, springs.leap.pull, blocked)
    if (held !== null && held.what.is === 'fast' && ride.is !== 'roped') {
      this.lets()
    }
    /* What he hooked on his way stays on the rope when he is down. */
    if (end !== null) {
      if (held?.what.is === 'fast') {
        this.lets()
      }
      ride.stops()
      springs.ends(end, door, blocked)
    }
  }

  /* What is loose comes to him; as he goes away from it, it drags behind. */
  private hauls(dt: number, push: Spot, held: Held, haul: Haul): void {
    const { pilot } = this.hands.bench
    const { swing } = held
    const { far, near } = swing
    Object.assign(near, { x: pilot.col, y: pilot.row / FORE, vx: pilot.vx, vy: pilot.vy })
    const d = swing.apart || 1
    const away = push.x * (near.x - far.x) + push.y * (near.y - far.y) > 0.2 * d
    const runs = haul.strives?.(dt, pilot, away) ?? null
    const wants = away || runs !== null ? 0 : HAUL.in / (1 + haul.mass * HAUL.weighs)
    held.reel += (wants - held.reel) * (1 - Math.exp(-dt * HAUL.eases))
    if (runs === null) {
      brakes(far, haul.holds() * dt)
    } else {
      drags(dt, swing, runs, pilot)
    }
    swing.pull(dt, held.reel, HAUL.least + haul.r, LINE.far)
    this.drag.moves(dt, haul, far)
    const by = swing.short()
    if (by !== null) {
      if (haul.may(far.x + by.a.x, (far.y + by.a.y) * FORE)) {
        far.x += by.a.x
        far.y += by.a.y
        haul.goes(far.x, far.y * FORE, 0, 0, dt)
      }
      swing.gives()
    }
    if (swing.strain > 0) {
      const k = Math.exp(-dt * haul.mass * HAUL.slows * 8)
      pilot.vx *= k
      pilot.vy *= k
      if (push.x === 0 && push.y === 0) {
        pilot.turn(far.x - near.x, (far.y - near.y) * FORE)
      }
    }
    held.what.col = far.x
    held.what.row = far.y * FORE
    if (swing.apart < HAUL.least + haul.r + 3 && haul.comes()) {
      this.held = null
      this.shot.loose()
    } else if (swing.apart > LINE.far) {
      this.lets()
    }
  }

  /* The rope as one sees it. */
  private winds(dt: number): void {
    const { shot, held, hand } = this
    if (held !== null) {
      Object.assign(shot.tip, this.spotOf(held.what))
      shot.way = Math.atan2(shot.tip.y - hand.y, shot.tip.x - hand.x)
    }
    if (!shot.out) {
      return
    }
    const straight = Math.hypot(shot.tip.x - hand.x, shot.tip.y - hand.y)
    const slack = held === null ? 1.04 : 1 + Math.max(0, 1 - held.swing.tight) * 0.6
    this.rope.step(dt, shot.tip, hand, straight * slack, 160, held === null ? 0.25 : Math.max(0, (held.swing.tight - 0.9) * 10))
  }

  private wets(n: number): void {
    const { pilot, tracks } = this.hands.bench
    tracks.ring(pilot.col, pilot.row)
    this.hands.loose.spray(pilot, 'water', Math.round(n))
  }

  private dusts(fast: number): void {
    this.marks += fast / 60
    if (this.marks > 7) {
      this.marks = 0
      const { pilot, tracks, here } = this.hands.bench
      if (here.wet(pilot.col, pilot.row) > WET.land) {
        this.wets(5)
      } else {
        tracks.print(pilot.col, pilot.row)
        this.hands.loose.dust(pilot, 2)
      }
    }
  }
}

function follow(k: Ringed): void {
  const at = k.is === 'haul' ? k.haul.what : k.is === 'folk' ? k.who : k
  k.col = at.col
  k.row = at.row
}

/* It runs, and he at the other end of the rope runs after it, if he will or not. */
function drags(dt: number, { far, tight }: Swing, { vx, vy }: { vx: number; vy: number }, pilot: { vx: number; vy: number }): void {
  const ease = 1 - Math.exp(-dt * STRUGGLE.eases)
  far.vx += (vx - far.vx) * ease
  far.vy += (vy - far.vy) * ease
  if (tight > STRUGGLE.tight) {
    const pull = 1 - Math.exp(-dt * STRUGGLE.drags)
    pilot.vx += (vx - pilot.vx) * pull
    pilot.vy += (vy - pilot.vy) * pull
  }
}
