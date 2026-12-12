import { civStateOf } from '../../src/features/civs/state'
import { presentPlanets } from '../../src/features/civs/refresh'
import { recordOf } from '../../src/features/planetSystems/record'
import { STAGE } from '../../src/systems/civ/config'
import type { Civ, CivWorld } from '../../src/systems/civ/types'
import type { PlanetSpec } from '../../src/systems/types'
import { GAME_MASS_PER_SUN } from '../../src/systems/star'
import type { CivLoop } from '../../src/engine/civClock'
import type { ImpactSource } from '../../src/worker/sysTrips'
import { SysTripsWatch } from '../../src/worker/sysTrips'
import { IMPACT_COLUMNS, IMPACT_COL } from '../../src/worker/impactTables'
import type { SimHost } from '../../src/worker/simHost'
import { homeSetUp, plainTo } from './worldSim'
import { settle, type TestHome } from './civSim'

export interface TripScene {
  host: SimHost
  w: CivWorld
  home: TestHome
  civ: Civ
  light: number
  sysId: number
  planets: readonly PlanetSpec[]
  massSun: number
  impacts: FakeImpacts
}

/* A stand-in for the host's coming hits: rows written by hand in the worker's own layout. */
export class FakeImpacts implements ImpactSource {
  count = 0
  readonly rows = new Float64Array(24 * IMPACT_COLUMNS)

  set(): void {}

  refresh(): void {}

  hit(slot: number, hitYear: number, flags = 0): void {
    const o = this.count++ * IMPACT_COLUMNS
    this.rows[o + IMPACT_COL.slot] = slot
    this.rows[o + IMPACT_COL.hitYear] = hitYear
    this.rows[o + IMPACT_COL.flags] = flags
  }

  clear(): void {
    this.count = 0
  }
}

/* The civ year a watcher reads, set by hand: the loop is replaced by a stand-in that holds still, so a constructed civ state is read as it was written. */
export function atYear(host: SimHost, year: number): void {
  const stub: CivLoop = { year: () => year, yearAt: () => 0, runTo: () => {}, anchor: () => {} }
  host.region.civ = stub
}

/* The six test homes of the world-sim fixture after a short run, the one with the most worlds picked, its people forced to the state a test names. */
export function tripScene(stage: number = STAGE.starfaring): TripScene {
  const { host, homes } = homeSetUp()
  plainTo(host, host.region.steps + 300)
  settle(host)
  const state = civStateOf(host.region)
  const w = state.world as CivWorld
  let best = homes[0]
  let most = -1
  for (const home of homes) {
    const record = recordOf(host.region, state.host[home.light])
    const n = record === undefined ? 0 : presentPlanets(host.region, record).length
    if (n > most) {
      most = n
      best = home
    }
  }
  const civ = w.civs[w.lights.owner[best.light]]
  civ.stage = stage
  civ.pattern = -1
  civ.patternStart = 0
  const hostId = state.host[best.light]
  const record = recordOf(host.region, hostId)!
  const planets = presentPlanets(host.region, record)
  const massSun = host.region.bodies.mass[host.region.bodies.indexOf(hostId)] / GAME_MASS_PER_SUN
  return { host, w, home: best, civ, light: best.light, sysId: best.sysId, planets, massSun, impacts: new FakeImpacts() }
}

export function watcherOf(scene: TripScene): SysTripsWatch {
  const watch = new SysTripsWatch(scene.impacts)
  watch.set(scene.sysId)
  return watch
}
