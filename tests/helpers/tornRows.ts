import { Flag, Kind } from '../../src/sim/bodies'
import type { BodyView } from '../../src/render/view'
import { formsAt, systemOfStar, type PlanetSpec, type SystemSpec } from '../../src/systems'
import { cappedSpec } from '../../src/systems/ceiling'
import { bornWithDisc, discLastsS, discReachAU } from '../../src/systems/birthDisc'

export const SEED = 1
export const SUN = 12
export const NOW = 5000
export const ROGUE = 7000
const NONE = 255

/* The wide giants of the sim (LB-144 step B1), else no test here says anything of them. */
function wideSystem(): { id: number; system: SystemSpec; giant: PlanetSpec } {
  for (let id = 1; id < 60_000; id++) {
    const system = systemOfStar(SEED, id)
    const giant = system.planets.find((planet) => planet.wide === true && bornWithDisc(planet) && planet.moons.length >= 2)
    if (giant !== undefined) {
      return { id, system, giant }
    }
  }
  throw new Error('no wide giant')
}
export const { id, system, giant } = wideSystem()

export interface Row {
  id: number
  sysId: number
  kind: number
  mass: number
  age: number
  flags: number
  bornAt: number
  slot: number
  ceiling: number
  /* The mass its star had as it let go, 0 for not known. */
  origin: number
  x: number
  y: number
}

export function viewOf(rows: readonly Partial<Row>[]): BodyView {
  const col = (of: (row: Partial<Row>) => number): Float64Array => Float64Array.from(rows, of)
  const none = col(() => 0)
  return {
    count: rows.length,
    x: col((r) => r.x ?? 0),
    y: col((r) => r.y ?? 0),
    id: col((r) => r.id ?? 0),
    kind: col((r) => r.kind ?? Kind.Star),
    mass: col((r) => r.mass ?? SUN),
    age: col((r) => r.age ?? 1e6),
    life: col(() => 1e6),
    radius: col(() => 0.01),
    flags: col((r) => r.flags ?? 0),
    sysId: col((r) => r.sysId ?? id),
    sysBornAt: col((r) => r.bornAt ?? -1),
    sysCeiling: col((r) => r.ceiling ?? 0),
    originMass: col((r) => r.origin ?? 0),
    rogueIdx: col((r) => r.slot ?? NONE),
    sysMask: none,
    sysCut: none,
    sysForming: none,
    pairStage: none,
  } as unknown as BodyView
}

/* The giant as a host with this ceiling let it grow. */
export const heldTo = (ceiling: number): PlanetSpec => cappedSpec(system, ceiling).planets[giant.index]

export const bornFor = (part: number, mass = SUN, ceiling = 0): number => NOW - part * discLastsS(discReachAU(heldTo(ceiling), mass)) - formsAt(SEED, id, giant)
export const star = (more: Partial<Row> = {}): Partial<Row> => ({ id, ...more })
export const torn = (more: Partial<Row> = {}): Partial<Row> => ({ id: ROGUE, kind: Kind.Planet, mass: 0.01, flags: Flag.Rogue | Flag.Giant, slot: giant.index, age: 0, ...more })
