import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { paintHaze } from '../dash/haze'
import type { Voice } from '../dash/answer/voice'
import { goalX, goalY } from '../flight/course'
import type { Flight } from '../flight/flight'
import type { Input } from '../flight/input'
import type { Hands } from '../flight/pilot'
import { BESIDE } from '../flight/ship.constants'
import type { Glint } from '../glint/glint'
import type { Rift } from '../glint/rift'
import type { WorldMarks } from '../grow/worldMarks'
import type { GlobeClient } from '../globes/globeClient'
import { paintMark, paintPointer } from '../paint/pointer'
import { RockPaint } from '../paint/rockPaint'
import { Shade } from '../paint/shade'
import { newPose, paintFlames, ShipPaint, WHOLE } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import { paintDust, paintFar } from '../paint/space'
import { SunLight } from '../paint/sunPaint'
import { TrailPaint } from '../paint/trailPaint'
import { WorldPaint } from '../paint/worldPaint'
import type { Scout } from '../scan/space/scout'
import { starInk } from '../sky/starInk'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import { ORDER } from './play.constants'
import type { Cabin } from './cabin'
import type { Scene } from './scene'

/* Paints what lies behind everything of the system. */
export type SkyPainter = (s: Screen) => void

/* She flies among the worlds of one star. It is kept while a landing runs in its place, and goes on where she comes up again. */
export class FlightScene implements Scene {
  /* How far the cockpit's sill has come up, 0 to 1. */
  share = 1
  /* What steers her; nothing does while she arrives. */
  hands: Hands
  readonly pose = newPose()
  /* Her scanner, once she has a star to use it at. */
  scout: Scout | null = null
  /* What else is there besides the worlds. */
  beside: { beside(s: Screen): void } | null = null
  /* What her eye shows on the worlds she has read. */
  marks: WorldMarks | null = null
  /* The old ship's metal in the sun. */
  glint: Glint | null = null
  /* The light in the cleft. */
  rift: Rift | null = null
  /* What her gauges tell. */
  voice: Voice | null = null
  private readonly wear = newWear()
  private readonly ship = new ShipPaint()
  private readonly trail = new TrailPaint()
  private readonly stones = new RockPaint()
  private readonly shade = new Shade()
  private readonly lamp = { x: 0, y: 0, a: 0 }
  private readonly worlds: WorldPaint
  private readonly light: SunLight
  private readonly sunInk: RGB
  private due = 0
  private w = 720
  private h = 450

  /* `gameTime` is the game's own time when she came: the worlds turn on from there. */
  constructor(readonly flight: Flight, private readonly cabin: Cabin, private readonly globes: GlobeClient, private readonly input: Input, gameTime: number, public sky: SkyPainter) {
    this.hands = input
    this.sunInk = starInk(flight.system.facts.mass / GAME_MASS_PER_SUN)
    this.worlds = new WorldPaint(globes, flight.system, gameTime)
    this.light = new SunLight(this.sunInk)
  }

  get dash(): Cabin['dash'] {
    return this.cabin.dash
  }

  fit(s: Screen): void {
    this.w = s.w
    this.h = s.h
  }

  step(dt: number): void {
    const { flight: f } = this
    if (this.share >= 1) {
      this.voice?.step(dt, this.w, this.h)
    }
    f.far.sought = [this.glint?.sought ?? null, this.rift?.sought ?? null]
    f.step(dt, this.hands, this.w, this.h)
    this.dash.step(dt, f.shove)
    this.scout?.step(dt, this.share >= 1, this.h)
    this.marks?.step(dt)
    this.glint?.step()
    this.rift?.step()
    this.due -= dt
    if (this.due <= 0) {
      this.due = ORDER.everyS
      const { x, y, vx, vy } = f.ship
      this.globes.sort(f.system, x + vx * ORDER.aheadS, y + vy * ORDER.aheadS, f.pilot.goal?.world?.id ?? -1)
    }
  }

  paint(s: Screen, nowS: number): void {
    this.stand()
    this.outside(s, nowS)
    this.inside(s)
  }

  /* Where and how she stands on the picture; an arrival bends it after. */
  stand(): void {
    const { pose: p, flight: f } = this
    const { ship } = f
    p.x = f.lens.px
    p.y = f.lens.py
    p.heading = ship.heading
    p.bank = ship.bank.x
    p.len = f.size
    p.light = Math.atan2(-ship.y, -ship.x)
    p.main = ship.main.x * f.needs.cough
    p.boost = ship.boost.x
    p.heat = ship.field.heat
    Object.assign(p, WHOLE)
  }

  /* `round`: what is painted over all that lies round her, and under her. */
  outside(s: Screen, nowS: number, round?: (s: Screen) => void): void {
    const { flight: f, pose, lamp } = this
    const { lens, ship, system, camera } = f
    const { field } = ship
    const vx = ship.vx - field.vx
    const vy = ship.vy - field.vy
    this.sky(s)
    paintDust(s, camera, lens, vx, vy, false)
    this.light.under(s, lens, system.sunR)
    this.worlds.sun(s, lens, f.t, nowS)
    this.light.over(s, lens, system.sunR)
    this.worlds.paint(s, lens, f.t, nowS)
    const near = system.anchor?.near ?? 0
    if (near < 1) {
      paintFar(s, f.far, this.sunInk, f.t, 1 - near)
    }
    this.beside?.beside(s)
    this.rift?.paint(s)
    this.marks?.paint(s)
    this.glint?.paint(s)
    lamp.x = ship.x - Math.cos(ship.heading) * 14
    lamp.y = ship.y - Math.sin(ship.heading) * 14
    lamp.a = 0.25 + 0.75 * ship.main.x
    this.stones.paint(s, lens, f.rocks, f.t, lamp)
    const { mark, markShare } = f.pilot
    if (mark !== null) {
      paintMark(s, lens.x(goalX(mark)), lens.y(goalY(mark)), markShare)
    }
    round?.(s)
    pose.shade = this.shade.step(s, pose.x, pose.y, pose.len)
    this.trail.paint(s, lens, f.trail)
    readWear(this.wear, f.needs)
    paintFlames(s, pose, this.wear, f.t)
    this.ship.paint(s, pose, this.wear, f.t)
    paintDust(s, camera, lens, vx, vy, true)
    this.scout?.paint(s, pose)
  }

  /* She alone, lying still at a place of the picture. */
  lying(s: Screen, x: number, y: number): void {
    Object.assign(this.pose, { x, y, heading: -Math.PI / 2, bank: 0, len: BESIDE, main: 0, boost: 0, shade: 0 })
    readWear(this.wear, this.flight.needs)
    this.ship.paint(s, this.pose, this.wear, this.flight.t)
  }

  /* Her window, her sill, and the pointer over all of it. `felt` below 1 lets less of the thin air into the picture. */
  inside(s: Screen, felt = 1): void {
    this.sill(s, felt)
    if (this.share >= 1) {
      this.voice?.paint(s)
    }
    if (this.input.seen) {
      paintPointer(s, this.input.mx, this.input.my, this.input.held)
    }
  }

  /* Beside a dark station the picture closes in as well when he is out of her and her sill is down. */
  sill(s: Screen, felt = 1): void {
    const { needs, system } = this.flight
    const thin = needs.breath.want * felt
    this.dash.narrow.paint(s, thin * Math.max(this.share, system.anchor?.near ?? 0))
    this.cabin.glass.paint(s, needs.mist * this.share, 1 - (1 - needs.shown.window.x) * this.share, felt)
    paintHaze(s, thin * this.share, needs.breath.out)
    if (this.share > 0) {
      this.dash.paint(s, needs, this.share)
    }
  }
}
