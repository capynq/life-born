import { clamp, hash, TAU, turnTo, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Needs } from '../../flight/needs'
import { between } from '../../base/tint'
import { GLASS } from '../../paint/ship.constants'
import { newWear, readWear } from '../../paint/shipWear'
import { HEAD_AT, type Body } from './body'
import { inksIn, lightMesh, type Gloss, type Lamp, type Lights } from './light'
import type { Mesh } from './mesh'
import { ANEW, DEEP, DOME, FIRST_LIGHT, GLOW, LAMP_FROM, LAMPS, LATE_LIGHT, PUFFS, SHINE, TUMBLE } from './near.constants'
import { litOf, Raster, type Paint } from './raster'
import { inkOf, type Point } from './skin'
import { across, down, inHer, near, turnInto, type Turn } from './turn'
import { Shipyard } from './shipyard'
import { LooseWire } from './wire'

const SKIN = SHINE.skin
const MOST_POINTS = 2400
/* So far from her middle nothing of her reaches, in halves of her length. */
const REACH = 1.16

/* Places on her by which one sees how far she has moved. */
const MARKS: readonly Point[] = [[1, 0, 0], [0, 0.8, 0], [0, 0, 0.4]]

/* Where she stands on the picture and in what light. */
export interface Stand {
  x: number
  y: number
  /* Her length in cells. */
  len: number
  /* Which way the great light lies on the picture, how strong it is, and how much of it is still fire, 0 to 1. */
  light: number
  much: number
  fire: number
  /* How far her own lamps have come on, 0 to 1. */
  awake: number
}

/* The ship from near: a real body in space, lit by what shines about her, with the pilot under his glass. */
export class NearShip {
  heading = -0.5
  /* How fast she goes round, and how much of her tumbling is left, 1 to 0. */
  spin = 0
  loose = 1
  /* Whether the pilot is under his glass. */
  manned = true
  private about = 0.7
  private t = 0
  private lookX = 0
  private lookY = 0
  private gaze = 0
  private body: Body | null = null
  private yard: Shipyard | null = null
  private readonly turn: Turn = new Float32Array(9)
  private readonly headTurn: Turn = new Float32Array(9)
  private readonly lit = litOf(MOST_POINTS)
  private readonly raster = new Raster()
  private readonly wire: LooseWire
  private readonly panel: Lamp = { at: [DOME.u + 0.15, 0, 0.13], much: 0.8 }
  private readonly ember: Lamp = { at: [-0.98, 0, 0.02], much: 0.4 }
  private readonly look: Paint = { inks: new Uint32Array(0), fine: 1, clear: -1 }
  private burnt = 1
  /* Seconds since her body was painted, and where the places of `MARKS` stood then. */
  private old = 0
  private readonly stood = new Float32Array(MARKS.length * 2)

  constructor(private readonly calm: boolean) {
    this.wire = new LooseWire(calm)
  }

  /* One piece of her a call, with the wounds she has; true once all of her is there. */
  bake(needs: Needs): boolean {
    if (this.body === null) {
      this.yard ??= new Shipyard(readWear(newWear(), needs))
      this.body = this.yard.step()
      this.burnt = clamp((1 - needs.parts.engine) * 2)
      this.wire.torn = this.burnt > 0.1 ? 1 : 0
    }
    return this.body !== null
  }

  /* `x` and `y`, -1 to 1: where the pointer is on the picture; `push` turns her by hand. */
  step(dt: number, x: number, y: number, push: number): void {
    this.t += dt
    this.old += dt
    const free = this.calm ? 0 : (TUMBLE.round + this.spin) * this.loose
    this.spin *= Math.exp(-dt / TUMBLE.calms)
    this.heading += (free + push) * dt
    this.about += this.calm ? 0 : TUMBLE.leans * dt
    const f = Math.min(1, dt * TUMBLE.eager)
    this.lookX += (x - this.lookX) * f
    this.lookY += (y - this.lookY) * f
    const to = clamp(turnTo(this.heading, Math.atan2(y, x)), -1.3, 1.3) * clamp(Math.hypot(x, y) * 3)
    this.gaze += (to - this.gaze) * f
    this.wire.step(dt, this.spin)
  }

  /* Her place on the picture, for what is on her: the glass over the pilot comes to the middle the nearer one is. */
  windowAt(size: number): { x: number; y: number } {
    this.set()
    const p: Point = [DOME.u, 0, DOME.z]
    return { x: across(this.turn, p) * size, y: down(this.turn, p) * size }
  }

  private set(): void {
    const lean = this.calm ? TUMBLE.calmLean : TUMBLE.lean * (0.72 + 0.28 * Math.sin(this.t * TUMBLE.breathes))
    const own = lean * this.loose
    const looks = TUMBLE.looks * this.loose
    /* Two leans become one: her own about its line, and the pointer's. */
    const a = Math.cos(this.about) * own - this.lookY * looks
    const b = Math.sin(this.about) * own + this.lookX * looks
    turnInto(this.turn, this.heading, Math.atan2(b, a), Math.hypot(a, b))
  }

  paint(s: Screen, at: Stand): void {
    const { body, raster } = this
    if (body === null) {
      return
    }
    const size = at.len / 2
    this.set()
    this.smoke(s, at, size)
    if (this.moved(at, size) > ANEW.moved || this.old >= ANEW.everyS || !raster.fits(s)) {
      const r = size * REACH
      raster.open(s.w, s.h, at.x - r, at.y - r, at.x + r, at.y + r)
      this.whole(body, at, size)
      this.old = 0
      this.marks(at, size, (k, v) => {
        this.stood[k] = v
      })
    }
    raster.lay(s)
    this.wire.paint(s, raster, this.turn, at.x, at.y, size)
    this.shine(s, at, size)
  }

  private marks({ x, y }: Stand, size: number, each: (k: number, v: number) => void): void {
    MARKS.forEach((p, k) => {
      each(k * 2, x + across(this.turn, p) * size)
      each(k * 2 + 1, y + down(this.turn, p) * size)
    })
  }

  /* How many cells she has moved, turned or grown since her body was painted. */
  private moved(at: Stand, size: number): number {
    let most = 0
    this.marks(at, size, (k, v) => {
      most = Math.max(most, Math.abs(v - this.stood[k]))
    })
    return most
  }

  private whole(body: Body, at: Stand, size: number): void {
    const { turn, look } = this
    const breath = 0.62 + 0.2 * Math.sin(this.t * 1.3) + 0.1 * Math.sin(this.t * 3.7)
    this.panel.much = 0.55 + 0.75 * at.awake
    this.ember.much = this.burnt * breath * 0.5
    const flat = Math.sqrt(1 - LAMP_FROM.front ** 2)
    const lights: Lights = {
      way: inHer(turn, Math.cos(at.light) * flat, Math.sin(at.light) * flat, LAMP_FROM.front),
      eye: inHer(turn, 0, 0, 1),
      much: at.much,
      lamps: [this.wire.lamp, this.panel, this.ember],
    }
    const tint = between(LATE_LIGHT, FIRST_LIGHT, at.fire)
    look.inks = inksIn(tint, breath, 0.55 + 0.45 * at.awake)
    look.clear = -1
    for (const mesh of body.parts) {
      this.piece(mesh, at, size, lights)
    }
    if (this.manned) {
      this.head(body.head, at, size, lights)
    }
    look.clear = inkOf(GLASS)
    this.piece(body.dome, at, size, lights, SHINE.glass)
  }

  private piece(mesh: Mesh, { x, y }: Stand, size: number, lights: Lights, gloss: Gloss = SKIN): void {
    this.look.fine = clamp(1.3 - (mesh.skin.fine / size) * 0.32, 0.1)
    lightMesh(this.lit, mesh, { turn: this.turn, x, y, size }, lights, gloss)
    this.raster.draw(mesh, this.lit, this.look)
  }

  /* His head turns by itself, after the pointer; it is drawn about its own middle. */
  private head(mesh: Mesh, at: Stand, size: number, { eye, way, much, lamps }: Lights): void {
    const { turn, headTurn, gaze } = this
    const c = Math.cos(gaze)
    const n = Math.sin(gaze)
    for (let q = 0; q < 3; q++) {
      headTurn[q] = turn[q] * c + turn[3 + q] * n
      headTurn[3 + q] = turn[3 + q] * c - turn[q] * n
      headTurn[6 + q] = turn[6 + q]
    }
    const own = ([a, b, z]: readonly [number, number, number]): [number, number, number] => [a * c + b * n, b * c - a * n, z]
    const far = near(turn, HEAD_AT)
    const k = size / (1 - far * DEEP)
    const lights: Lights = { eye: own(eye), way: own(way), much, lamps: lamps.map((l) => ({ much: l.much, at: own([l.at[0] - HEAD_AT[0], l.at[1] - HEAD_AT[1], l.at[2] - HEAD_AT[2]]) })) }
    this.look.fine = clamp(1.3 - (mesh.skin.fine / size) * 0.32, 0.1)
    lightMesh(this.lit, mesh, { turn: headTurn, x: at.x + across(turn, HEAD_AT) * k, y: at.y + down(turn, HEAD_AT) * k, size: k }, lights, SKIN)
    for (let i = 0; i < mesh.count; i++) {
      this.lit.z[i] += far
    }
    this.raster.draw(mesh, this.lit, this.look)
  }

  /* Breaths of smoke that leave the burnt engine and thin out. */
  private smoke(s: Screen, at: Stand, size: number): void {
    const { count, lifeS, far, root } = PUFFS
    for (let k = 0; k < count; k++) {
      const all = this.t / lifeS + k / count
      const n = Math.floor(all) * count + k
      const f = all - Math.floor(all)
      const p: Point = [root[0] - far * f, root[1] + (hash(n, 31) - 0.5) * 0.5 * f, root[2] + (hash(n, 32) - 0.3) * 0.3 * f]
      const x = at.x + across(this.turn, p) * size
      const y = at.y + down(this.turn, p) * size
      s.glow(x, y, size * (0.07 + 0.2 * f), GLOW.smoke, 0.42 * this.burnt * Math.sin(Math.sqrt(f) * Math.PI), 5)
      if (f < 0.35) {
        const e = hash(n, 33) * TAU
        s.add(x + Math.cos(e) * size * 0.05, y + Math.sin(e) * size * 0.05, ...GLOW.ember, (1 - f / 0.35) * 0.8 * this.burnt)
      }
    }
  }

  private shine(s: Screen, at: Stand, size: number): void {
    const { turn, raster } = this
    const dot = (p: Point, r: number, c: RGB, a: number): void => {
      const z = near(turn, p)
      const k = size / (1 - z * DEEP)
      const x = at.x + across(turn, p) * k
      const y = at.y + down(turn, p) * k
      if (raster.at(x, y) <= z + 0.05) {
        s.glow(x, y, Math.max(1.5, r * size), c, a, 5)
      }
    }
    dot([DOME.u + 0.13, 0, 0.3], 0.3, GLOW.panel, 0.14 + 0.1 * at.awake)
    dot([DOME.u - 0.04, 0, 0.4], 0.62, GLOW.window, 0.42 * at.awake)
    for (const { at: p, ink, beats } of LAMPS) {
      const a = at.awake * (beats ? 0.45 + 0.4 * Math.sin(this.t * 2.6) : 0.8)
      dot(p, 0.17, ink, a)
      dot(p, 0.03, ink, a * 1.4)
    }
  }
}
