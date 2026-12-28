import { clamp, mix, smooth, turnTo } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Input } from '../flight/input'
import type { Hands } from '../flight/pilot'
import type { Cue, Place } from '../hints/cue'
import { paintPointer } from '../paint/pointer'
import type { Pose } from '../paint/shipPaint'
import type { FlightScene } from '../play/flightScene'
import type { Landings } from '../play/landings'
import type { Scene } from '../play/scene'
import type { Matter } from '../sky/matter'
import { acrossOf, downOf, type SkyView } from '../sky/view'
import { Filling } from '../jump/filling'
import type { JumpLook, Leaving } from '../jump/look/jumpLook'
import { Nearer } from '../jump/nearer'
import { showPrice } from '../jump/price'
import { Bend, farOf } from './bend'
import { beyondOf, Bounds } from './stars/bounds'
import type { Chart } from './stars/chart'
import { HeartRing } from './stars/heartRing'
import type { Lore } from '../lore/lore'
import type { Draw } from './draw'
import { BERTH, OUT, PLACE, POINT_FROM, READ_INK, RING, RING_INK, SUN, WHOLE } from './map.constants'
import type { MapSky } from './mapSky'
import { Known } from './known'
import { paintRing } from './paintLights'
import { beforeNose, otherAt, type Onto } from './stars/pointed'
import { Pulled } from './pulled'
import { mapCues, mapHolds } from './mapCues'
import { drawnTo, firstOf } from './stars/first'
import { lightsRound, yearsOf, type Light, type Way } from './stars/reach'
import { asked, bodiesOf } from './told/asked'
import { Answers } from './told/answers'
import { Told } from './told/told'
import { berthOf, nextOf, type Spot } from './stars/room'
import { Standing } from './stars/standing'
import { paintHome, paintStars, sizeOf } from './suns'
import { KEYS } from '../flight/keys.constants'

const STILL: Hands = { down: () => 0, click: () => false, held: false, mx: 0, my: 0 }

export interface MapPorts {
  landings: Landings
  scene: FlightScene
  sky: MapSky
  /* What the flight's sky shows in the middle of the picture now. */
  behind: SkyView
  matter: Matter
  starId: number
  chart: Chart
  lore: Lore
  draw: Draw
  input: Input
  calm: boolean
  jumps: boolean
  look: JumpLook
  /* Whether a star has worlds. */
  worlds(id: number): boolean
  year(): number
  /* The first moment she gathers light: what she is now ought to be kept. */
  gathers(): void
  read(id: number): void
  leap(way: Way, view: SkyView, ship: Pose, leaving: Leaving): void
  done(): void
}

/* The view drawn back from her: her system is a point of light among the real stars. What she knows of them stands beside them; an open one answers when it is pointed at, and held on to it takes her there. On foot one only looks. */
export class MapScene implements Scene {
  readonly lights: Light[]
  readonly filling: Filling
  /* The star pointed at. */
  on: Light | null = null
  private readonly bend: Bend
  private readonly nearer: Nearer
  private readonly pulled: Pulled | null
  readonly foot: boolean
  readonly jumps: boolean
  readonly needs: FlightScene['flight']['needs']
  private readonly sky: FlightScene['sky']
  private readonly aboard: Pick<FlightScene, 'voice' | 'scout'>
  private readonly ring = new Soft(0, RING.eager)
  /* The star the ring lies on; it stays there while it goes out. */
  private rung: Light | null = null
  private nose: number
  /* What the middle of the picture shows, seen from her star. */
  private readonly view: SkyView = { u: 0, v: 0, box: 1 }
  /* Her star first, then the lights. */
  private readonly standing: Standing
  private readonly known: Known
  private readonly told = new Told()
  private readonly bounds: Bounds
  /* The few open stars outside the ring, by their places in `standing`. */
  private readonly beyond: readonly number[]
  /* On which side of her sun she lies. */
  private side: number | null = null
  private readonly home: Light
  private mouse = true
  private mx: number
  private my: number
  private readonly reads: Answers
  /* The star her light has just proved too far for. */
  private dim: Light | null = null
  private t = 0
  private taken = false
  private kept = false
  /* She has leapt away. */
  private left = false
  w = 720
  h = 450

  constructor(private readonly ports: MapPorts) {
    const { landings, scene, matter, starId, behind, jumps, chart, input, worlds } = ports
    const star = Math.max(0, matter.of(starId))
    this.foot = landings.down
    this.jumps = jumps
    this.needs = scene.flight.needs
    this.reads = new Answers(ports)
    this.bounds = new Bounds(jumps ? null : new HeartRing(this.needs.grown, ports.lore))
    this.pulled = this.foot ? new Pulled() : null
    this.home = { id: starId, du: 0, dv: 0, units: 0, suns: matter.now.suns[star], kind: matter.now.kind[star], open: false }
    this.filling = new Filling(ports.look, ports.calm, this.home)
    this.lights = lightsRound(matter, starId, { jumps: jumps && !this.foot, sights: chart.beenFrom(starId), been: (id) => chart.been(id), worlds })
    this.nearer = new Nearer(ports.calm)
    this.bend = new Bend(behind, { u: matter.u(star), v: matter.v(star) }, this.nearer)
    this.standing = new Standing([this.home, ...this.lights])
    this.beyond = beyondOf(this.standing.all)
    this.known = new Known(chart, this.standing)
    this.look()
    this.nose = scene.flight.ship.heading
    this.sky = scene.sky
    this.aboard = { voice: scene.voice, scout: scene.scout }
    this.mx = input.mx
    this.my = input.my
    input.letGo()
    if (!this.foot) {
      scene.hands = STILL
      scene.sky = (s) => this.behindAll(s)
    }
  }

  fit(s: Screen): void {
    this.w = s.w
    this.h = s.h
    const first = firstOf(this.lights, s.w, s.h)
    Object.assign(this.bend.mid, { x: first.x, y: first.y })
    this.bend.near = first.near
    this.ports.draw.aim(drawnTo(first, s.w))
    this.ports.landings.fit(s)
  }

  private readonly onto: Onto = {
    x: ({ du }) => this.w / 2 + acrossOf(this.view, du),
    y: ({ dv }) => this.h / 2 + downOf(this.view, dv),
  }

  /* Reads where her star stands now, once for all that is placed by it. */
  private look(): void {
    const { matter, starId } = this.ports
    const { view } = this.bend
    const star = Math.max(0, matter.of(starId))
    this.view.u = view.u - matter.u(star)
    this.view.v = view.v - matter.v(star)
    this.view.box = view.box
    this.standing.lay(this.view, this.w, this.h)
  }

  /* Where a star of the map stands on the picture, for the tests and the tools. */
  at(light: Light): { x: number; y: number } {
    return { x: this.onto.x(light), y: this.onto.y(light) }
  }

  /* It is the map now, and answers. */
  get open(): boolean {
    return this.ports.draw.closed > POINT_FROM
  }

  get place(): Place {
    return !this.open ? 'none' : this.foot ? 'gaze' : this.ports.jumps ? 'map' : 'stars'
  }

  cues(): readonly Cue[] {
    const { on, filling: { charge } } = this
    const { place } = this
    if ((place !== 'map' && (place !== 'stars' || on === null)) || charge.share > 0) {
      return []
    }
    return mapCues(on === null ? null : { light: on, at: this.at(on), unread: this.ports.chart.of(on.id) === undefined }, this.standing, this, bodiesOf(this, this.reads, this.told))
  }

  holds(code: string): Cue | null {
    const { on } = this
    return this.place !== 'map' && this.place !== 'stars' ? null : mapHolds(code, on === null ? null : { light: on, at: this.at(on) }, bodiesOf(this, this.reads, this.told))
  }

  step(dt: number): void {
    const { draw, scene, input, landings } = this.ports
    this.t += dt
    this.look()
    draw.step(dt, this.filling.charge.share === 0, this.filling.bound !== null)
    if (this.foot) {
      landings.hush()
    } else {
      this.drift(dt)
      this.lie(dt)
      this.steer(dt)
      this.reach(dt)
    }
    const tried = input.took(KEYS.hop[0])
    const [over, clicked] = asked(this, input, this.standing.all, this.known, tried && this.on?.open === false ? this.on : null, this.dim)
    this.told.step(dt, over, clicked)
    if (clicked?.far === true) {
      this.bounds.ask()
    }
    this.bounds.step(dt, this.open)
    if (this.left) {
      return
    }
    if (draw.done) {
      this.close()
    } else if (!this.foot) {
      scene.dash.step(dt, 0)
    }
  }

  /* Time slows down about her as one draws away, and stands. What her gauges mark and her scanner lights is about the worlds near her, and rests as well. */
  private drift(dt: number): void {
    const { scene, draw } = this.ports
    const { flight } = scene
    const slow = 1 - smooth(0, OUT.slows, draw.x)
    flight.camera.far = 1
    Object.assign(scene, slow > 0 ? this.aboard : { voice: null, scout: null })
    if (slow > 0) {
      scene.step(dt * slow)
    } else {
      this.aboard.voice?.rest()
    }
  }

  /* The cells she takes up beside her sun. */
  private get her(): Spot[] {
    const { x, y } = this.berth(this.nearer.grows)
    return this.foot ? [] : [{ x, y }, { x: x * BERTH.middle, y: y * BERTH.middle }]
  }

  private berth(grown = 1): Spot {
    const a = this.side ?? BERTH.first
    return { x: Math.cos(a) * BERTH.gap * grown, y: Math.sin(a) * BERTH.gap * grown }
  }

  /* How large the box stands on the map when the view is not nearer to her. */
  private get rested(): number {
    return this.bend.view.box / this.nearer.opens
  }

  /* She drifts over to the quietest side of her sun. */
  private lie(dt: number): void {
    const { side } = this
    const best = berthOf(this.round(BERTH.gap + BERTH.enough, this.rested), side)
    this.side = side === null ? best : side + turnTo(side, best) * Math.min(1, dt * BERTH.eager)
  }

  /* The stars at most so many cells from hers; the lights stand by their distance. */
  private round(cells: number, box: number): Spot[] {
    const spots: Spot[] = []
    for (const { du, dv } of this.lights) {
      if (Math.hypot(du, dv) * box > cells) {
        break
      }
      spots.push({ x: du * box, y: dv * box })
    }
    return spots
  }

  /* Her nose follows the star one points at, or the keys. */
  private steer(dt: number): void {
    const { input } = this.ports
    const side = input.down(...KEYS.right) - input.down(...KEYS.left)
    if (Math.abs(input.mx - this.mx) + Math.abs(input.my - this.my) > 1) {
      this.mouse = true
    }
    this.mouse &&= input.mouse || input.leads
    this.mx = input.mx
    this.my = input.my
    if (side !== 0) {
      this.mouse = false
      this.nose += side * PLACE.keys * dt
    }
    const { open, filling: { charge, bound } } = this
    if (!open) {
      this.on = null
    } else if (bound === null && (charge.share === 0 || !this.pressed) && !(this.mouse && this.nearer.stays(input.mx, input.my))) {
      this.on = this.mouse ? (input.seen ? otherAt(this.standing.all, this.onto, input.mx, input.my) : null) : beforeNose(this.lights, this.nose)
    }
    if (this.on !== null && (this.mouse || charge.share > 0)) {
      this.nose += turnTo(this.nose, Math.atan2(this.on.dv, this.on.du)) * Math.min(1, dt * PLACE.turns)
    }
    if (open) {
      this.ports.scene.flight.ship.heading = this.nose
    } else {
      this.nose = this.ports.scene.flight.ship.heading
    }
  }

  private get pressed(): boolean {
    const { input } = this.ports
    return (this.mouse && input.held) || input.down(KEYS.hop[0]) === 1
  }

  private reach(dt: number): void {
    const { scene, input, draw, gathers, leap } = this.ports
    const { needs } = scene.flight
    const { on, filling } = this
    const open = on !== null && on.open ? on : null
    const held = open !== null && this.pressed && !draw.leaves ? open : null
    if (held !== null && !this.kept) {
      this.kept = true
      gathers()
    }
    const goes = filling.step(dt, held, needs.fuel)
    this.comes(dt, filling.bound ?? held)
    showPrice(needs, open === null ? 0 : yearsOf(open.units), dt)
    const reads = this.open && (input.aim || input.down(KEYS.look[0]) === 1)
    this.dim = this.reads.step(dt, reads ? on : null) ? on : null
    const lit = open ?? (reads ? on : null)
    this.rung = lit ?? this.rung
    this.ring.step(lit === null ? 0 : 1, dt)
    if (goes && filling.bound !== null) {
      this.left = true
      scene.sky = this.sky
      scene.stand()
      leap({ home: this.home, to: filling.bound, lights: this.lights }, { ...this.bend.view }, { ...this.stood() }, filling.moment)
    }
  }

  /* The view comes nearer for as long as she is held for a star. */
  private comes(dt: number, to: Light | null): void {
    const { input } = this.ports
    const { nearer, rested, w, h } = this
    if (to === null) {
      nearer.step(dt, null)
      return
    }
    nearer.step(dt, {
      star: this.bend.mid, ship: this.berth(), to: { x: to.du * rested, y: to.dv * rested },
      pointer: { x: input.mx, y: input.my }, w, h,
    })
  }

  /* Her place and size on the map: beside her sun. */
  private stood(): Pose {
    const { pose } = this.ports.scene
    const f = smooth(OUT.berths, 1, this.ports.draw.closed)
    const { bend: { at }, nearer: { grows } } = this
    const off = this.berth(grows)
    pose.x = mix(pose.x, at.x + off.x, f)
    pose.y = mix(pose.y, at.y + off.y, f)
    pose.len = mix(pose.len, PLACE.length * grows, f)
    pose.main *= 1 - f
    pose.boost *= 1 - f
    return pose
  }

  private close(): void {
    const { scene, input, done } = this.ports
    if (!this.foot) {
      scene.flight.camera.far = 1
      scene.sky = this.sky
      scene.hands = input
    }
    input.forget()
    done()
  }

  paint(s: Screen, nowS: number): void {
    const { scene, draw, landings, input } = this.ports
    const { closed, wide } = draw
    if (this.pulled !== null) {
      if (!this.taken) {
        this.taken = true
        landings.paint(s, nowS)
        this.pulled.take(s)
      }
      const { mid } = this.bend
      this.bend.look(s, 1, wide, mid)
      this.behindAll(s)
      this.pulled.paint(s, closed, mid.x, mid.y)
      scene.dash.chart.paint(s)
      this.told.paint(s, 1)
      if (input.seen) {
        paintPointer(s, input.mx, input.my, false, input.shows)
      }
      return
    }
    const { flight } = scene
    flight.camera.far = farOf(closed)
    flight.view(0, s.w, s.h)
    scene.stand()
    this.bend.look(s, closed, wide, this.bend.flight(flight, closed))
    this.stood()
    this.filling.paint(s, nowS, scene)
    /* The map is for reading: it is clear before what she knows comes up. */
    scene.inside(s, 1 - smooth(0, OUT.known, closed))
    /* Before the glass, which would break the word. */
    this.told.paint(s, smooth(OUT.known, 1, closed))
  }

  /* The sky with all she knows in it; it lies under her system and the ship. */
  private behindAll(s: Screen): void {
    const { sky, draw, starId, year, matter } = this.ports
    const { bend, foot } = this
    const out = foot ? 1 : draw.closed
    sky.paint(s, bend.view, smooth(0, 1, out), out < OUT.sun ? starId : -1, this.t)
    const known = smooth(OUT.known, 1, out)
    if (known > 0) {
      this.look()
      const { at, view: { box } } = bend
      const { x, y } = this.berth(this.nearer.grows)
      this.bounds.paint(s, at, { x: at.x + x, y: at.y + y }, { box, period: matter.period }, this.beyond.map((k) => ({ x: this.standing.x[k], y: this.standing.y[k] })), known * (1 - clamp(this.filling.charge.share)))
      this.own(s, known * smooth(OUT.sun, 1, out))
      paintStars(s, this.standing, { chart: this.ports.chart, t: this.t, calm: this.ports.calm, zoom: mix(SUN.far, 1, smooth(s.w * WHOLE, bend.near, bend.view.box)) }, known)
      this.known.paint(s, year(), this.her, known, this.reads.body(this), this.reads.over?.id ?? null, this.ports.calm ? null : this.t)
      this.answer(s)
      this.reads.paint(s, this, known, this.t)
    }
  }

  private own(s: Screen, a: number): void {
    if (a > 0) {
      const next = nextOf([...this.round(SUN.home / SUN.spills, this.bend.view.box), ...this.her])
      const { x, y } = this.bend.at
      paintHome(s, x, y, { light: this.home, next }, a)
    }
  }

  /* The ring on the star, drawn closer the longer one holds. */
  private answer(s: Screen): void {
    const { rung, ring, filling: { charge }, reads: { share: read } } = this
    if (rung !== null && ring.x > RING.least) {
      const { share } = charge
      const least = sizeOf(rung) + RING.wide
      const r = mix(RING.r, least, Math.max(share, read)) + (1 - ring.x) * RING.opens
      paintRing(s, this.onto.x(rung), this.onto.y(rung), r, read > 0 ? READ_INK : RING_INK, ring.x * (RING.bright + RING.full * share))
    }
  }
}
