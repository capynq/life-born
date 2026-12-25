import { clamp, hash, smooth, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Hands } from '../flight/pilot'
import type { FlightScene } from '../play/flightScene'
import type { Cue, Place } from '../hints/cue'
import type { Scene } from '../play/scene'
import { BIT } from '../trail/trail.constants'
import { KINDLE } from './adrift.constants'
import type { DrySpark } from './drySpark'

const FIRE: RGB = [255, 190, 110]

export interface KindlePorts {
  flight: FlightScene
  input: Input
  spark: DrySpark
  /* Reduced motion: no ring runs out from her. */
  calm: boolean
  /* The engine burns, and the player's hands are hers. */
  lit(): void
  done(): void
}

/* She lies beside her first world, and her engine is still out. Asked for long enough it coughs, coughs again and catches; from then on she is wholly the player's. */
export class Kindle implements Scene {
  private held = 0
  private waited = 0
  /* Seconds since it caught, or -1. */
  private since = -1
  private gulp = 0

  constructor(private readonly ports: KindlePorts) {
    ports.input.forget()
    ports.flight.hands = this.still()
  }

  /* The keys turn her a little, and nothing else answers. */
  private still(): Hands {
    const { input } = this.ports
    return { down: (first, second) => (first === 'KeyA' || first === 'KeyD' ? input.down(first, second) * KINDLE.turn : 0), click: () => false, held: false, mx: 0, my: 0 }
  }

  /* Where the engine is on the picture, while it waits to be asked. */
  get cold(): { x: number; y: number } | null {
    const { pose: p } = this.ports.flight
    return this.since >= 0 ? null : { x: p.x - Math.cos(p.heading) * p.len * 0.5, y: p.y - Math.sin(p.heading) * p.len * 0.5 }
  }

  get place(): Place {
    return this.since < 0 ? 'cold' : 'fly'
  }

  cues(): readonly Cue[] {
    const { cold } = this
    return cold === null ? [] : [{ act: 'light', x: cold.x, y: cold.y - this.ports.flight.pose.len * 0.5 }]
  }

  fit(s: Screen): void {
    this.ports.flight.fit(s)
  }

  step(dt: number): void {
    const { flight, input, spark, done } = this.ports
    this.gulp *= Math.exp(-dt * 7)
    if (this.since >= 0) {
      this.since += dt
      flight.step(dt)
      if (this.since > KINDLE.ringS) {
        done()
      }
      return
    }
    this.waited += dt
    const asked = input.down('KeyW', 'ArrowUp') + input.down('ShiftLeft', 'ShiftRight') > 0 || input.held || this.waited > KINDLE.selfS
    const was = this.held
    this.held = clamp(asked ? was + dt / KINDLE.holdS : was - dt / KINDLE.sinks)
    if (asked && (was === 0 || KINDLE.coughs.some((at) => was < at && this.held >= at))) {
      this.gulp = was === 0 ? 0 : 0.4 + this.held
      spark.strike(flight.pose)
    }
    spark.step(dt, false, flight.pose)
    flight.step(dt)
    if (this.held >= 1) {
      this.light()
    }
  }

  private light(): void {
    const { flight, input, lit } = this.ports
    const { ship, trail } = flight.flight
    this.since = 0
    this.gulp = 1
    input.forget()
    flight.hands = input
    for (let k = 0; k < KINDLE.embers; k++) {
      const a = ship.heading + Math.PI + (hash(k, 84) - 0.5) * TAU * 0.4
      const v = 40 + 150 * hash(k, 85)
      trail.bit(ship.x - Math.cos(ship.heading) * 9, ship.y - Math.sin(ship.heading) * 9, ship.vx + Math.cos(a) * v, ship.vy + Math.sin(a) * v, 0.5 + hash(k, 86), BIT.ember)
    }
    lit()
  }

  paint(s: Screen, nowS: number): void {
    const { flight, spark } = this.ports
    const { pose } = flight
    flight.stand()
    pose.main = Math.max(this.since < 0 ? 0 : pose.main, this.gulp)
    flight.outside(s, nowS)
    if (this.since < 0) {
      spark.paint(s, pose)
    } else {
      this.shine(s)
    }
    flight.inside(s)
  }

  /* One warm light, and a ring that goes out from her. */
  private shine(s: Screen): void {
    const { flight, calm } = this.ports
    const { pose: p } = flight
    const f = this.since / KINDLE.ringS
    s.glow(p.x, p.y, p.len * 3.2, FIRE, 0.6 * (1 - smooth(0, 0.8, f)), 6)
    if (calm) {
      return
    }
    const r = p.len + s.h * KINDLE.ring * (1 - (1 - f) ** 2)
    const n = Math.ceil(r * 5)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU
      s.add(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, ...FIRE, 0.4 * (1 - f) ** 1.5)
    }
  }
}
