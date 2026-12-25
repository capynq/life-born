import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { groundAt } from '../hands/bench'
import { TORCH } from '../hands/hands.constants'
import type { Works } from '../hands/works'
import type { Reach } from '../hands/weld/seam'
import { nearestShallow, pastRound } from './footing'
import { FORE } from './ground/ground.constants'
import type { Cell, Here, Standing } from './here'
import { BODY_AT, LADDER, LEAD_S, ROUND, SPORES, SPRAY } from './land.constants'
import { paintPilot } from './pilot/paintPilot'
import { Pilot } from './pilot/pilot'
import type { Puffs } from './craft/puffs'
import type { Shuttle } from './craft/shuttle'
import type { Tracks } from './view/tracks'
import type { Will } from './will'

/* The pilot out of his ship: where he goes, what his boots leave, and how he comes home. */
export class Afoot {
  readonly pilot = new Pilot()
  private homing = false
  private leads = false
  private held = 0
  /* Where he goes once he is off the ladder. */
  private next: Cell | null = null

  /* `wade` hears of all standing in water and says whether life comes off his boots there. */
  constructor(private readonly here: Here, private readonly ship: Shuttle, private readonly puffs: Puffs, private readonly tracks: Tracks, private readonly wade: (at: Cell) => boolean) {}

  private get door(): Cell {
    return { col: this.ship.col, row: this.ship.row + LADDER.row }
  }

  out(to: Cell | null = null): void {
    const { door } = this
    this.next = to === null ? null : nearestShallow(this.here, to)
    this.homing = false
    this.leads = false
    this.held = 0
    this.pilot.put({ col: door.col, row: door.row - 1 }, { col: door.col + LADDER.out.col, row: door.row + LADDER.out.row })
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
    const reach = works.reach(input, will.x, will.y)
    if (will.click !== null) {
      this.point(will.click, works, reach, onShip(will.click.x, will.click.y))
    }
    this.goOn(will)
    this.held = input.held && this.leads ? this.held + dt : 0
    if (this.held > LEAD_S && !onShip(input.mx, input.my)) {
      pilot.goal = nearestShallow(here, here.under(input.mx, input.my))
    }
    hands.step(dt, reach)
    if (hands.homeward) {
      this.homing = true
      hands.drop()
      pilot.goal = door
    }
    this.homing &&= !will.keys
    pilot.via = pilot.goal === null ? null : this.past(pilot.goal, works)
    if (!hands.busy && pilot.step(dt, will.x, will.y, here, (col, row) => this.blockedBy(works, col, row))) {
      this.tread()
    }
    if (here.wet(pilot.col, pilot.row) > 0) {
      this.wade(pilot)
    }
    const d = Math.hypot(pilot.col - door.col, (pilot.row - door.row) / FORE)
    if ((this.homing && d < LADDER.near) || (d < LADDER.near - 1 && will.y < 0)) {
      pilot.put(door, null)
      pilot.face = 'back'
      return true
    }
    return false
  }

  private goOn(will: Will): void {
    if (will.keys || will.click !== null) {
      this.next = null
    } else if (this.pilot.goal === null && this.next !== null) {
      this.pilot.goal = this.next
      this.next = null
    }
  }

  /* The button went down: the hands first, then the way home, then the way there. On the pilot himself it means neither: that press is kept free, unless he stands behind her and it is she one sees there. */
  private point(at: { x: number; y: number }, works: Works, reach: Reach, ship: boolean): void {
    const { pilot, here, door } = this
    this.homing = false
    this.leads = false
    const behind = ship && pilot.row < this.ship.row
    if (this.on(at) && !behind && isIdle(works, reach)) {
      pilot.goal = null
    } else if (!works.hands.press(reach.x, reach.y, ship)) {
      this.homing = ship
      this.leads = !ship
      pilot.goal = ship ? door : nearestShallow(here, here.under(at.x, at.y))
    }
  }

  /* On the pilot as he is seen. */
  private on({ x, y }: { x: number; y: number }): boolean {
    const { pilot, here } = this
    const up = here.y(pilot.row, pilot.col) - y
    return Math.abs(x - here.x(pilot.col)) < BODY_AT.half && up > BODY_AT.under && up < BODY_AT.top
  }

  /* Round the old ship first, then round her own. */
  private past(goal: Cell, { round }: Works): Cell {
    const to = round === null ? goal : pastRound(this.pilot, goal, round.at, round.r)
    return pastRound(this.pilot, to, this.ship, ROUND.past)
  }

  /* A boot comes down: a print, or rings and what comes off it in the water. */
  private tread(): void {
    const { pilot, puffs, tracks } = this
    if (this.here.wet(pilot.col, pilot.row) === 0) {
      tracks.print(pilot.col + (Math.floor(pilot.gait * 2) % 2 === 0 ? -1 : 1), pilot.row)
      puffs.add({ x: pilot.col, y: pilot.row, z: 0, vx: 0, vy: 0, vz: 4, life: 0.5, r: 0.9, grow: 1.6, c: puffs.dust, a: 0.35 })
      return
    }
    tracks.ring(pilot.col, pilot.row)
    puffs.splash(pilot.col, pilot.row, this.wade(pilot) ? [SPRAY[0], SPORES] : SPRAY)
  }

  climb(dt: number, wait: number): void {
    this.pilot.climb = wait * LADDER.pace
    this.pilot.gait += dt * 2
  }

  /* `borne` paints what he has in his hands. */
  things(p: Screen, borne: () => void): Standing[] {
    const paint = (): void => {
      paintPilot(p, this.pilot, this.here)
      borne()
    }
    return [{ row: this.pilot.row, paint }]
  }
}

/* There is nothing for the hands just there: no seam, no thing on the ground, and he bears none. */
function isIdle({ bench, hands: { held, spots, nearby } }: Works, { x, y }: Reach): boolean {
  return held.item === null && spots.seamAt(x, y, TORCH.seam) === null && nearby.at(x, y) === null && bench.water(groundAt(bench.here, x, y)) === null
}
