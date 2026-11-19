import { systemOfStar } from '../systems/seed'
import type { PlanetSpec, SystemSpec } from '../systems/types'

const MEMO_CAP = 256

function lastToken(name: string): string {
  const cut = name.lastIndexOf(' ')
  return cut < 0 ? name : name.slice(cut + 1)
}

function namedPlanet(planet: PlanetSpec, starName: string): PlanetSpec {
  const name = `${starName} ${lastToken(planet.name)}`
  return {
    ...planet,
    name,
    moons: planet.moons.map((moon) => ({ ...moon, name: `${name} ${lastToken(moon.name)}` })),
  }
}

export function namedSystem(spec: SystemSpec, starName: string): SystemSpec {
  return {
    designation: starName,
    planets: spec.planets.map((planet) => namedPlanet(planet, starName)),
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
  private readonly memo = new Map<number, { starName: string; spec: SystemSpec }>()

  constructor(seed: number) {
    this.seed = seed
  }

  of(sysId: number, starName: string): SystemSpec {
    const hit = this.memo.get(sysId)
    if (hit !== undefined && hit.starName === starName) {
      this.memo.delete(sysId)
      this.memo.set(sysId, hit)
      return hit.spec
    }
    const spec = namedSystem(systemOfStar(this.seed, sysId), starName)
    this.memo.delete(sysId)
    this.memo.set(sysId, { starName, spec })
    if (this.memo.size > MEMO_CAP) {
      const oldest = this.memo.keys().next()
      if (!oldest.done) {
        this.memo.delete(oldest.value)
      }
    }
    return spec
  }
}
