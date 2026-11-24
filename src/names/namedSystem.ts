import { systemOfStar } from '../systems/seed'
import { moonRef, planetRef } from './bodyNames'
import type { PlanetSpec, SystemSpec } from '../systems/types'

const MEMO_CAP = 256

function lastToken(name: string): string {
  const cut = name.lastIndexOf(' ')
  return cut < 0 ? name : name.slice(cut + 1)
}

export interface GivenBodyNames {
  sysId: number
  version: number
  get(ref: string): string | undefined
}

function namedPlanet(planet: PlanetSpec, starName: string, given?: GivenBodyNames): PlanetSpec {
  const name = (given === undefined ? undefined : given.get(planetRef(given.sysId, planet.index))) ?? `${starName} ${lastToken(planet.name)}`
  return {
    ...planet,
    name,
    moons: planet.moons.map((moon, k) => ({ ...moon, name: (given === undefined ? undefined : given.get(moonRef(given.sysId, planet.index, k))) ?? `${name} ${lastToken(moon.name)}` })),
  }
}

/* The system with its planets and moons named after the star, unless the player named one: a planet's moons follow its name. */
export function namedSystem(spec: SystemSpec, starName: string, given?: GivenBodyNames): SystemSpec {
  return {
    designation: starName,
    planets: spec.planets.map((planet) => namedPlanet(planet, starName, given)),
    belts: spec.belts.map((belt) => ({ ...belt })),
  }
}

export function namedVisible(visible: SystemSpec, full: SystemSpec, named: SystemSpec): SystemSpec {
  const planets = visible.planets.map((planet) => {
    const index = full.planets.indexOf(planet)
    return index < 0 ? planet : named.planets[index]
  })
  return { designation: named.designation, planets, belts: visible.belts }
}

export class NamedSystems {
  private readonly seed: number
  private readonly memo = new Map<number, { starName: string; version: number; spec: SystemSpec }>()

  constructor(seed: number) {
    this.seed = seed
  }

  of(sysId: number, starName: string, given?: Pick<GivenBodyNames, 'version' | 'get'>): SystemSpec {
    const version = given === undefined ? 0 : given.version
    const hit = this.memo.get(sysId)
    if (hit !== undefined && hit.starName === starName && hit.version === version) {
      this.memo.delete(sysId)
      this.memo.set(sysId, hit)
      return hit.spec
    }
    const spec = namedSystem(systemOfStar(this.seed, sysId), starName, given === undefined ? undefined : { sysId, version, get: (ref) => given.get(ref) })
    this.memo.delete(sysId)
    this.memo.set(sysId, { starName, version, spec })
    if (this.memo.size > MEMO_CAP) {
      const oldest = this.memo.keys().next()
      if (!oldest.done) {
        this.memo.delete(oldest.value)
      }
    }
    return spec
  }
}
