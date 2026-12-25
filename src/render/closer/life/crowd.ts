import { STATUS, type Layers } from '../layers'
import { smoothstep } from '../land/noise'
import { QUARTER, SQUARE_R } from '../plan/streets.constants'
import type { Brush } from './brush'
import { COATS, DOORS, DUSK, FOOT_HALF, HEADS, OUT, PACE, PEOPLE, STAY } from './life.constants'
import { Draws } from '../draws'
import { Movers } from './movers'
import type { CityNet } from './net'

const DOING = { home: 0, out: 1, stay: 2, back: 3 } as const
/* How many homes are tried before one stays in. */
const TRIES = 5

/* The people of a town, each a single pixel wide: out of a door, along the streets to the market, to work, to the water, to a neighbour or out through the gate, a while there, and home again; at dusk all but a few go in. */
export class Crowd {
  private readonly go: Movers
  private readonly doing = new Uint8Array(PEOPLE)
  private readonly wait = new Float32Array(PEOPLE)
  private readonly home = new Int16Array(PEOPLE)
  private readonly draws: Draws
  private readonly spotAt = { x: 0, y: 0 }
  private begun = false
  private doors = 0
  /* How many are out of doors now. */
  out = 0

  constructor(seed: number, private readonly net: CityNet) {
    this.go = new Movers(PEOPLE, net, FOOT_HALF)
    this.draws = new Draws(seed ^ 0x70656f70)
  }

  /* `up` is the height of the star, `share` the part of the people who still go about in the town's trouble, `flee` whether they leave by the gates. */
  step(dt: number, layers: Layers, up: number, share: number, flee: boolean): void {
    const day = DUSK.left + (1 - DUSK.left) * smoothstep(DUSK.to, DUSK.from, up)
    const wanted = layers.now === 0 ? 0 : Math.min(PEOPLE, (OUT.least + layers.now * OUT.perLot) * day * share)
    this.doors = this.begun ? Math.min(4, this.doors + dt * (0.5 + (wanted * DOORS) / 100)) : PEOPLE
    for (let k = 0; k < PEOPLE; k++) {
      if (this.doing[k] === DOING.home) {
        if (k < wanted && this.doors >= 1) {
          this.doors--
          this.setOut(k, layers, flee, !this.begun)
        }
        continue
      }
      this.walk(k, dt, k >= wanted)
    }
    this.begun = true
  }

  private walk(k: number, dt: number, late: boolean): void {
    if (this.doing[k] === DOING.stay) {
      this.wait[k] -= late ? dt * 4 : dt
      if (this.wait[k] <= 0) {
        this.goHome(k)
      }
      return
    }
    if (!this.go.step(k, dt)) {
      return
    }
    if (this.doing[k] === DOING.back) {
      this.doing[k] = DOING.home
      this.out--
      return
    }
    this.doing[k] = DOING.stay
    this.wait[k] = this.draws.within(STAY)
  }

  private setOut(k: number, layers: Layers, flee: boolean, midway: boolean): void {
    const { net, draws, go } = this
    for (let t = 0; t < TRIES; t++) {
      const lot = Math.floor(draws.next() * layers.now)
      const goal = this.goalOf(lot, layers, flee)
      if (layers.status[lot] !== STATUS.built || !go.lay(k, net.door[lot], goal, layers.now)) {
        continue
      }
      this.home[k] = lot
      go.pace[k] = draws.within(PACE)
      go.side[k] = 0.35 + draws.next() * 0.65
      go.put(k, net.doorX[lot], net.doorY[lot])
      go.toX[k] = this.spotAt.x
      go.toY[k] = this.spotAt.y
      this.doing[k] = DOING.out
      this.out++
      if (midway) {
        go.skip(k, draws.next())
      }
      return
    }
  }

  /* Where one goes, and the spot to stand on there. */
  private goalOf(lot: number, layers: Layers, flee: boolean): number {
    const { net, draws } = this
    const u = draws.next()
    if (net.gates.length > 0 && (flee ? u < 0.85 : u < 0.2)) {
      return this.spot(net.gates[Math.floor(draws.next() * net.gates.length)], 1)
    }
    if (u < 0.5) {
      return this.spot(0, SQUARE_R * 0.8)
    }
    const green = u < 0.68 ? net.greens[Math.floor(draws.next() * net.greens.length)] : -1
    if (green >= 0 && net.need[green] <= layers.now) {
      return this.spot(green, 5)
    }
    const work = u < 0.82 ? QUARTER.harbour : u < 0.9 ? QUARTER.works : -1
    for (let t = 0; t < TRIES; t++) {
      const other = Math.floor(draws.next() * layers.now)
      if (other !== lot && net.door[other] >= 0 && (work < 0 || net.quarter[other] === work)) {
        return this.spot(net.door[other], 1.4)
      }
    }
    return this.spot(0, SQUARE_R * 0.8)
  }

  private spot(point: number, r: number): number {
    const a = this.draws.next() * Math.PI * 2
    const d = Math.sqrt(this.draws.next()) * r
    this.spotAt.x = this.net.x[point] + Math.cos(a) * d
    this.spotAt.y = this.net.y[point] + Math.sin(a) * d
    return point
  }

  private goHome(k: number): void {
    const { net, go } = this
    go.turnBack(k)
    go.toX[k] = net.doorX[this.home[k]]
    go.toY[k] = net.doorY[this.home[k]]
    this.doing[k] = DOING.back
  }

  draw(brush: Brush): void {
    const { go } = this
    for (let k = 0; k < PEOPLE; k++) {
      if (this.doing[k] === DOING.home) {
        continue
      }
      brush.dot(go.x[k], go.y[k], go.z[k], COATS[(k * 7) % COATS.length])
      brush.dot(go.x[k], go.y[k], go.z[k] + 1, HEADS[k % HEADS.length])
    }
  }
}
