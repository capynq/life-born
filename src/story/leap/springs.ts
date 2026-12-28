import { clamp } from '../base/math'
import { groundAt } from '../hands/bench'
import { ARM } from '../hands/hands.constants'
import type { Item } from '../hands/things/load'
import type { Works } from '../hands/works'
import type { Puffs } from '../land/craft/puffs'
import type { Blocked } from '../land/footing'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import type { Tracks } from '../land/view/tracks'
import type { Ends } from '../land/line/ride'
import type { Will } from '../land/will'
import { Second } from '../suit/cloak/second'
import { landsHard } from '../suit/cloak/tear'
import { apart } from '../village/lay/lie'
import { Brink } from '../yonder/brink'
import { Fling } from '../yonder/fling'
import { BUOYANT, PEBBLE } from '../yonder/yonder.constants'
import type { Grown } from './grown'
import { kick } from './dust'
import { Leap, type Push } from './leap'
import { CHAIN, DRAW, EYE, KNEES, LEAP, WASH } from './leap.constants'
import { Mainland } from './mainland'
import { pullOn } from './pull'
import { Wash } from './wash'

/* Where the pointer is in the picture of the ground, and whether its button is down. */
interface Hand {
  x: number
  y: number
  held: boolean
}

const NO_PUSH: Push = { x: 0, y: 0 }

/* The springs on his boots: a tap is a hop, a key held a moment longer goes farther, and held on he bounds. By mouse one takes hold of him, pulls and lets go. */
export class Springs {
  readonly leap = new Leap()
  readonly wash = new Wash()
  readonly fling = new Fling()
  readonly brink: Brink
  /* He wears the line, which takes him off the ground without hoops too. */
  lined = false
  /* What the rope he hangs on is fast to: the view keeps it in the picture with him. */
  hung: Cell | null = null
  /* Where he last left the ground. */
  private foothold: Cell = { col: 0, row: 0 }
  private readonly mainland = new Mainland()
  /* Where the button took hold of him, while it is down. */
  private grasp: { x: number; y: number } | null = null
  /* The button went down while he was in the air: on he goes toward the pointer. */
  private onward = false
  /* This leap is one of the mouse's, and whether it is a long one. */
  private long: boolean | null = null
  private asked = Infinity
  private landed = Infinity
  private bounds = false
  /* The cloak in this leap: what holds it open. */
  private readonly second = new Second()
  private pace = 0
  /* Seconds since he would have leapt but for what he bears. */
  private tried = Infinity

  constructor(private readonly here: Here, private readonly pilot: Pilot, private readonly puffs: Puffs, private readonly tracks: Tracks, private readonly grown: Grown, private readonly calm = false) {
    this.brink = new Brink(here, pilot)
  }

  /* What the camera follows: the place he flies to, not the one he is at; for calm eyes, and under an open cloak, which has him long in the air, only him. */
  get eye(): Cell {
    const { pilot, leap, landed, hung } = this
    if (hung !== null && !this.calm) {
      return { col: pilot.col + clamp((hung.col - pilot.col) * EYE.hung, -EYE.side, EYE.side), row: pilot.row + clamp((hung.row - pilot.row) * EYE.hung, -EYE.deep, EYE.deep) - pilot.climb * EYE.hung }
    }
    const open = this.calm || pilot.suit === null ? 0 : pilot.suit.canopy
    const s = !this.calm && (leap.aloft || pilot.aloft || landed < EYE.still) ? EYE.ahead * (1 - open * EYE.under) : 0
    const high = pilot.climb * (pilot.aloft && !leap.aloft && !this.calm ? EYE.hung : open)
    return { col: pilot.col + clamp(pilot.vx * s, -EYE.side, EYE.side), row: pilot.row + clamp(pilot.vy * FORE * s, -EYE.deep, EYE.deep) - high }
  }

  /* Off the ground, in the air or in the sea. */
  get away(): boolean {
    return this.leap.aloft || this.fling.on || this.wash.on
  }

  /* The sea or the cleft has him, and nothing else can. */
  get lost(): boolean {
    return this.wash.on || this.fling.on
  }

  /* There is deep water between him and her. */
  get stranded(): boolean {
    return !this.mainland.has(this.pilot)
  }

  /* The line takes him, out of a leap or off the ground: there he would come back to. */
  leaves(): void {
    if (!this.leap.aloft && !this.here.lost(this.pilot.col, this.pilot.row)) {
      this.foothold = { col: this.pilot.col, row: this.pilot.row }
    }
    this.leap.aloft = false
    this.grasp = null
    this.stay()
  }

  /* What becomes of him where the line's flight ends. */
  ends(how: Ends, door: Cell, blocked: Blocked): void {
    const { pilot, here } = this
    if (how === 'slips') {
      this.slip()
    } else if (how === 'sinks') {
      this.sinks(door, blocked)
    } else {
      this.landed = 0
      this.pace = Math.hypot(pilot.vx, pilot.vy)
      kick(pilot, here, this.puffs, this.tracks, 0.3)
    }
  }

  private sinks(door: Cell, blocked: Blocked): void {
    const { pilot, here } = this
    this.tracks.ring(pilot.col, pilot.row)
    this.stay()
    this.wash.begin(pilot, this.mainland.nearest(here, door, pilot, blocked))
  }

  /* No leap follows this one. */
  stay(): void {
    this.onward = false
    this.bounds = false
  }

  /* He bears something that keeps him down, and has just tried. */
  get vain(): boolean {
    return this.tried < KNEES.vain
  }

  clear(): void {
    this.leap.aloft = false
    this.wash.on = false
    this.fling.on = false
    this.grasp = null
    this.onward = false
    this.asked = Infinity
    this.landed = Infinity
    this.tried = Infinity
    this.bounds = false
  }

  /* The gleaming lump is no burden. */
  private lifted(item: Item | null): boolean {
    return item?.kind === 'gleam'
  }

  /* His hands are free, or what he bears lifts him, and he does not stand beside something they could take. */
  may({ hands, bench }: Works): boolean {
    return this.grown.springs && (hands.held.item === null || this.lifted(hands.held.item)) && !hands.busy && !bench.yard.things.some((k) => k.air === null && apart(k, this.pilot) < ARM.near)
  }

  /* True while the springs have him: in the air, in the sea or bent for a leap. `hold`: the button went down on him just now; `door` is where he walks from. */
  step(dt: number, will: Will, hand: Hand, works: Works, hold: boolean, door: Cell, blocked: Blocked): boolean {
    const { pilot, wash, leap, fling } = this
    pilot.springs = this.grown.springs
    leap.weight = this.lifted(works.hands.held.item) ? BUOYANT : 1
    if (!pilot.springs && !this.lined && !this.away) {
      return false
    }
    this.mainland.seek(this.here, door, WASH.looks)
    this.asked = will.act ? 0 : this.asked + dt
    this.landed += dt
    this.tried += dt
    if (wash.on) {
      wash.step(dt, pilot, this.tracks)
    } else if (fling.on) {
      this.back(dt)
    } else if (leap.aloft) {
      this.fly(dt, will, hand, door, blocked)
    } else if (this.grasp !== null) {
      this.draw(will, hand, this.grasp)
    } else if (pilot.springs) {
      this.stand(will, hand, works, hold)
    }
    pilot.aloft = leap.aloft || fling.on
    return wash.on || pilot.aloft || this.grasp !== null
  }

  private stand(will: Will, hand: Hand, works: Works, hold: boolean): void {
    const { pilot } = this
    const settled = this.landed > CHAIN.rest
    const may = this.may(works)
    if (will.act && !may) {
      this.tried = works.hands.held.item === null ? Infinity : 0
      this.dip()
    }
    pilot.bend = this.landed < KNEES.s ? 1 : 0
    if (!may) {
      this.bounds = false
      this.onward = false
    } else if (hold) {
      this.grasp = { x: hand.x, y: hand.y }
      will.click = null
      works.hands.drop()
      pilot.goal = null
      pilot.stop()
    } else if (settled && this.onward) {
      this.toward(hand)
    } else if (settled && (this.asked < CHAIN.early || (this.bounds && will.rest))) {
      works.hands.drop()
      this.spring(will)
    }
    this.bounds &&= will.rest
  }

  /* He would, but cannot: his knees give and no more. */
  private dip(): void {
    this.landed = 0
    this.pace = 0
  }

  /* Off her ladder, out from her unless he pushes another way, where he wears what carries him. */
  dives(will: Will): void {
    this.spring(will.keys ? will : { ...will, x: 0, y: 1, keys: true })
  }

  /* By key: the way one pushes, or straight up. */
  private spring(will: Will): void {
    const { pilot } = this
    const chained = this.landed < CHAIN.late + CHAIN.rest
    const v = chained ? this.pace : Math.hypot(pilot.vx, pilot.vy)
    const beat = this.asked < CHAIN.early
    const most = chained && beat ? CHAIN.most : LEAP.most
    const more = v * (chained ? (beat ? CHAIN.beat : CHAIN.held) : LEAP.run)
    const speed = Math.max(will.keys ? LEAP.stand : 0, v > most ? v * CHAIN.over : Math.min(most, more))
    const way = will.keys ? { x: will.x, y: will.y } : v > 0 ? { x: pilot.vx / (Math.hypot(pilot.vx, pilot.vy) || 1), y: pilot.vy / (Math.hypot(pilot.vx, pilot.vy) || 1) } : NO_PUSH
    this.long = null
    this.off(way, speed)
  }

  /* By mouse: so that he comes down where the pointer is, if he can go so far. */
  private toward(hand: Hand): void {
    const { pilot, leap } = this
    const at = groundAt(this.here, hand.x, hand.y)
    const x = at.col - pilot.col
    const y = (at.row - pilot.row) / FORE
    const d = Math.hypot(x, y)
    this.onward = false
    if (d < DRAW.least) {
      return
    }
    const short = leap.lasts(false)
    this.long = d > short * LEAP.stand * LEAP.run
    pilot.turn(x, y)
    this.off({ x: x / d, y: y / d }, Math.min(DRAW.most, d / leap.lasts(this.long)))
  }

  /* Under the open cloak the pointer pushes as the keys do. */
  private wayTo(hand: Hand): Push {
    const at = groundAt(this.here, hand.x, hand.y)
    const [x, y] = [at.col - this.pilot.col, (at.row - this.pilot.row) / FORE]
    const d = Math.hypot(x, y)
    return d < DRAW.least ? NO_PUSH : { x: x / d, y: y / d }
  }

  private off(way: Push, speed: number): void {
    const { pilot, here } = this
    this.asked = Infinity
    this.second.clear()
    this.bounds = true
    pilot.goal = null
    pilot.bend = 0
    this.foothold = { col: pilot.col, row: pilot.row }
    kick(pilot, here, this.puffs, this.tracks, 0.1)
    this.leap.start(pilot, here, way, speed, LEAP.rise * (here.wet(pilot.col, pilot.row) >= WET.knee ? LEAP.wade : 1))
  }

  /* He bends the farther the longer the pull is, and looks where he will go. */
  private draw(will: Will, hand: Hand, grasp: { x: number; y: number }): void {
    const { pilot } = this
    const { x, y, power } = pullOn(grasp, hand)
    pilot.bend = hand.held ? power : 0
    if (power > 0) {
      pilot.turn(x, y)
    }
    if (will.keys || !hand.held) {
      this.grasp = null
    }
    if (!will.keys && !hand.held && power > 0) {
      this.toward(hand)
    }
  }

  /* Nothing under him but a ledge that breaks. */
  private slip(): void {
    const { pilot, here } = this
    this.bounds = false
    this.onward = false
    this.pace = 0
    this.brink.crumble(pilot, 0, PEBBLE.slip, here.height(pilot.col, pilot.row) + pilot.climb + PEBBLE.over)
    this.fling.begin(pilot, here, this.foothold)
  }

  private back(dt: number): void {
    const { pilot, here } = this
    if (this.fling.step(dt, pilot, here)) {
      this.landed = 0
      pilot.bend = 1
      kick(pilot, here, this.puffs, this.tracks, 0.6)
    }
  }

  private fly(dt: number, will: Will, hand: Hand, door: Cell, blocked: Blocked): void {
    const { pilot, here, leap } = this
    leap.opens = this.second.step(will, hand.held && this.long !== null, pilot)
    if (leap.opens) {
      /* That press is the cloak's: no leap follows it. */
      this.asked = Infinity
      this.stay()
    } else {
      this.onward = (this.onward || will.click !== null || (hand.held && this.long !== null)) && !will.keys
    }
    const push = will.keys ? will : this.second.by === 'mouse' ? this.wayTo(hand) : NO_PUSH
    const fell = leap.step(dt, push, this.long ?? will.rest, pilot, here, blocked)
    if (fell === null) {
      return
    }
    if (here.lost(pilot.col, pilot.row)) {
      this.slip()
      return
    }
    landsHard(pilot, fell)
    const hard = clamp(fell / KNEES.hard)
    this.landed = 0
    this.pace = Math.hypot(pilot.vx, pilot.vy)
    kick(pilot, here, this.puffs, this.tracks, 0.25 + 0.75 * hard)
    if (here.wet(pilot.col, pilot.row) >= WET.deep) {
      this.sinks(door, blocked)
    } else {
      pilot.bend = 1
    }
  }
}
