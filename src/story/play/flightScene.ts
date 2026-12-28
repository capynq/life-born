import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { paintHaze } from '../dash/haze'
import type { Voice } from '../dash/answer/voice'
import type { Beacon } from '../hints/road/beacon'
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
import { paintShadow } from '../flight/meeting/shadow'
import { newPose, paintFlames, ShipPaint, WHOLE } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import { paintDust } from '../view/dust'
import { paintFar } from '../paint/space'
import { SunLight } from '../paint/sunPaint'
import { TrailPaint } from '../paint/trailPaint'
import { WholePaint } from '../paint/whole/wholePaint'
import { WorldPaint } from '../paint/worldPaint'
import type { Rounds } from '../rounds/rounds'
import type { Scout } from '../scan/space/scout'
import { starInk } from '../sky/starInk'
import { nearestOf } from '../system/anchor'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import { ORDER, SILL_EAGER } from './play.constants'
import type { Cabin } from './cabin'
import type { Scene } from './scene'

/* Paints what lies behind everything of the system. */
export type SkyPainter = (s: Screen) => void

/* How she lies: her size, 1 for her own cells, where her star stands, how much of its light is kept from her, and how far she is tipped. */
interface Lying { size?: number; light?: number; night?: number; lean?: number }

/* She flies among the worlds of one star. It is kept while a landing runs in its place, and goes on where she comes up again. */
export class FlightScene implements Scene {
  /* How far the cockpit's sill has come up, 0 to 1. */
  share = 1
  /* What steers her; nothing does while she arrives. */
  hands: Hands
  readonly pose = newPose()
  /* Her scanner, once she has a star to use it at. */
  scout: Scout | null = null
  /* What he knows of the worlds. */
  rounds: Rounds | null = null
  /* What else is there besides the worlds. */
  readonly beside: { beside(s: Screen): void }[] = []
  /* What her eye shows on the worlds she has read. */
  marks: WorldMarks | null = null
  /* The old ship's metal in the sun. */
  glint: Glint | null = null
  /* The light in the cleft. */
  rift: Rift | null = null
  /* What her gauges tell. */
  voice: Voice | null = null
  beacon: Beacon | null = null
  private readonly wear = newWear()
  private readonly ship = new ShipPaint()
  private readonly trail = new TrailPaint()
  private readonly stones = new RockPaint()
  private readonly shade = new Shade()
  private readonly lamp = { x: 0, y: 0, a: 0 }
  private readonly worlds: WorldPaint
  private readonly light: SunLight
  private readonly whole: WholePaint
  private readonly sunInk: RGB
  private readonly rise = new Soft(1, SILL_EAGER)
  /* The same sky on a sheet of any size, its middle so many cells under the picture's; none before she has arrived. */
  wide: ((s: Screen, under: number) => void) | null = null
  private due = 0
  private w = 720
  private h = 450

  /* `gameTime` is the game's own time when she came: the worlds turn on from there. */
  constructor(readonly flight: Flight, private readonly cabin: Cabin, private readonly globes: GlobeClient, private readonly input: Input, gameTime: number, public sky: SkyPainter) {
    this.hands = input
    this.sunInk = starInk(flight.system.facts.mass / GAME_MASS_PER_SUN)
    this.worlds = new WorldPaint(globes, flight.system, gameTime)
    this.light = new SunLight(this.sunInk)
    this.whole = new WholePaint(flight)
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
    f.camera.still = this.scout?.lit === true
    f.step(dt, this.hands, this.w, this.h)
    this.whole.wake.step()
    this.dash.step(dt, f.shove)
    this.scout?.step(dt, this.share >= 1 && !f.whole.open, this.h)
    this.marks?.step(dt)
    this.beacon?.step(dt, this.hands === this.input)
    if (this.rounds !== null) {
      this.rounds.ring = this.beacon?.stands ?? null
      this.rounds.step(dt, this.scout?.reads ?? null, this.scout?.holds)
    }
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
    const { flight: f, pose } = this
    this.behind(s, nowS)
    this.before(s, nowS)
    round?.(s)
    paintShadow(s, f, pose)
    pose.night = 0
    pose.shade = this.shade.step(s, pose.x, pose.y, pose.len)
    this.wash(s)
    readWear(this.wear, f.needs)
    paintFlames(s, pose, this.wear, f.t)
    this.ship.paint(s, pose, this.wear, f.t)
    this.whole.her(s, pose.x, pose.y, pose.heading)
    this.dust(s, true, 1)
    this.scout?.paint(s, pose)
    this.rounds?.paint(s)
  }

  /* As a landing sees it: what of her flight is still seen round her, `len` cells long, with `rush` of her way left. */
  wake(s: Screen, rush: number, len: number): void {
    const { flight: f, pose, wear } = this
    this.stand()
    pose.len = len
    pose.main *= rush
    pose.boost *= rush
    readWear(wear, f.needs)
    this.trail.paint(s, f.lens, f.trail)
    paintFlames(s, pose, wear, f.t)
    this.dust(s, true, rush)
  }

  /* Her trail, which gives way with her to a world that is shown larger than it is. */
  private wash(s: Screen): void {
    const { lens, ship, trail } = this.flight
    const { x, y } = lens.aside(ship.x, ship.y)
    lens.slide(x, y)
    this.trail.paint(s, lens, trail)
    lens.slide(-x, -y)
  }

  private dust(s: Screen, front: boolean, rush: number): void {
    const { camera, lens, ship: { vx, vy, field } } = this.flight
    paintDust(s, { camera, lens, vx: (vx - field.vx) * rush, vy: (vy - field.vy) * rush, front, share: 1 - lens.all, calm: this.flight.whole.cut !== null })
  }

  /* All that lies behind world `upTo`, or behind and with all of them. */
  behind(s: Screen, nowS: number, upTo = Infinity, rush = 1): void {
    const { t, lens, system } = this.flight
    this.sky(s)
    this.dust(s, false, rush)
    this.light.under(s, lens, system.sunR)
    this.worlds.sun(s, lens, t, nowS)
    this.light.over(s, lens, system.sunR)
    this.whole.rounds(s)
    this.worlds.paint(s, lens, t, nowS, 0, upTo)
  }

  /* All that is seen before the worlds, and those from the `from`th on; `far` of the lights at the picture's rim. */
  before(s: Screen, nowS: number, from = Infinity, far = 1): void {
    const { flight: f, lamp } = this
    const { lens, ship, system } = f
    this.worlds.paint(s, lens, f.t, nowS, from)
    const near = nearestOf(system.anchors)
    const small = this.beacon?.small ?? null
    f.far.drawn = small?.world ?? null
    if (near < 1) {
      paintFar(s, f.far, this.sunInk, f.t, far * (1 - near))
    }
    if (small !== null && far * (1 - near) > 0.5) {
      this.worlds.small(s, small, f.t, nowS)
    }
    for (const k of this.beside) {
      k.beside(s)
    }
    this.rift?.paint(s)
    this.marks?.paint(s)
    this.glint?.paint(s)
    lamp.x = ship.x - Math.cos(ship.heading) * 14
    lamp.y = ship.y - Math.sin(ship.heading) * 14
    lamp.a = 0.25 + 0.75 * ship.main.x
    this.stones.paint(s, lens, f.rocks, f.t, lamp)
    const { mark, markShare } = f.pilot
    if (mark !== null) {
      const { world: w } = mark
      const [x, y] = w === null ? [lens.x(goalX(mark)), lens.y(goalY(mark))] : [lens.wx(w) + mark.x * lens.z * lens.grow, lens.wy(w) + mark.y * lens.z * lens.grow]
      paintMark(s, x, y, markShare)
    }
    const known = { ship: this.glint?.met ?? null, cleft: this.rift?.met ?? null }
    this.whole.signs(s, known)
    this.rounds?.beside(s, this.beacon?.world ?? null, [known.ship, known.cleft, ...system.anchors.map((k) => (k.known ? k.world : null))])
    this.whole.pointed(s, this.input.seen ? f.pilot.worldAt(this.input.mx, this.input.my, lens) : null)
  }

  /* Her sill sinks as he steps out of her, and comes up again when he is back. */
  lift(dt: number, to: 0 | 1): void {
    if (this.share === to && this.rise.x === to) {
      return
    }
    const x = this.rise.step(to, dt)
    this.share = Math.abs(x - to) < 0.004 ? to : x
    if (this.share === to) {
      this.rise.put(to)
    }
  }

  /* She alone, lying still at a place of the picture. */
  lying(s: Screen, x: number, y: number, { size = 1, light = this.pose.light, night = 0, lean = 0 }: Lying = {}): void {
    Object.assign(this.pose, { x, y, heading: lean - Math.PI / 2, bank: 0, len: BESIDE * size, main: 0, boost: 0, light, shade: 0, night })
    readWear(this.wear, this.flight.needs)
    this.ship.paint(s, this.pose, this.wear, this.flight.t)
  }

  /* Her window, her sill, and the pointer over all of it. `felt` below 1 lets less of the thin air and of the ring round her first world into the picture. */
  inside(s: Screen, felt = 1): void {
    this.beacon?.paint(s, this.share * felt)
    this.sill(s, felt)
    if (this.share >= 1) {
      this.voice?.paint(s)
    }
    this.dash.chart.paint(s)
    if (this.input.seen) {
      paintPointer(s, this.input.mx, this.input.my, this.input.held, this.input.shows)
    }
  }

  /* What her window is worked out from once for a size, a piece a step: painted where nobody sees it yet. */
  *wakes(s: Screen): Generator<void> {
    this.dash.narrow.paint(s, 1)
    yield
    this.cabin.glass.paint(s, this.flight.needs.mist, 1)
    yield
    this.pane(s, 1)
    yield
  }

  /* What is on her window: frost, breath and where it is broken; `seen` thins all three where they are. */
  pane(s: Screen, share: number, felt = 1, seen = 1): void {
    const { needs } = this.flight
    this.cabin.glass.paint(s, needs.mist * share, 1 - (1 - needs.shown.window.x) * share, felt, seen)
    paintHaze(s, needs.breath.want * felt * share, needs.breath.out, seen)
  }

  /* Beside a dark station the picture closes in as well when he is out of her and her sill is down. */
  sill(s: Screen, felt = 1): void {
    const { needs, system } = this.flight
    this.dash.narrow.paint(s, needs.breath.want * felt * Math.max(this.share, nearestOf(system.anchors)))
    this.pane(s, 1, felt, this.share)
    if (this.share > 0) {
      this.dash.paint(s, needs, this.share)
    }
  }
}
