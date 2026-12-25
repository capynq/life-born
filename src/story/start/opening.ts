import { PACE } from '../adrift/adrift.constants'
import { clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Needs } from '../flight/needs'
import { paintPointer } from '../paint/pointer'
import type { Cue, Place } from '../hints/cue'
import type { Scene } from '../play/scene'
import type { Universe } from '../sky/universe'
import { MATTER } from '../../render/bang/bang.constants'
import type { Burst } from './burst'
import { Castaway } from './castaway'
import { CradleSeeker, type Ask, type Found } from './cradle'
import { DriftView } from './drift'
import type { Link } from './link'
import { DAWN, EMBERS, PRESS_KEYS, RUN, THROWN } from './start.constants'

const BLACK = 0xff000000
/* How far down the picture the hint for the first press stands. */
const WAITS = 0.72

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
  needs: Needs
  calm: boolean
  ask: Ask
  /* The universe is there already and her star is gone: she drifts, and another one is looked for. */
  begun?: boolean
  cell: () => number
  onward: (left: Left) => void
}

/* The Singularity waits; one press; it bursts and throws her out, and she drifts through the light while the universe runs to its first worlds. */
export class Opening implements Scene {
  readonly view: DriftView
  readonly ship: Castaway
  /* Seconds since the burst, or -1 before it. */
  since = -1
  private readonly seeker: CradleSeeker
  private wide = 0
  private high = 0
  private at = 0
  private fallen = false
  private wanted = false
  private gone = false
  private dt = 0
  private rate = 0
  private toward = -1

  constructor(private readonly ports: OpeningPorts) {
    this.view = new DriftView(ports.link.matter)
    this.ship = new Castaway(ports.calm)
    this.seeker = new CradleSeeker(ports.link.seed, ports.ask)
    this.fallen = ports.calm
    if (ports.begun === true) {
      this.since = Math.max(EMBERS.to, THROWN.backTo, RUN.afterS + RUN.most / RUN.gains)
    }
  }

  fit(s: Screen): void {
    this.view.fit(s.w)
    this.wide = s.w
    this.high = s.h
  }

  get place(): Place {
    return this.since < DAWN.to ? 'none' : 'drift'
  }

  /* The Singularity waits for one press. */
  cues(): readonly Cue[] {
    return this.since < 0 && this.fallen && !this.wanted ? [{ act: 'begin', x: this.wide / 2, y: this.high * WAITS }] : []
  }

  step(dt: number, nowS: number): void {
    this.at += dt
    this.dt += dt
    if (this.since < 0) {
      this.press(nowS)
      return
    }
    this.since += dt
    this.ship.drift(dt, this.since, this.ports.input)
  }

  paint(s: Screen, nowS: number): void {
    const { dt } = this
    this.dt = 0
    if (this.since < 0) {
      this.waiting(s, dt, nowS)
    } else {
      this.running(s, dt, nowS)
    }
    const { input } = this.ports
    if (input.seen) {
      paintPointer(s, input.mx, input.my, input.held)
    }
  }

  private press(nowS: number): void {
    const { burst, input, link } = this.ports
    const keyed = PRESS_KEYS.map((code) => input.took(code)).includes(true)
    this.wanted = input.click() || keyed || this.wanted
    if (this.wanted && this.fallen) {
      burst.fx.press(nowS * 1000)
    }
    if (burst.fx.poll(nowS * 1000)) {
      link.client.command({ type: 'bang' })
    }
  }

  private waiting(s: Screen, dt: number, nowS: number): void {
    const { burst, input, link, cell } = this.ports
    burst.bake()
    s.px32.fill(BLACK)
    burst.wait(s, dt, nowS, input.mx, input.my, input.seen)
    this.fallen = this.fallen || !this.ship.fall(s, this.at, cell())
    const { frame, age } = link
    if (frame !== null && age >= 0) {
      burst.meet(frame, Math.max(0, MATTER.aheadS - age))
      burst.fx.bang(nowS * 1000)
      this.since = 0
    }
  }

  private running(s: Screen, dt: number, nowS: number): void {
    const { universe, burst, needs, link } = this.ports
    const { age } = link
    this.view.step(dt, s.w, age)
    this.ship.stream.step(dt, this.view.way, PACE.drift)
    /* As long as the fire covers everything, nothing is painted under it. */
    if (this.since < DAWN.from) {
      s.px32.fill(BLACK)
    } else {
      universe.paint(s, this.view, nowS, smooth(DAWN.from, DAWN.to, this.since))
    }
    burst.paint(s, this.view, this.since)
    this.ship.thrown(s, this.since, this.at, needs)
    if (this.gone || link.frame === null || age < 0) {
      return
    }
    const found = this.seeker.look(link.frame)
    if (found === null) {
      this.pace()
      return
    }
    this.gone = true
    this.ports.onward({ found, view: this.view, ship: this.ship })
  }

  /* The world keeps the burst's own time first, then goes ever faster toward the next look for a star. */
  private pace(): void {
    const { stop } = this.seeker
    const rate = clamp(Math.round((this.since - RUN.afterS) * RUN.gains), 1, RUN.most)
    if (rate === this.rate && (rate === 1 || stop === this.toward)) {
      return
    }
    const { tempo } = this.ports.link
    this.rate = rate
    if (rate === 1) {
      tempo.plain()
      return
    }
    this.toward = stop
    tempo.toward(stop, rate)
  }
}
