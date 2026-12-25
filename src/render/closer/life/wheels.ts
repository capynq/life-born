import { ERA } from '../../../systems/world/config'
import type { Layers } from '../layers'
import { M } from '../mats.constants'
import { WAY } from '../plan/streets.constants'
import type { Brush } from './brush'
import { CARS, CARTS, CAR_COATS, LOTS_A_WHEEL, RIG, RIG_LONG, RIG_PACE, TRAIL, TRAMS, WHEELS } from './life.constants'
import { Draws } from '../draws'
import { Movers } from './movers'
import type { CityNet } from './net'

const PITCH = 0.9
const GOAL_TRIES = 6
const BROAD: ReadonlySet<number> = new Set([WAY.main, WAY.grand, WAY.quay])
/* From this height of the star down wheels carry a light. */
const LIT_BELOW = 0.06

/* Carts, trams, cars and pods on the great roads, the quays and round the market. Each leaves a trail of where it has been and is drawn along it, so a long one bends round a corner. */
export class Wheels {
  private readonly go: Movers
  private readonly draws: Draws
  private readonly rig = new Uint8Array(WHEELS).fill(255)
  private readonly from = new Int16Array(WHEELS)
  private readonly wait = new Float32Array(WHEELS)
  private readonly trailX = new Float32Array(WHEELS * TRAIL)
  private readonly trailY = new Float32Array(WHEELS * TRAIL)
  private readonly trailZ = new Float32Array(WHEELS * TRAIL)
  private readonly head = new Uint8Array(WHEELS)
  private readonly filled = new Uint8Array(WHEELS)
  private begun = false

  constructor(seed: number, private readonly net: CityNet) {
    this.go = new Movers(WHEELS, net)
    this.draws = new Draws(seed ^ 0x77686565)
  }

  step(dt: number, layers: Layers, era: number, share: number): void {
    const most = Math.floor((layers.now / LOTS_A_WHEEL) * share)
    const [carts, trams, cars] = [CARTS[era], TRAMS[era], CARS[era]]
    for (let k = 0; k < WHEELS; k++) {
      const rig = k < carts ? RIG.cart : k < carts + trams ? RIG.tram : k < carts + trams + cars ? (era >= ERA.interstellar ? RIG.pod : RIG.car) : 255
      if (this.rig[k] !== 255 && (this.rig[k] !== rig || k >= most)) {
        this.rig[k] = 255
      }
      if (rig === 255 || k >= most) {
        continue
      }
      if (this.rig[k] === 255) {
        this.enter(k, rig, layers)
      } else {
        this.drive(k, dt, layers)
      }
    }
    this.begun = true
  }

  private enter(k: number, rig: number, layers: Layers): void {
    const { net, draws, go } = this
    const start = net.gates.length > 0 && draws.next() < 0.7 ? net.gates[Math.floor(draws.next() * net.gates.length)] : 0
    this.from[k] = start
    if (!this.onward(k, layers)) {
      return
    }
    this.rig[k] = rig
    go.pace[k] = RIG_PACE[rig] * (0.85 + draws.next() * 0.3)
    go.side[k] = rig === RIG.tram ? 0.3 : 0.55
    go.put(k, net.x[start], net.y[start])
    if (!this.begun) {
      go.skip(k, draws.next())
    }
    this.filled[k] = 0
    this.wait[k] = 0
  }

  /* The next goal: a gate, the market, or any broad street's house. */
  private onward(k: number, layers: Layers): boolean {
    const { net, draws, go } = this
    for (let t = 0; t < GOAL_TRIES; t++) {
      const u = draws.next()
      let goal = 0
      if (u < 0.5 && net.gates.length > 0) {
        goal = net.gates[Math.floor(draws.next() * net.gates.length)]
      } else if (u < 0.8) {
        goal = net.door[Math.floor(draws.next() * layers.now)]
      }
      if (goal >= 0 && goal !== this.from[k] && (goal === 0 || BROAD.has(net.kind[goal])) && go.lay(k, this.from[k], goal, layers.now)) {
        this.from[k] = goal
        go.toX[k] = net.x[goal]
        go.toY[k] = net.y[goal]
        return true
      }
    }
    return false
  }

  private drive(k: number, dt: number, layers: Layers): void {
    const { go, net } = this
    if (this.wait[k] > 0) {
      this.wait[k] -= dt
      if (this.wait[k] <= 0 && !this.onward(k, layers)) {
        this.wait[k] = 2
      }
      return
    }
    if (go.step(k, dt)) {
      if (net.gates.includes(this.from[k])) {
        this.rig[k] = 255
        return
      }
      this.wait[k] = this.rig[k] === RIG.cart ? 6 + this.draws.next() * 14 : 1.5 + this.draws.next() * 4
    }
    this.mark(k)
  }

  private mark(k: number): void {
    const { go } = this
    const at = k * TRAIL + this.head[k]
    if (this.filled[k] > 0 && Math.hypot(go.x[k] - this.trailX[at], go.y[k] - this.trailY[at]) < PITCH) {
      return
    }
    this.head[k] = (this.head[k] + 1) % TRAIL
    this.filled[k] = Math.min(TRAIL, this.filled[k] + 1)
    const next = k * TRAIL + this.head[k]
    this.trailX[next] = go.x[k]
    this.trailY[next] = go.y[k]
    this.trailZ[next] = go.z[k]
  }

  draw(brush: Brush, up: number): void {
    const dark = up < LIT_BELOW
    for (let k = 0; k < WHEELS; k++) {
      const rig = this.rig[k]
      if (rig === 255) {
        continue
      }
      /* The far end first, so a rig coming toward the eye covers its own tail. */
      for (let n = Math.min(this.filled[k], RIG_LONG[rig]) - 1; n >= 0; n--) {
        const at = k * TRAIL + ((this.head[k] - n + TRAIL) % TRAIL)
        this.part(brush, k, n, this.trailX[at], this.trailY[at], this.trailZ[at], dark)
      }
    }
  }

  /* The piece `n` steps behind the front. */
  private part(brush: Brush, k: number, n: number, x: number, y: number, z: number, dark: boolean): void {
    const rig = this.rig[k]
    if (rig === RIG.cart) {
      if (n < 2) {
        brush.dot(x, y, z, M.dark)
        brush.dot(x, y, z + 1, (k & 1) === 0 ? M.timberDark : M.hide)
      } else {
        brush.dot(x, y, z, M.timberDark)
        brush.dot(x, y, z + 1, M.timber)
        brush.dot(x, y, z + 2, (k % 3) === 0 ? M.peopleA : (k % 3) === 1 ? M.canvas : M.thatch)
      }
    } else if (rig === RIG.tram) {
      for (const dx of [0, 1]) {
        brush.dot(x, y, z, M.dark, dx)
        brush.dot(x, y, z + 1, M.peopleA, dx)
        brush.dot(x, y, z + 2, dark ? M.lit : n % 2 === 0 ? M.glassA : M.canvas, dx)
        brush.dot(x, y, z + 3, M.metalB, dx)
      }
    } else {
      const lift = rig === RIG.pod ? 1 : 0
      const coat = CAR_COATS[k % CAR_COATS.length]
      brush.dot(x, y, z + lift, coat)
      brush.dot(x, y, z + lift + 1, n === 1 ? M.glassA : coat)
      if (lift === 1) {
        brush.dot(x, y, z, dark ? M.litCool : M.dark)
      }
    }
    if (dark && n === 0) {
      brush.dot(x, y, z + 1, rig === RIG.pod ? M.litCool : M.lit)
    }
  }
}
