import { civStateOf, REFRESH_STEPS } from '../../src/features/civs'
import { presentPlanets } from '../../src/features/civs/refresh'
import { SYSTEM_COMPONENT, type SystemRecord } from '../../src/features/planetSystems'
import { worldDigestOf, worldsStateOf, type WorldRecord } from '../../src/features/worlds'
import { queueFound } from '../../src/systems/civ/hooks'
import { bodyStateHash } from '../../src/sim/stateHash'
import { SimHost, type SimHostOptions } from '../../src/worker/simHost'
import { FIXTURE_600, openSave, worldOf, type TestHome } from './civSim'
import { digestsOf } from './handPowers'

export const HOMES = 6

/* Test-only founding on rocky worlds (the civSim helper takes each host's first planet, often a gas world): `count` civs at RISING on open lights in a galaxy, every `every`-th by graph index, each on its host's first present wet rocky world of 0.2 Earth masses or more (dry and icy ones can leave a world with a single town). */
export function foundHomeCivs(host: SimHost, count = HOMES, every = 5): TestHome[] {
  const { region } = host
  const state = civStateOf(region)
  const w = worldOf(host)
  const inGalaxy = (): boolean => w.graph.galaxy.subarray(0, w.graph.n).some((key, j) => key >= 0 && w.graph.open[j] === 1)
  for (let guard = 0; !inGalaxy() && guard < 2 * REFRESH_STEPS; guard++) {
    region.step()
  }
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  const homes: TestHome[] = []
  let seen = 0
  for (let j = 0; j < w.graph.n && homes.length < count; j++) {
    if (w.graph.open[j] !== 1 || w.graph.galaxy[j] < 0) {
      continue
    }
    const record = records.get(state.host[j])
    const planet = record === undefined ? undefined : presentPlanets(region, record).find((p) => p.composition === 'rocky' && p.wet && p.massEarth >= 0.2)
    if (planet === undefined || seen++ % every !== 0) {
      continue
    }
    homes.push({ light: j, sysId: w.graph.sys[j], slot: planet.index })
  }
  /* Same-year foundings take ids in sysId order, so sorted homes hold civ i on home i. */
  homes.sort((a, b) => a.sysId - b.sysId)
  for (const home of homes) {
    queueFound(w, { light: home.light, slot: home.slot, run: 1, ice: false }, w.civYear)
  }
  return homes
}

export function homeSetUp(options: Partial<SimHostOptions> = {}): { host: SimHost; homes: TestHome[] } {
  const host = openSave(FIXTURE_600, options)
  return { host, homes: foundHomeCivs(host) }
}

export function plainTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

/* Every pin of a run at its step: bodies, life, civs, hand, then the worlds (which catch up first). */
export function pinsOf(host: SimHost): { steps: number; bodies: string; life: string; civs: string; hand: string; worlds: string } {
  const d = digestsOf(host)
  return { ...d, bodies: bodyStateHash(host.region.bodies), worlds: worldDigestOf(host.region) }
}

export function recordsOf(host: SimHost): WorldRecord[] {
  return worldsStateOf(host.region).records
}
