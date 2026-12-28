import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { Passed } from '../base/passed'
import { MOVES } from '../flight/keys.constants'
import { isIdle } from '../hands/press/idle'
import type { Works } from '../hands/works'
import type { Reach } from '../hands/weld/seam'
import { newGrown } from '../leap/grown'
import { CHAIN } from '../leap/leap.constants'
import { Springs } from '../leap/springs'
import { nearestShallow } from './footing'
import { FORE, WET } from './ground/ground.constants'
import type { Cell, Here, Standing } from './here'
import type { Hold } from './near/figure/pose'
import { BODY_AT, LADDER, LEAD_S, ROUND, SPORES, SPRAY } from './land.constants'
import { paintPilot } from './pilot/paintPilot'
import { Pilot } from './pilot/pilot'
import { CLIMB, NAY } from './pilot/pilot.constants'
import { Winded } from './pilot/winded'
import { dives } from '../suit/cloak/dive'
import { Rungs } from './pilot/rungs'
import type { Puffs } from './craft/puffs'
import type { Shuttle } from './craft/shuttle'
import type { Tracks } from './view/tracks'
import { Floor } from './way/floor'
import { Homeward } from './way/homeward'
import { Way } from './way/way'
import { still, type Will } from './will'

/* What he was told while he was off the ground: she was pressed there, or he was sent to a place, null for her ladder. */
type Wish = { x: number; y: number } | { to: Cell | null }

/* The pilot out of his ship: where he goes, what his boots leave, and how he comes home. */
export class Afoot {
  readonly pilot = new Pilot()
  readonly springs: Springs
  /* The ground as he can walk it. */
  readonly floor: Floor
  private readonly way: Way
  private readonly winded: Winded
  private readonly home = new Homeward()
  private readonly passed = new Passed(MOVES)
  private leads = false
  private readonly rungs: Rungs
  /* The rope has him, or the flight after it. */
  lined = false
  private held = 0
  /* Asked for while he was off the ground, and done when he is down again: the key of the hands, by how many seconds ago, and where he goes. */
  private keyed = Infinity
  private wish: Wish | null = null
  /* The number of a tool pressed there; none is under 0. */
  private picked = -1
  /* Where he goes once he is off the ladder. */
  private next: Cell | null = null

  /* `wade` hears of all standing in water and says whether life comes off his boots there. */
  constructor(private readonly here: Here, private readonly ship: Shuttle, private readonly puffs: Puffs, private readonly tracks: Tracks, private readonly wade: (at: Cell) => boolean, grown = newGrown(), calm = false) {
    this.springs = new Springs(here, this.pilot, puffs, tracks, grown, calm)
    this.floor = new Floor(here, { wet: WET.knee, step: CLIMB.up })
    this.way = new Way(this.floor)
    this.winded = new Winded(puffs)
    this.rungs = new Rungs(this.pilot)
  }

  /* The foot of her ladder. */
  get door(): Cell {
    return { col: this.ship.col, row: this.ship.row + LADDER.row }
  }

  /* The ground has become another: his way is looked for anew. */
  look(): void {
    this.floor.forget()
  }

  /* Down her ladder, and on to where he was sent; or he is `at` another place, and nothing is asked of him. */
  out(to: Cell | null = null, at: Cell | null = null): void {
    const { door } = this
    this.next = to === null ? null : nearestShallow(this.here, to)
    this.home.stop()
    this.leads = false
    this.rungs.stop()
    this.held = 0
    this.floor.forget()
    this.keyed = Infinity
    this.wish = null
    this.picked = -1
    this.springs.clear()
    this.lined = false
    this.pilot.put(at ?? { col: door.col, row: door.row - 1 }, at === null ? { col: door.col + LADDER.out.col, row: door.row + LADDER.out.row } : null)
    if (at === null) {
      this.rungs.start()
    }
  }

  /* He does not walk through her, but for the way to the ladder. */
  private blockedBy(works: Works, col: number, row: number): boolean {
    if (works.blocked(col, row)) {
      return true
    }
    const dx = col - this.ship.col
    const dy = (row - this.ship.row) / FORE
    return Math.hypot(dx, dy) < ROUND.r && !(Math.abs(dx) < ROUND.lane && dy > ROUND.from)
  }

  /* One step of time; true when he is at the ladder and wants in. */
  step(dt: number, will: Will, input: Input, works: Works, onShip: (x: number, y: number) => boolean): boolean {
    const { pilot, here, door } = this
    const { hands } = works
    dives(will, this.rungs, this.springs, works)
    if (this.rungs.step(dt, hands.held)) {
      return false
    }
    this.keeps(will, input, hands)
    const spent = this.pant(dt, works)
    const asked = { ...works.reach(input, will.x, will.y), ship: onShip(input.mx, input.my) }
    const gripped = !input.mouse && input.grip()
    const ship = will.click !== null && onShip(will.click.x, will.click.y)
    this.keyed = asked.pressed ? 0 : this.keyed + dt
    this.later(will, ship, asked)
    const reach = { ...asked, pick: this.picked, held: asked.held && this.wish === null, pressed: this.keyed < CHAIN.early }
    const blocked = (col: number, row: number): boolean => this.blockedBy(works, col, row)
    /* The rope and the springs are pulled at only where the setting gives them the button. */
    const drawn = { ...reach, held: input.held && this.wish === null }
    this.lined = works.line.step(dt, will, drawn, this.springs, door, blocked)
    const hold = !this.lined && will.click !== null && this.takesHold(will.click, works, reach, ship)
    const away = this.lined || this.springs.step(dt, will, drawn, works, hold, door, blocked)
    if (hold) {
      hands.doff.grabs(reach)
    }
    if (away) {
      this.home.stop()
      this.leads = false
      hands.ride(dt, drawn)
      return false
    }
    this.keyed = Infinity
    this.asks(will, works, reach, ship, gripped)
    this.goOn(will, hands)
    this.held = input.held && this.leads ? this.held + dt : 0
    if (this.held > LEAD_S && !onShip(input.mx, input.my)) {
      pilot.goal = nearestShallow(here, here.under(input.mx, input.my))
    }
    hands.step(dt, reach)
    this.picked = -1
    this.sets(will, input, hands)
    const waits = hands.held.item !== null && hands.spots.open(hands.held.item.kind).length > 0
    this.turnHome(dt, will, works, waits)
    if (!hands.busy) {
      this.walk(dt, this.home.on ? { x: 0, y: 0 } : will, works, spent)
    }
    if (here.wet(pilot.col, pilot.row) > 0) {
      this.wade(pilot)
    }
    const d = Math.hypot(pilot.col - door.col, (pilot.row - door.row) / FORE)
    if ((this.home.on && d < LADDER.near) || (!waits && d < LADDER.draws && will.y < 0)) {
      pilot.put(door, null)
      pilot.face = 'back'
      this.winded.rest()
      hands.halt()
      works.line.clear()
      return true
    }
    return false
  }

  /* The button went down, or he was told something while he was in the air. */
  private asks({ click }: Will, works: Works, reach: Reach, ship: boolean, gripped: boolean): void {
    const { wish } = this
    const { hands } = works
    if (click !== null) {
      this.point(click, works, reach, ship)
    } else if (gripped) {
      hands.grip.press(hands, reach.x, reach.y, reach.ship === true)
    } else if (wish !== null) {
      this.fulfil(works, wish)
    }
    this.wish = null
  }

  /* While he is on his way to what E set him to, the keys that were down then do not walk him. The way home sees to its own. */
  private keeps(will: Will, input: Input, { errand }: Works['hands']): void {
    if (errand !== null && this.passed.only(input)) {
      still(will)
    }
  }

  /* E has just set him going. */
  private sets(will: Will, input: Input, { sent, errand }: Works['hands']): void {
    if (sent && errand !== null) {
      this.passed.take(input)
      still(will)
    }
  }

  /* A click or a number while he is off the ground is kept until he is down. */
  private later(will: Will, ship: boolean, { x, y, pick = -1 }: Reach): void {
    if (pick >= 0) {
      this.picked = pick
    }
    if (will.click !== null && this.springs.away) {
      this.wish = ship ? { x, y } : null
    }
    if (ship && this.wish !== null) {
      this.springs.stay()
      will.click = null
    }
  }

  /* The key of his hands sends him home, and so does walking at her, but not while he bears what `waits` for a place on her. */
  private turnHome(dt: number, will: Will, { hands }: Works, waits: boolean): void {
    const { pilot, home, door } = this
    if (hands.homeward) {
      hands.homeward = false
      home.send()
      hands.drop()
      pilot.goal = door
    }
    if (!hands.busy && home.push(dt, will.keys && (home.on || !waits), will, pilot, this.ship)) {
      pilot.goal = door
    }
  }

  /* He breathes; true while he has to stop for it. */
  private pant(dt: number, { hands, bench: { needs } }: Works): boolean {
    const { pilot, here } = this
    const free = !hands.busy && hands.held.item === null && !pilot.aloft && pilot.bend === 0 && pilot.nay === 0 && here.wet(pilot.col, pilot.row) === 0
    return this.winded.step(dt, pilot, needs.breath, free)
  }

  private goOn(will: Will, { busy }: Works['hands']): void {
    /* Without hoops he cannot leap. */
    if (will.act && !this.pilot.springs && !busy) {
      this.pilot.nay = NAY.s
    }
    if (will.keys || will.click !== null) {
      this.next = null
    } else if (this.pilot.goal === null && this.next !== null) {
      this.pilot.goal = this.next
      this.next = null
    }
  }

  /* He is sent to the ladder, or to a place far off: with his next step, or when he is down. */
  send(to: Cell | null): void {
    this.wish = { to }
    this.springs.stay()
  }

  /* The button went down: the hands first, then the way home, then the way there. On the pilot himself it means neither: that press is kept free, unless he stands behind her and it is she one sees there. */
  private point(at: { x: number; y: number }, works: Works, reach: Reach, ship: boolean): void {
    const { pilot, here, door } = this
    this.home.stop()
    this.leads = false
    if (this.takesHold(at, works, reach, ship)) {
      pilot.goal = null
    } else if (!works.hands.press(reach.x, reach.y, ship)) {
      this.leads = !ship
      if (ship) {
        this.home.send()
      }
      pilot.goal = ship ? door : nearestShallow(here, here.under(at.x, at.y))
    }
  }

  /* Whatever his hands were to do is dropped for it. */
  private fulfil({ hands }: Works, wish: Wish): void {
    this.leads = false
    this.next = null
    if ('to' in wish) {
      hands.drop()
    } else if (hands.press(wish.x, wish.y, true)) {
      return
    }
    const to = 'to' in wish ? wish.to : null
    if (to === null) {
      this.home.send()
    } else {
      this.home.stop()
    }
    this.pilot.goal = to === null ? this.door : nearestShallow(this.here, to)
  }

  private takesHold(at: { x: number; y: number }, works: Works, reach: Reach, ship: boolean): boolean {
    const behind = ship && this.pilot.row < this.ship.row
    return this.on(at) && !behind && isIdle(works, reach)
  }

  /* On the pilot as he is seen. */
  on({ x, y }: { x: number; y: number }): boolean {
    const { pilot, here } = this
    const up = here.y(pilot.row, pilot.col) - y
    return Math.abs(x - here.x(pilot.col)) < BODY_AT.half && up > BODY_AT.under && up < BODY_AT.top
  }

  /* A step of his way; where there is none he stands and shakes his head. */
  private walk(dt: number, will: Pick<Will, 'x' | 'y'>, works: Works, spent: boolean): void {
    const { pilot } = this
    if (spent) {
      pilot.stop()
      return
    }
    const blocked = (col: number, row: number): boolean => this.blockedBy(works, col, row)
    if (this.way.lead(dt, pilot, blocked) && this.held <= LEAD_S) {
      pilot.nay = NAY.s
    }
    if (pilot.step(dt, will.x, will.y, this.here, blocked)) {
      this.tread()
    }
  }

  /* A boot comes down: a print, or rings and what comes off it in the water. */
  private tread(): void {
    const { pilot, puffs, tracks } = this
    if (this.here.wet(pilot.col, pilot.row) === 0) {
      tracks.print(pilot.col + (Math.floor(pilot.gait * 2) % 2 === 0 ? -1 : 1), pilot.row)
      puffs.add({ x: pilot.col, y: pilot.row, z: 0, vx: 0, vy: 0, vz: 4, life: 0.5, r: 0.9, grow: 1.6, c: puffs.dust, a: 0.35, on: this.here.height(pilot.col, pilot.row) })
      return
    }
    tracks.ring(pilot.col, pilot.row)
    puffs.splash(pilot.col, pilot.row, this.wade(pilot) ? [SPRAY[0], SPORES] : SPRAY)
  }

  climb(dt: number, wait: number): void {
    this.pilot.climb = wait * LADDER.pace
    this.pilot.gait += dt * 2
  }

  /* `borne` paints what he has in his hands; `hold`: what one is stretched out to. */
  things(p: Screen, t: number, hold: Hold | null, borne: () => void): Standing[] {
    const paint = (): void => {
      const { pilot, here } = this
      p.carry(here.x(pilot.col), here.y(pilot.row, pilot.col) - pilot.climb, () => {
        paintPilot(p, pilot, here, t, hold)
        borne()
      })
    }
    return [{ row: this.pilot.row, paint }]
  }
}
