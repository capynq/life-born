import { mix, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import { palmOf } from '../../glove/paintGlove'
import type { Works } from '../../hands/works'
import type { Rivers } from '../../river/rivers'
import type { Beasts } from '../../beasts/beasts'
import { GLOW } from '../../beasts/paint/paint.constants'
import { paintKnobs } from '../../knob/paintKnobs'
import type { Danger } from '../../danger/danger'
import { lightsOf } from '../../evening/lamps'
import { sightOf } from '../../suit/mask/sight'
import { paintEvening } from '../../evening/paintEvening'
import type { Hunters } from '../../hunters/hunters'
import { Sight } from '../../hunters/paint/sight'
import { shineHunters, standingHunters, underHunters } from '../../hunters/paint/view'
import type { Currents } from '../../rod/currents'
import { raisedOf } from '../../rod/paint/paintRod'
import type { Villages } from '../../village/villages'
import type { Landfall } from '../craft/landfall'
import { OUTREACH } from '../../flight/point/pointing.constants'
import { paintPointer } from '../../paint/pointer'
import { newWear, readWear } from '../../paint/shipWear'
import type { Glass } from '../../scan/glass'
import { paintPrints } from '../../yonder/paint/paintPrints'
import type { Aboard } from '../aboard/aboard'
import type { Afoot } from '../afoot'
import type { Descent } from '../craft/descent'
import type { Puffs } from '../craft/puffs'
import type { Shuttle } from '../craft/shuttle'
import { FORE } from '../ground/ground.constants'
import type { Ground } from '../ground/ground'
import type { Here } from '../here'
import { ALOFT, LADDER, SHIP } from '../land.constants'
import type { Lands } from '../lands'
import { makeAhead } from '../near/makeAhead'
import { AHEAD } from '../near/near.constants'
import { FineGround } from '../near/ground/fineGround'
import type { Grounds } from '../near/ground/fineSheet'
import type { Near } from '../near/near'
import { paintPebbles } from '../near/nearPebbles'
import { NearScreen } from '../near/nearScreen'
import { resample } from '../near/resample'
import { AT_FLAME, AT_GLOVE } from '../near/figure/figure.constants'
import type { Hold } from '../near/figure/pose'
import type { Phase } from '../landScene'
import type { Fall, LandPorts, News } from '../ports'
import type { Spread } from '../spread'
import { holdOf } from '../line/paintGround'
import { paintDark } from './dark'
import { paintFeet, paintWay } from './hints'
import type { Patch } from './groundView'
import { KeptGround } from './keptGround'
import type { Stand } from './ship/hull'
import { footSpots, paintLander } from './ship/lander'
import { paintHeat, paintLift, paintShade } from './ship/lift'
import { standOf } from './ship/standOf'
import { paintClouds, type Rim, type Weather } from './sky/clouds'
import { VEIL } from './sky/clouds.constants'
import { paintStarless } from './sky/starless'
import type { Tracks } from './tracks'
import { underLight } from './underLight'
import { signOver } from '../../hurt/paint/moment'
import { paintLeave } from '../../hints/paintHints'
import type { Leave } from '../../flight/leave'

/* What of a landing is painted. */
export interface Seen {
  readonly phase: Phase
  readonly t: number
  readonly wait: number
  readonly dark: number
  readonly starless: { readonly x: number }
  readonly here: Here
  readonly ship: Shuttle
  readonly way: Descent
  readonly board: Aboard
  readonly lands: Lands
  readonly spread: Spread
  readonly news: News
  readonly puffs: Puffs
  readonly tracks: Tracks
  readonly works: Works
  readonly leave: Leave
  readonly villages: Villages
  readonly danger: Danger
  readonly currents: Currents
  readonly hunters: Hunters
  readonly beasts: Beasts
  readonly rivers: Rivers
  readonly glass: Glass
  readonly afoot: Afoot
  readonly near: Near
  readonly ports: LandPorts
  readonly landfall: Landfall
}

/* When one may answer the smoke of others. */
const CALLED: ReadonlySet<Phase> = new Set(['low', 'foot', 'aboard'])

/* A landing as it is seen: the ground, what stands on it, and she. */
export class Picture {
  private readonly kept = new KeptGround()
  private readonly fine = new FineGround()
  private readonly sight = new Sight()
  private readonly sheet = new NearScreen()
  private readonly wear = newWear()
  /* What the cloud of this world is made of, kept while she is between two places of it. */
  private weather: Weather | null = null

  constructor(private readonly scene: Seen) {}

  /* From afar straight onto the picture; from near on a small sheet in finer points, which is then laid over it. */
  paint(p: Screen, fall: Fall, nowS: number): void {
    const { near, way, board, ports } = this.scene
    const on = this.grounds()
    const until = performance.now() + AHEAD
    this.fine.ahead(on, this.scene.here.view, near, until)
    makeAhead(near, until)
    const fine = this.fine.fineOf(near, way.q >= 1 && on !== null && board.dream.share < 1)
    if (near.z === 1) {
      this.world(p, fall, nowS)
    } else {
      const { sheet } = this
      sheet.open(near.w, near.h, fine)
      sheet.close = near.z
      sheet.until = until
      this.world(sheet, fall, nowS)
      resample(sheet, p, near.z, near.fx, near.fy)
      if (way.q >= 1) {
        this.scene.glass.told(p, near)
      }
    }
    if (ports.input.seen && ports.input.mouse) {
      this.beckons(p, ports.input)
    }
    this.over(p, nowS)
  }

  private grounds(): Grounds | null {
    const { here: { ground: now }, lands: { was, show, from } } = this.scene
    return now === null ? null : { now, was, show, from, shade: this.scene.currents.shade }
  }

  private world(p: Screen, fall: Fall, nowS: number): void {
    const { here, ship, way, board, lands, spread, news, phase } = this.scene
    const life = spread.shown(news)
    const { q } = way
    const g = here.ground
    const show = g === null ? 0 : smooth(0.46, 0.6, q)
    let rim: Rim = { x: 0, y: 0, r: Infinity }
    if (show < 1) {
      rim = way.paint(p, here, fall, this.scene.ports, nowS)
    }
    if (g !== null && show > 0) {
      if (board.dream.share < 1) {
        this.ground(p, { now: g, was: lands.was, show: lands.show, from: lands.from }, life, show)
      }
      board.dream.paint(p, here.view)
    }
    const stand = standOf(this.scene, fall)
    const sky = { x: stand.x, y: stand.y - stand.z, ran: way.ran, shut: way.shut }
    readWear(this.wear, this.scene.ports.needs)
    const through = q < VEIL.gone
    if (g !== null && show >= 1) {
      this.stood(p, g, stand, !through)
    }
    if (through) {
      paintClouds(p, here, q, sky, rim, this.weatherOf(g, fall))
    }
    if (through || g === null) {
      this.craft(p, stand)
    }
    const cold = this.scene.starless.x * show
    if (cold > 0.01) {
      paintStarless(p, cold, q >= 1 ? this.scene.currents.lights : [])
    }
    if (q >= 1 && g !== null) {
      this.evening(p)
    }
    if (q >= 1 && phase === 'foot') {
      signOver(p, this.scene.afoot.pilot, here)
    }
    board.window(p, { ...stand, home: stand.home * (1 + cold * 0.7) })
    const hull = { x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x }
    board.mark(p, hull, phase === 'aboard' && this.scene.ports.input.mouse)
    paintLeave(p, hull.x, hull.y, SHIP.len / 2, this.scene.leave.share)
    if (this.scene.ports.input.seen && this.scene.ports.input.mouse) {
      this.pointed(p, this.scene.ports.input)
    }
  }

  /* The hour lies over all of it, and what shines by itself over the hour. In his sleep the years have their own light. */
  private evening(p: Screen): void {
    const { hunters, here, ship, phase, works, danger, currents, board: { dream } } = this.scene
    const { evening: { dark, hour }, watch } = hunters
    const { tint, few } = sightOf(works.hands.gear.suit, hunters.evening.tint, phase === 'foot' ? dark : 0)
    if (hour === 'day' || dream.share >= 1) {
      return
    }
    const lights = lightsOf({ here, works, afoot: phase === 'foot', ship, burning: danger.fire.burning.map((k) => k.hut), brands: watch.brands })
    paintEvening(p, [mix(tint[0], 1, dream.share), mix(tint[1], 1, dream.share), mix(tint[2], 1, dream.share)], dark > 0 ? [...lights, ...currents.lights].map((k) => ({ ...k, much: k.much * dark })) : [], few)
    if (dream.share <= 0) {
      shineHunters(p, here, hunters, phase === 'foot' ? works.bench.pilot : null, this.sight.hidden)
    }
  }

  /* Where it is made anew the new one comes through the old one: from afar as a whole, from near cell by cell. */
  private ground(p: Screen, on: Grounds, life: readonly Patch[], show: number): void {
    const { here: { view }, near, way, t } = this.scene
    const { now, was } = on
    const slow = way.q < 1 ? ALOFT : 1
    if (p instanceof NearScreen && p.fine > 1) {
      this.fine.lay(p, on, view, near, [was, now].flatMap((g) => (g === null ? [] : [{ ...this.kept.renew(p, g, view, t, life, slow) }])))
      return
    }
    if (was !== null) {
      this.kept.paint(p, was, view, t, life, show, slow)
    }
    this.kept.paint(p, now, view, t, life, was === null ? show : Math.min(show, on.show), slow)
  }

  private weatherOf(ground: Ground | null, { air }: Fall): Weather {
    if (ground !== null) {
      this.weather = ground
    } else if (!this.scene.way.hops) {
      this.weather = null
    }
    return this.weather ?? { dry: true, dust: air }
  }

  private craft(p: Screen, stand: Stand): void {
    const { ship, here, way, t } = this.scene
    if (stand.heat > 0.05) {
      paintHeat(p, stand, t)
    }
    paintLift(p, stand, ship.power.x * smooth(0.5, 0.8, way.q), t, here.wet(ship.col, ship.row) > 0)
    paintLander(p, stand, this.wear, t)
    if (way.q >= 1) {
      paintKnobs(p, this.scene.works, t)
    }
  }

  /* What stands on the ground in the light of the hour, her shadow before it and her own small light after it. While there is cloud she is above it and they are below: `low` is whether she is among them. */
  private stood(p: Screen, g: Ground, stand: Stand, low: boolean): void {
    const { ship, way, board: { dream }, villages, danger, currents, beasts, starless, hunters: { evening: { dark } }, t } = this.scene
    paintShade(p, stand, Math.max(ship.z.x, dream.share * SHIP.shade) + (way.q < 1 ? stand.z - SHIP.leg : 0), dream.sun ?? g.sun, smooth(0.62, 0.78, way.q))
    underLight(p, dream.tint, () => this.standing(p, g, low ? stand : null))
    if (way.q >= 1) {
      villages.glow(p, t, { homes: dream.homes, night: Math.max(dream.night, dark) })
      beasts.glow(p, dream, Math.max(starless.x, dream.night, dark, GLOW.dusk - g.sun.z))
      danger.over(p)
      if (dream.share <= 0) {
        currents.over(p)
      }
    }
  }

  /* All that stands on the ground, from the furthest row to the nearest. */
  private standing(p: Screen, g: Ground, stand: Stand | null): void {
    const { here, ship, puffs, way, phase, wait, tracks, works, afoot, glass, villages, danger, currents, hunters, rivers, beasts, board, t } = this.scene
    if (p instanceof NearScreen && p.fine > 1) {
      paintPebbles(p, here, g)
    }
    if (way.q >= 1) {
      p.smoothly(() => paintPrints(p, here, g.yonder?.prints ?? []))
      rivers.paint(p)
      tracks.paint(p, here)
      if (board.dream.share <= 0) {
        underHunters(p, here, hunters)
      }
      p.smoothly(() => afoot.springs.brink.paint(p, puffs.dust))
      danger.under(p)
      currents.under(p)
    }
    const out = phase === 'foot' || (phase === 'in' && wait < LADDER.seen)
    const things = [...(stand === null ? [] : [{ row: ship.row, paint: () => p.carry(stand.x, stand.y - stand.z, () => this.craft(p, stand)) }]), ...works.standing(p, g), ...rivers.standing(p), ...beasts.standing(p, board.dream.share), ...villages.standing(p, t, board.dream), ...(board.dream.share > 0 ? [] : [...danger.standing(p), ...currents.standing(p), ...standingHunters(p, here, hunters, puffs.dust)]), ...(out ? afoot.things(p, t, this.holds(), () => this.borne(p)) : [])].sort((a, b) => a.row - b.row)
    let from = -Infinity
    this.sight.begins(p, here, hunters)
    for (const k of things) {
      puffs.paint(p, (c) => here.x(c), (r) => here.flat(r), from, k.row)
      this.sight.before(p, k.row)
      p.smoothly(() => k.paint())
      this.sight.after(p, k.row)
      from = k.row
    }
    puffs.paint(p, (c) => here.x(c), (r) => here.flat(r), from, Infinity)
    const whole = !(p instanceof NearScreen)
    works.over(p, phase === 'foot', this.scene.ports.calm)
    glass.over(p)
    if (whole) {
      glass.told(p, this.scene.near)
    }
  }

  /* What one of his hands is stretched out to: the scanner, a flame, or a thing that hangs before his glove. */
  private holds(): Hold | null {
    const { glass, works: { hands }, afoot: { pilot }, here } = this.scene
    const feet = here.y(pilot.row, pilot.col) - pilot.climb
    if (glass.hand !== null) {
      return { x: glass.hand.x - here.x(pilot.col), up: feet - glass.hand.y, flame: false, palm: false }
    }
    const rope = holdOf(this.scene.works.line)
    if (rope !== null) {
      return rope
    }
    const palm = hands.palm.worn ? palmOf(hands.palm) : null
    if (palm !== null) {
      return { ...palm, flame: false, palm: true }
    }
    const staff = hands.rod.worn ? raisedOf(hands.rod) : null
    if (staff !== null) {
      return { ...staff, flame: false, palm: false }
    }
    if (hands.flame !== null) {
      return { ...AT_FLAME, x: pilot.left ? -AT_FLAME.x : AT_FLAME.x }
    }
    return hands.held.grip && hands.held.item !== null ? { ...AT_GLOVE, x: pilot.face === 'side' && pilot.left ? -AT_GLOVE.x : AT_GLOVE.x } : null
  }

  private borne(p: Screen): void {
    this.scene.works.borne(p)
    this.scene.glass.borne(p)
  }

  /* Last of all the dark of the doorway, her sill and the pointer, as large from near as from afar. */
  private over(p: Screen, nowS: number): void {
    const { way, board, ports, dark, here, ship, near } = this.scene
    const night = Math.max(dark, way.dusk)
    if (night > 0) {
      paintDark(p, night)
    }
    this.scene.villages.afar.paint(p)
    this.scene.landfall.paint(p)
    ports.dash.narrow.paint(p, ports.needs.breath.want)
    ports.pane(p, (1 - smooth(0, 0.3, way.q)) * (1 - way.dusk))
    board.over(p, ports)
    const hull = { x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x }
    board.told(p, { x: (hull.x - near.fx) * near.z, y: (hull.y - near.fy) * near.z }, (slot, r) => ports.world?.(slot, r, nowS) ?? null)
    ports.dash.chart.paint(p)
    if (ports.input.seen) {
      const { px, py, held, grips, shows } = ports.input
      const { phase, works } = this.scene
      const isFar = this.scene.glass.scan.ray.end !== null || (phase === 'foot' && works.beyond !== null)
      paintPointer(p, px, py, held || grips, shows * (isFar ? OUTREACH.cross : 1), phase === 'foot' ? works.hands.grip.kind(works.hands) : undefined)
    }
  }

  /* The mark of those far off, pointed at. */
  private beckons(p: Screen, { mx, my }: Input): void {
    const { way, phase, villages: { afar }, t } = this.scene
    if (way.q >= 1 && CALLED.has(phase) && afar.hit(mx, my)) {
      paintWay(p, afar.on.x, afar.on.y - 26, -1, t)
    }
  }

  /* What a click would do where the pointer is. */
  private pointed(p: Screen, { mx, my }: Input): void {
    const { here, ship, way, phase, villages: { afar }, t } = this.scene
    const low = phase === 'low'
    if (CALLED.has(phase) && afar.hit(mx, my)) {
      return
    }
    if (way.q >= 1 && (low || phase === 'foot') && this.scene.ship.isAt(this.scene.here, mx, my)) {
      paintWay(p, here.x(ship.col), here.y(ship.row, ship.col) - ship.z.x - 45, low ? 1 : -1, t)
    } else if (way.q >= 1 && low) {
      const at = this.scene.landfall.shore(here.under(mx, my))
      paintFeet(p, at === null ? [] : footSpots(ship.heading, SHIP.len).map((f) => ({ x: here.x(at.col + f.x), y: here.y(at.row + f.y * FORE, at.col + f.x) })))
    }
  }
}
