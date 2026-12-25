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

/* `window.__story`, for tests and tools in dev builds. */
export function wireDevStory(ports: Ports): void {
  const { loop, link, journey } = ports
  if (new URLSearchParams(location.search).has(JUMP_PARAM)) {
    journey.voyage.grown.jump = true
  }
  journey.stationFirst = new URLSearchParams(location.search).has(STATION_PARAM)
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
