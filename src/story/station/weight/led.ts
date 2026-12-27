import type { Screen } from '../../base/screen'
import { stands } from '../drone'
import type { Spot } from '../plans/plan'
import type { Solid } from '../walk/solid'
import { LED, MARK } from './led.constants'
import { paintScope } from './scope'

interface Wants { side: number; up: number }

/* Where the drone can set him down: before his ship, before the door, and all along the roofs. */
export function placesOf(on: Solid): Spot[] {
  const { dock, wayOut } = on.plan
  const all: Spot[] = [{ x: dock.out, y: dock.sole }, { x: wayOut.x, y: wayOut.y }].filter((k) => stands(on, k))
  for (let x = on.from + LED.every / 2; x < on.to; x += LED.every) {
    const y = on.roofAt(x)
    const level = Math.abs(on.roofAt(x - 4) - y) < LED.level && Math.abs(on.roofAt(x + 4) - y) < LED.level
    const at = { x: Math.round(x), y }
    if (level && stands(on, at) && all.every((k) => Math.hypot(k.x - at.x, k.y - at.y) > LED.apart)) {
      all.push(at)
    }
  }
  return all
}

/* His hand on the drone while it draws him: each press of a key goes on to the next place that way, a held one from place to place, and nothing pressed changes nothing. */
export class Led {
  /* The place he chose; null while he leaves it to the drone. */
  at: Spot | null = null
  /* Where it takes him just now, chosen or not; null while it has him not. */
  goal: Spot | null = null
  places: Spot[] = []
  /* For how long it has had him. */
  forS = 0
  private way = { side: 0, up: 0 }
  private dueS = 0
  /* What was held as it took him was for his jets, and counts only once it is let go. */
  private old: Wants | null = null

  constructor(readonly on: Solid) {}

  rest(): void {
    this.at = null
    this.goal = null
    this.places = []
    this.forS = 0
    this.way = { side: 0, up: 0 }
  }

  /* `home` is where it goes by itself. True when he has just chosen another place. */
  step(dt: number, a: Wants, home: Spot): boolean {
    const [side, up] = [Math.sign(a.side), Math.sign(a.up)]
    const { way } = this
    this.forS += dt
    this.goal = this.at ?? home
    if (this.places.length === 0) {
      /* What stands there may be another than the last time. */
      this.places = [home, ...placesOf(this.on)]
      this.old = { side, up }
    }
    if (this.old !== null && (side !== 0 || up !== 0) && side === this.old.side && up === this.old.up) {
      return false
    }
    this.old = null
    this.dueS = side === way.side && up === way.up ? this.dueS - dt : 0
    if ((side === 0 && up === 0) || this.dueS > 0 || this.forS > LED.mostS) {
      this.way = { side, up }
      return false
    }
    this.dueS = side === way.side && up === way.up ? LED.nextS : LED.firstS
    this.way = { side, up }
    const to = this.next(side, up, this.at ?? home)
    this.at = to ?? this.at
    this.goal = this.at ?? home
    return to !== null
  }

  /* The next place that lies his way, rather straight on than aside. */
  private next(side: number, up: number, now: Spot): Spot | null {
    const long = Math.hypot(side, up)
    let best: Spot | null = null
    let least = Infinity
    for (const k of this.places) {
      const [dx, dy] = [k.x - now.x, now.y - k.y]
      const on = (dx * side + dy * up) / long
      const far = on + (Math.abs(dx * up - dy * side) / long) * LED.aside
      if (on > LED.least && far < least) {
        least = far
        best = k
      }
    }
    return best
  }
}

/* The place it takes him to: in the drone's picture while it is out of sight, and there four corners round where he will stand. `him`: where he is. */
export function paintLed(s: Screen, X: number, Y: number, led: Led, him: Spot, t: number): void {
  const { goal } = led
  if (goal === null) {
    return
  }
  const { edge } = MARK
  const [x, y] = [X + goal.x, Y + goal.y]
  if (x > edge && x < s.w - edge && y > edge && y < s.h) {
    paintMark(s, X, Y, goal, t)
  } else {
    paintScope(s, led.on, led, { x: X + him.x, y: Y + him.y }, t)
  }
}

function paintMark(s: Screen, X: number, Y: number, { x, y }: Spot, t: number): void {
  const { c, half, high, arm, breath, rate, glow } = MARK
  const out = Math.round(half + Math.sin(t * rate) * breath)
  const [cx, foot] = [X + Math.floor(x), Y + Math.floor(y) - 1]
  for (const way of [-1, 1]) {
    for (let k = 0; k < arm; k++) {
      s.ink(cx + way * (out - k), foot, c)
      s.ink(cx + way * out, foot - k, c)
      s.ink(cx + way * (out - k), foot - high, c)
      s.ink(cx + way * out, foot - high + k, c)
    }
  }
  s.glow(cx, foot, glow, c, 0.35, 4)
}
