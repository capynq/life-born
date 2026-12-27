import { clamp, mix, smooth, turnTo } from '../base/math'
import { Dissolve } from '../base/dissolve'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Needs } from '../flight/needs'
import type { Place } from '../hints/cue'
import { notchesOf } from '../map/draw'
import type { Wheel } from '../map/wheel'
import { paintPointer } from '../paint/pointer'
import type { Scene } from '../play/scene'
import type { Universe } from '../sky/universe'
import { acrossOf, downOf } from '../sky/view'
import { MATTER } from '../../render/bang/bang.constants'
import type { Burst } from './burst'
import { Castaway, flungTo } from './castaway'
import { CradleSeeker, type Ask, type Found, type Seeker } from './cradle'
import { DriftView } from './drift'
import { Flung, type FlungFrom } from './flung/flung'
import { Haze } from './wait/haze'
import type { Link } from './link'
import { Loading } from './wait/loading'
import { SHOWN } from './wait/loading.constants'
import { BAKES, CALM_S, COMES_S, DAWN, EMBERS, GLEAM, LOOKS_S, NEARER, RUNS_AT, THROWN, WAKES } from './start.constants'
import { Zoom } from './wait/zoom'
import { KEYS } from '../flight/keys.constants'

const BLACK = 0xff000000

/* What the opening leaves to the arrival: the star, where the view stands and where she does. */
export interface Left {
  found: Found
  view: DriftView
  ship: Castaway
}

export interface OpeningPorts {
  link: Link
  universe: Universe
  burst: Burst
  input: Input
  wheel: Pick<Wheel, 'take'>
  needs: Needs
  calm: boolean
  ask: Ask
  /* The universe is made already and her star is known: nothing is run for it. */
  made?: Seeker
  /* A young universe will do for her first star. */
  from?: number
  /* The universe is there already and her star is gone: she drifts, and another one is looked for. */
  begun?: boolean
  /* The burst is there: where it has the pilot, in cells of the picture. Asked once, as the first of its fire is painted. */
  thrown: () => FlungFrom
  onward: (left: Left) => void
}

/* The Singularity was touched: it bursts and throws the pilot back to his ship, and her at the viewer. While the universe runs to its first worlds one looks at her from near, and nothing else is asked; once she has her star she wakes, and the view draws back to it. */
export class Opening implements Scene {
  readonly haze = new Haze()
  readonly view = new DriftView(this.haze)
  readonly zoom = new Zoom()
  readonly loading: Loading
  readonly ship: Castaway
  /* Seconds since the burst, or -1 before it. */
  since = -1
  /* Her star, and seconds since it was found, or -1. */
  private found: Found | null = null
  private woke = -1
  private readonly seeker: Seeker
  private readonly was = new Dissolve()
  private wide = 0
  private high = 0
  private flung: Flung | null = null
  private at = 0
  private gone = false
  private dt = 0
  private hers = false
  private toward = -1
  private light = THROWN.way + Math.PI
  /* How near the view has come to her, 0 to 1: at once out of the burst, slowly where she drifts again. */
  private came = 1

  constructor(private readonly ports: OpeningPorts) {
    this.ship = new Castaway(ports.calm)
    this.loading = new Loading(ports.from)
    this.seeker = ports.made ?? new CradleSeeker(ports.link.seed, ports.ask, ports.from)
    ports.link.everyS = LOOKS_S
    /* What the wheel was turned before is not meant for her. */
    ports.wheel.take()
    if (ports.begun === true) {
      this.since = Math.max(EMBERS.to, THROWN.backTo, DAWN.to)
      this.came = 0
    }
  }

  fit(s: Screen): void {
    this.view.fit(s.w)
    this.wide = s.w
    this.high = s.h
  }

  /* Only what does something is offered: the zoom while one waits, the keys that turn her once she is awake. */
  get place(): Place {
    if (this.woke >= WAKES.keysFrom) {
      return 'drift'
    }
    return this.woke < 0 && this.since >= SHOWN.to ? 'waits' : 'none'
  }

  /* A piece of what the wait will show, her or what is about her by turns; true once she is there. */
  bake(): boolean {
    this.hers = !this.hers
    if (this.hers) {
      return this.ship.bake(this.ports.needs)
    }
    this.loading.bake()
    this.haze.bake()
    return false
  }

  /* How far the view has drawn back from her, 0 to 1. */
  private get leaves(): number {
    if (this.ports.calm) {
      return this.woke > WAKES.drawsFrom ? 1 : 0
    }
    return this.woke < 0 ? 0 : smooth(WAKES.drawsFrom, WAKES.lastsS, this.woke)
  }

  step(dt: number): void {
    this.at += dt
    this.dt += dt
    const { input, wheel, calm } = this.ports
    const notches = wheel.take() + notchesOf(input)
    if (this.since < 0) {
      this.bursts()
      return
    }
    this.since += dt
    this.came = calm ? 1 : Math.min(1, this.came + dt / COMES_S)
    if (this.woke < 0) {
      this.zoom.turn(notches)
    } else {
      this.wake(dt)
    }
    this.zoom.step(dt)
    const awake = this.woke >= WAKES.keysFrom
    const side = awake ? input.down(...KEYS.right) - input.down(...KEYS.left) : 0
    const engine = awake && input.down(...KEYS.ahead) + input.down(...KEYS.shift) > 0
    const { seen } = input
    this.ship.step(dt, { x: seen ? (input.mx / this.wide) * 2 - 1 : 0, y: seen ? (input.my / this.high) * 2 - 1 : 0, side, engine }, 1 - this.leaves)
  }

  /* The keys are hers from a moment on, and what was held till then does not count. */
  private wake(dt: number): void {
    const was = this.woke
    this.woke += dt
    if (was < WAKES.keysFrom && this.woke >= WAKES.keysFrom) {
      this.ports.input.letGo()
    }
  }

  paint(s: Screen, nowS: number): void {
    const { dt } = this
    this.dt = 0
    for (let k = 0; k < BAKES; k++) {
      this.bake()
    }
    if (this.since < 0) {
      s.px32.fill(BLACK)
      return
    }
    this.running(s, dt, nowS)
    const { input } = this.ports
    if (input.seen) {
      paintPointer(s, input.mx, input.my, input.held, input.shows)
    }
  }

  /* The first moment of the new universe. One made already holds still at its year. */
  private bursts(): void {
    const { burst, link, thrown, calm, made } = this.ports
    const { frame, age } = link
    if (frame !== null && age >= 0) {
      burst.meet(frame, Math.max(0, MATTER.aheadS - age))
      if (made === undefined) {
        link.tempo.plain()
      } else {
        link.tempo.rest()
      }
      this.ship.thrown()
      this.flung = new Flung(thrown(), calm)
      this.since = 0
    }
  }

  private running(s: Screen, dt: number, nowS: number): void {
    const { burst, needs, link, calm } = this.ports
    const { leaves, since } = this
    const drawn = calm && this.woke > WAKES.drawsFrom
    if (drawn && this.woke - dt <= WAKES.drawsFrom) {
      this.was.take(s)
    }
    this.haze.take(link.matter)
    this.haze.step(dt)
    this.view.step(drawn ? 1 : dt, s.w, s.h, since, this.zoom.share / NEARER.first, leaves)
    this.ground(s, nowS, leaves)
    burst.paint(s, this.view, since)
    const stand = this.stand(s, dt, leaves)
    const { flung, ship } = this
    ship.near.manned = flung === null || flung.home(since)
    ship.paint(s, dt, this.at, stand, needs)
    if (flung !== null) {
      const { x, y } = ship.near.windowAt(stand.len / 2)
      flung.paint(s, since, stand.x + x, stand.y + y, stand.len)
    }
    if (drawn) {
      this.was.over(s, 1 - smooth(0, CALM_S, this.woke - WAKES.drawsFrom))
    }
    const { frame, age } = link
    if (frame !== null && age >= 0) {
      const unsaid = this.ports.made !== undefined && since < SHOWN.from
      this.loading.step(dt, unsaid ? 0 : frame.worldYear, this.woke >= 0)
    }
    this.loading.paint(s, smooth(SHOWN.from, SHOWN.to, since) * (1 - smooth(WAKES.barGoes, WAKES.barGoes + 0.6, this.woke)))
    this.onward()
  }

  /* What is behind her: soft clouds as long as one waits, then the universe with all its stars. */
  private ground(s: Screen, nowS: number, leaves: number): void {
    const { universe } = this.ports
    const up = smooth(DAWN.from, DAWN.to, this.since)
    if (leaves > 0) {
      universe.paint(s, this.view, nowS, leaves, -1, leaves)
    }
    this.haze.paint(s, this.view, up * (1 - leaves), leaves > 0)
  }

  /* Where she is, how large, and what lights her. */
  private stand(s: Screen, dt: number, leaves: number) {
    const { since, at, zoom, haze, view, woke } = this
    const { x: outX, y: outY, grown } = flungTo(since)
    const k = s.h / 450
    const large = Math.min(s.h, s.w * NEARER.wide) * zoom.share
    const small = k * THROWN.rest
    const near = smooth(0, 1, this.came) * (1 - leaves)
    const whole = small * (large / small) ** near
    const len = Math.max(THROWN.least, mix(THROWN.lies * s.h, whole, grown))
    const aside = this.ship.asideFor(len, smooth(NEARER.window.from, NEARER.window.to, len / s.h))
    const x = s.w / 2 + outX * s.h + Math.sin(at * 0.31) * 5 * k * grown - aside.x
    const y = s.h / 2 + outY * s.h + Math.sin(at * 0.23 + 1) * 4 * k * grown - aside.y
    const fire = 1 - smooth(GLEAM.fire.from, GLEAM.fire.to, since)
    const way = fire > 0.5 ? THROWN.way + Math.PI : Math.atan2(downOf(view, haze.v), acrossOf(view, haze.u))
    this.light += turnTo(this.light, way) * Math.min(1, dt * GLEAM.eager)
    const much = mix(GLEAM.least + GLEAM.clouds * haze.at(haze.u, haze.v), GLEAM.bright, fire)
    return { x, y, len, light: this.light, much, fire, awake: Math.max(lamps(woke), this.flung?.lamp(since) ?? 0) }
  }

  /* The next look for a star, and once there is one, the way there. */
  private onward(): void {
    const { link, onward } = this.ports
    const { found } = this
    if (found !== null) {
      /* The arrival paints no fire, so it has to have burnt out. */
      if (this.woke >= WAKES.lastsS && this.since >= EMBERS.to && !this.gone) {
        this.gone = true
        onward({ found, view: this.view, ship: this.ship })
      }
      return
    }
    if (link.frame === null || link.age < 0 || this.since < RUNS_AT) {
      return
    }
    this.found = this.seeker.look(link.frame, this.since)
    if (this.found !== null) {
      this.woke = 0
      link.tempo.rest()
      link.everyS = 0
      return
    }
    const { stop } = this.seeker
    if (stop !== this.toward) {
      this.toward = stop
      link.tempo.sleep(stop)
    }
  }
}

/* Her lamps come on with two short dips, as lamps do that were long dark. */
function lamps(woke: number): number {
  const f = woke / WAKES.lampsS
  const dip = Math.max(...WAKES.dips.map((at) => 1 - Math.abs(f - at) / 0.09), 0)
  return smooth(0, 0.6, f) * (1 - 0.75 * clamp(dip))
}
