import type { Input } from './flight/input'
import type { Link } from './start/link'
import type { Hints } from './hints/hints'
import type { Journey } from './journey'
import { FlightScene } from './play/flightScene'
import { Landings } from './play/landings'
import type { Loop } from './play/loop'
import type { Stage } from './play/stage'

interface Ports {
  loop: Loop
  link: Link
  stage: Stage
  journey: Journey
  hints: Hints
  input: Input
}

/* `&jump` in the address: she can leap from the start, until her growth gives it to her. */
const JUMP_PARAM = 'jump'

/* `&station` in the address: the first star has the dark station. */
const STATION_PARAM = 'station'

/* `&belt` in the address: each star has a belt between its worlds, and she comes to the first by one of the great rocks there. */
const BELT_PARAM = 'belt'
const BELT = { kind: 'asteroid', x0: 0.55, x1: 0.9, count: 300, off: 150 } as const

const besideBelt: Journey['first'] = {
  facts: (is) => (is.spec.belts.some((k) => k.kind === 'asteroid') ? is : { ...is, spec: { ...is.spec, belts: [BELT, ...is.spec.belts] } }),
  put: (flight, w, h) => {
    const g = flight.system.anchors.find((a) => a.world === null)
    if (g !== undefined) {
      const { x, y } = g.middle(1)
      const far = 1 + BELT.off / Math.hypot(x, y)
      flight.restore({ t: 0, by: null, x: x * far, y: y * far, vx: g.vx, vy: g.vy, heading: Math.atan2(-y, -x) }, w, h)
    }
  },
}

/* `&rock` in the address: he wears the push glove, and a burning rock comes soon after he steps out. */
const ROCK_PARAM = 'rock'

/* `window.__story`, for tests and tools in dev builds. */
export function wireDevStory(ports: Ports): void {
  const { loop, link, journey } = ports
  if (new URLSearchParams(location.search).has(JUMP_PARAM)) {
    journey.voyage.grown.jump = true
  }
  journey.stationFirst = new URLSearchParams(location.search).has(STATION_PARAM)
  journey.first = new URLSearchParams(location.search).has(BELT_PARAM) ? besideBelt : null
  journey.rockFirst = new URLSearchParams(location.search).has(ROCK_PARAM)
  Object.assign(window, {
    __story: {
      ...ports,
      age: () => link.age,
      scene: () => loop.now,
      flight: () => (loop.now instanceof FlightScene || loop.now instanceof Landings ? loop.now.flight : null),
      costs: () => [...loop.costs.subarray(0, Math.min(loop.frames, loop.costs.length))],
    },
  })
}
