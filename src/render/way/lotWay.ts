import { STATUS, type Layers } from '../closer/layers'
import { CAUSE, type CloserCity } from '../closer/types'
import { doneAt, turnOf } from './lineWay'
import { WayPace, wayClock } from './wayClock'

type Lots = Pick<Layers, 'status' | 'era' | 'district'>
type Bounds = Pick<Layers, 'peak' | 'downtown' | 'landmark' | 'dir' | 'peakRadius'>

const PARTS = ['status', 'era', 'district'] as const

const lotsOf = (l: Layers): Lots => ({ status: l.status.slice(), era: l.era.slice(), district: l.district.slice() })
/* Whether lot `k` differs between two readings; called for every lot of every frame, so it makes nothing. */
const differs = (a: Lots, b: Lots, k: number): boolean => a.status[k] !== b.status[k] || a.era[k] !== b.era[k] || a.district[k] !== b.district[k]
const boundsOf = ({ peak, downtown, landmark, dir, peakRadius }: Layers): Bounds => ({ peak, downtown, landmark, dir, peakRadius })
/* What turns the whole of the picture over, not one lot of it. */
const ageOf = (c: CloserCity): string => `${c.eraNow}|${c.cause}|${c.purpose}|${c.capital}|${c.blight}|${c.fallEra}`

/* The way the city view shows a town's changes (LB-142): lot by lot from the centre out. A building rises from bare ground, from a ruin, or where a newer age takes the place of an older one; one that only changes its kind does so where it stands; a lost one falls at its turn. Streets, walls and fields turn to a new age half way, and at once when the town dies: it goes dark, then falls. */
export class LotWay {
  private readonly pace = new WayPace()
  private seed = Number.NaN
  private shown: Lots = { status: new Uint8Array(0), era: new Uint8Array(0), district: new Uint8Array(0) }
  private known: Lots = this.shown
  private start = new Float64Array(0)
  private end = new Float64Array(0)
  /* The lots whose building is going up. */
  private rises = new Uint8Array(0)
  private town: { city: CloserCity; bounds: Bounds } | null = null
  /* When the picture round the lots turns over to a new age; Infinity when none is on its way. */
  private turnsAt = Infinity
  private size = { from: 0, to: 0, start: 0, end: 0 }

  /* Turns the lots as they are known into the lots as they are shown, and gives the record to draw round them. `reach`: each lot's distance from the centre. */
  follow(city: CloserCity, layers: Layers, reach: Float32Array): CloserCity {
    const { now } = wayClock
    const jumps = this.pace.jumps() || this.pace.held()
    if (jumps || this.town === null || this.seed !== city.seed || this.start.length !== layers.status.length || (wayClock.stands && this.news(layers))) {
      this.settle(city, layers)
      return city
    }
    this.turn(city, layers, now)
    this.feed(this.town.city, city, layers, now)
    if (this.turnsAt === Infinity) {
      this.town = { city, bounds: boundsOf(layers) }
    }
    this.turn(city, layers, now)
    this.step(layers, now)
    this.span(layers, reach, now)
    return this.town.city
  }

  private settle(city: CloserCity, layers: Layers): void {
    this.seed = city.seed
    this.shown = lotsOf(layers)
    this.known = lotsOf(layers)
    this.start = new Float64Array(layers.status.length).fill(Infinity)
    this.end = this.start.slice()
    this.rises = new Uint8Array(layers.status.length)
    this.town = { city, bounds: boundsOf(layers) }
    this.turnsAt = Infinity
    this.size = { from: layers.now, to: layers.now, start: 0, end: 0 }
  }

  private turn(city: CloserCity, layers: Layers, now: number): void {
    if (now >= this.turnsAt) {
      this.town = { city, bounds: boundsOf(layers) }
      this.turnsAt = Infinity
    }
  }

  private news(layers: Layers): boolean {
    return this.firstNew(layers) < this.start.length
  }

  /* The first lot that is not as it was known; past the last when all are. */
  private firstNew(layers: Layers): number {
    let k = 0
    while (k < this.start.length && !differs(this.known, layers, k)) {
      k++
    }
    return k
  }

  private feed(held: CloserCity, city: CloserCity, layers: Layers, now: number): void {
    const { known, start, end } = this
    const first = this.firstNew(layers)
    if (first < start.length) {
      const changed: number[] = []
      for (let k = first; k < start.length; k++) {
        if (differs(known, layers, k)) {
          changed.push(k)
        }
      }
      const span = this.pace.span()
      changed.forEach((k, i) => {
        if (start[k] <= now && end[k] > now) {
          return
        }
        const turn = turnOf(i, changed.length, now, span)
        start[k] = Math.min(start[k] > now ? start[k] : Infinity, turn.start)
        end[k] = start[k] + turn.end - turn.start
      })
      for (const part of PARTS) {
        known[part].set(layers[part])
      }
      this.size = { from: this.sizeAt(now), to: layers.now, start: now, end: now + span }
      if (this.turnsAt === Infinity && ageOf(held) !== ageOf(city)) {
        this.turnsAt = now + (city.cause === CAUSE.none ? span / 2 : 0)
      }
    }
  }

  private step(layers: Layers, now: number): void {
    const { shown, known, start, end, rises } = this
    for (let k = 0; k < start.length; k++) {
      if (start[k] <= now) {
        rises[k] = known.status[k] === STATUS.built && (rises[k] === 1 || shown.status[k] === STATUS.empty || shown.status[k] === STATUS.ruin || known.era[k] > shown.era[k]) ? 1 : 0
        for (const part of PARTS) {
          shown[part][k] = known[part][k]
        }
        layers.rise[k] = rises[k] === 1 ? doneAt(start[k], end[k], now) : 1
        if (rises[k] === 0 || end[k] <= now) {
          start[k] = Infinity
          rises[k] = 0
        }
      }
    }
    for (const part of PARTS) {
      layers[part].set(shown[part])
    }
  }

  private sizeAt(now: number): number {
    const { from, to, start, end } = this.size
    return Math.round(from + (to - from) * doneAt(start, end, now))
  }

  private span(layers: Layers, reach: Float32Array, now: number): void {
    const { town, size } = this
    const { peak } = layers
    if (town === null) {
      return
    }
    Object.assign(layers, town.bounds)
    layers.peak = now < size.end ? Math.max(peak, town.bounds.peak) : peak
    if (town.city.cause === CAUSE.none) {
      layers.now = this.sizeAt(now)
      layers.radius = layers.now > 0 ? reach[layers.now - 1] + 4 : 0
    }
  }
}
